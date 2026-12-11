import { z } from "zod";
import { adaptersFor } from "@/server/adapters/registry";
import { defaultRunnerOptions, runSearch } from "@/server/adapters/runner";
import { TtlCache } from "@/server/adapters/cache";
import type { AdapterResult } from "@/server/adapters/types";
import { createRun, finishRun, getRequest, listSuppliers } from "@/server/repo";
import { error, handle, rateLimit, readJson } from "@/server/http";

export const dynamic = "force-dynamic";
type Ctx = { params: Promise<{ id: string }> };

declare global {
  var __mpCache: TtlCache<AdapterResult> | undefined;
}
const cache = (globalThis.__mpCache ??= new TtlCache<AdapterResult>((Number(process.env.PRICE_CACHE_TTL_MINUTES ?? 60) || 60) * 60_000));

const Body = z.object({ mode: z.enum(["DEMO", "RESEARCH"]) });

/**
 * Startet einen Suchlauf und streamt Teilergebnisse als NDJSON:
 * {type:"start"} → {type:"result"} je Lieferant → {type:"done"}.
 * Bricht der Client ab, werden alle Adapter abgebrochen.
 */
export function POST(req: Request, { params }: Ctx) {
  return handle(async () => {
    if (!rateLimit(req, "runs", 20)) return error("Zu viele Suchläufe – bitte kurz warten.", 429);
    const { id } = await params;
    const request = getRequest(id);
    if (!request) return error("Anfrage nicht gefunden", 404);
    const { mode } = Body.parse(await readJson(req));
    const suppliers = listSuppliers();
    const adapters = adaptersFor(mode, suppliers);
    const run = createRun(id, mode);
    const ac = new AbortController();
    req.signal.addEventListener("abort", () => ac.abort(), { once: true });
    const enc = new TextEncoder();

    const stream = new ReadableStream({
      async start(controller) {
        const send = (o: unknown) => {
          try {
            controller.enqueue(enc.encode(`${JSON.stringify(o)}\n`));
          } catch {
            /* Client weg */
          }
        };
        send({ type: "start", runId: run.id, startedAt: run.startedAt, mode, suppliers: adapters.map((a) => a.supplierId) });
        const results = await runSearch(
          adapters,
          request.lines,
          request.delivery,
          { signal: ac.signal, runId: run.id, mode, now: () => new Date() },
          { ...defaultRunnerOptions(), cache: mode === "RESEARCH" ? cache : undefined },
          (r) => send({ type: "result", result: r }),
        );
        const status = ac.signal.aborted ? "ABORTED" : "DONE";
        finishRun(run.id, status, results);
        send({ type: "done", runId: run.id, status, finishedAt: new Date().toISOString() });
        try {
          controller.close();
        } catch {
          /* bereits geschlossen */
        }
      },
      cancel() {
        ac.abort();
      },
    });
    return new Response(stream, { headers: { "Content-Type": "application/x-ndjson; charset=utf-8", "Cache-Control": "no-store" } });
  });
}
