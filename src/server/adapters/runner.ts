import type { DemandLine } from "@/domain/material/types";
import { TRANSIENT, type AdapterResult, type DeliveryTarget, type SearchContext, type SupplierAdapter } from "./types";
import { TtlCache } from "./cache";

export interface RunnerOptions {
  concurrency: number; // gleichzeitige Adapter gesamt
  perDomain: number; // gleichzeitige Adapter je Domain
  timeoutMs: number;
  retries: number; // nur bei transienten Fehlern
  backoffMs: number;
  cache?: TtlCache<AdapterResult>;
}

export function defaultRunnerOptions(): RunnerOptions {
  return {
    concurrency: Number(process.env.ADAPTER_CONCURRENCY ?? 3) || 3,
    perDomain: 1,
    timeoutMs: Number(process.env.ADAPTER_TIMEOUT_MS ?? 15000) || 15000,
    retries: 2,
    backoffMs: 400,
  };
}

function sleep(ms: number, signal: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    if (signal.aborted) return reject(signal.reason);
    const t = setTimeout(resolve, ms);
    signal.addEventListener("abort", () => {
      clearTimeout(t);
      reject(signal.reason);
    }, { once: true });
  });
}

export function cacheKey(adapter: SupplierAdapter, lines: DemandLine[], delivery: DeliveryTarget): string {
  const spec = lines.map((l) => [l.gradeId, l.shape, l.dims, l.quantity, l.unit, l.pieceLengthMm, l.condition, l.tolerance]);
  return `${adapter.id}|${delivery.country}-${delivery.postcode}|${JSON.stringify(spec)}`;
}

async function runOne(
  adapter: SupplierAdapter,
  lines: DemandLine[],
  delivery: DeliveryTarget,
  ctx: SearchContext,
  opts: RunnerOptions,
): Promise<AdapterResult> {
  const started = Date.now();
  const empty = (status: AdapterResult["status"], message: string, attempts = 0): AdapterResult => ({
    supplierId: adapter.supplierId, status, message, offers: [], quote: null, fetchedAt: null, fromCache: false,
    durationMs: Date.now() - started, attempts,
  });
  if (!adapter.enabled) return empty("DISABLED", adapter.disabledReason ?? "Adapter nicht freigegeben");

  const key = cacheKey(adapter, lines, delivery);
  if (adapter.cacheable && opts.cache) {
    const hit = opts.cache.get(key);
    // Cache-Treffer behalten ihren ursprünglichen fetchedAt-Zeitpunkt (keine stille Aktualisierung)
    if (hit) return { ...hit, fromCache: true, durationMs: Date.now() - started };
  }

  let attempts = 0;
  for (;;) {
    attempts++;
    if (ctx.signal.aborted) return empty("ABORTED", "Suchlauf abgebrochen", attempts);
    const timeoutMs = adapter.timeoutMs ?? opts.timeoutMs;
    const timeout = AbortSignal.timeout(timeoutMs);
    const signal = AbortSignal.any([ctx.signal, timeout]);
    try {
      const r = await Promise.race([
        adapter.search(lines, delivery, { ...ctx, signal }),
        new Promise<never>((_, reject) => signal.addEventListener("abort", () => reject(signal.reason), { once: true })),
      ]);
      const res: AdapterResult = { ...r, fromCache: false, durationMs: Date.now() - started, attempts };
      if (TRANSIENT.includes(res.status) && attempts <= opts.retries) {
        await sleep(opts.backoffMs * 2 ** (attempts - 1), ctx.signal).catch(() => undefined);
        continue;
      }
      if (adapter.cacheable && opts.cache && (res.status === "OK" || res.status === "NO_MATCH")) opts.cache.set(key, res);
      return res;
    } catch (e) {
      if (ctx.signal.aborted) return empty("ABORTED", "Suchlauf abgebrochen", attempts);
      if (timeout.aborted) return empty("TIMEOUT", `Keine Antwort innerhalb von ${Math.round(timeoutMs / 1000)} s`, attempts);
      const status = (e as { status?: AdapterResult["status"] }).status ?? "NETWORK_ERROR";
      if (TRANSIENT.includes(status) && attempts <= opts.retries) {
        await sleep(opts.backoffMs * 2 ** (attempts - 1), ctx.signal).catch(() => undefined);
        continue;
      }
      return empty(status, e instanceof Error ? e.message : "Unbekannter Fehler", attempts);
    }
  }
}

/**
 * Führt alle Adapter mit globaler und domainbezogener Begrenzung aus.
 * Jedes Teilergebnis wird sofort gemeldet (keine blockierenden Spinner).
 */
export async function runSearch(
  adapters: SupplierAdapter[],
  lines: DemandLine[],
  delivery: DeliveryTarget,
  ctx: SearchContext,
  opts: RunnerOptions,
  onResult: (r: AdapterResult) => void,
): Promise<AdapterResult[]> {
  const queue = [...adapters];
  const results: AdapterResult[] = [];
  const activeDomains = new Map<string, number>();
  let active = 0;

  return new Promise((resolve) => {
    const pump = () => {
      if (queue.length === 0 && active === 0) return resolve(results);
      while (active < opts.concurrency) {
        const idx = queue.findIndex((a) => (activeDomains.get(a.domain) ?? 0) < opts.perDomain);
        if (idx < 0) break;
        const a = queue.splice(idx, 1)[0]!;
        active++;
        activeDomains.set(a.domain, (activeDomains.get(a.domain) ?? 0) + 1);
        runOne(a, lines, delivery, ctx, opts).then((r) => {
          results.push(r);
          onResult(r);
          active--;
          activeDomains.set(a.domain, (activeDomains.get(a.domain) ?? 1) - 1);
          pump();
        });
      }
    };
    pump();
  });
}
