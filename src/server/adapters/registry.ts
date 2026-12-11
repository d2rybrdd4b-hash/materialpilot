import type { DemandLine } from "@/domain/material/types";
import type { Supplier } from "@/domain/supplier";
import { DEMO_BEHAVIOUR } from "@/fixtures/demo";
import { safeFetch } from "@/server/net/safe-fetch";
import { parseJsonLdProducts } from "./jsonld";
import { AdapterError, type ProductVerification, type SearchContext, type SupplierAdapter } from "./types";

/**
 * Nutzungsfreigaben für reale Händlerquellen. Ein Eintrag darf erst nach dokumentierter
 * Prüfung von Nutzungsbedingungen/robots.txt bzw. schriftlicher Händlerfreigabe erfolgen
 * (siehe docs/SUPPLIERS.md). Derzeit: KEINE Freigabe.
 */
export const APPROVED_SOURCES: Record<string, { approvedOn: string; scope: string; reference: string }> = {};

export function researchFetchEnabled(): boolean {
  return process.env.RESEARCH_FETCH_ENABLED === "true";
}

function hostOf(url: string | null): string {
  try {
    return url ? new URL(url).hostname.replace(/^www\./, "") : "none";
  } catch {
    return "none";
  }
}

function abortable(ms: number, signal: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    const t = setTimeout(resolve, ms);
    signal.addEventListener("abort", () => {
      clearTimeout(t);
      reject(signal.reason);
    }, { once: true });
  });
}

/** Demo-Adapter: liefert synthetische Angebote fiktiver Händler, ohne Netzwerkzugriff. */
export function demoAdapter(s: Supplier, speed = 1): SupplierAdapter {
  const b = DEMO_BEHAVIOUR[s.id];
  return {
    id: `demo:${s.id}`,
    supplierId: s.id,
    domain: `demo-${s.id}`,
    enabled: !!b,
    disabledReason: b ? undefined : "Kein Demo-Verhalten hinterlegt",
    timeoutMs: 3000,
    cacheable: false,
    async search(lines: DemandLine[], _delivery, ctx: SearchContext) {
      // "HANG" simuliert einen nicht antwortenden Shop – unabhängig vom Geschwindigkeitsfaktor
      await abortable(b!.outcome === "HANG" ? 24 * 3600_000 : Math.round(b!.delayMs * speed), ctx.signal);
      const fetchedAt = ctx.now().toISOString();
      if (b!.outcome === "LOGIN_REQUIRED") {
        return { supplierId: s.id, status: "LOGIN_REQUIRED", message: "Preise nur nach Login sichtbar (simuliert)", offers: [], quote: null, fetchedAt };
      }
      const offers = lines.map((l) => b!.offers(l, fetchedAt)).filter((o) => o !== null);
      return {
        supplierId: s.id,
        status: offers.length > 0 ? "OK" : "NO_MATCH",
        message: offers.length > 0 ? `${offers.length} synthetische Angebote` : "Keine passenden Artikel im Demo-Sortiment",
        offers,
        quote: b!.quote,
        fetchedAt,
      };
    },
  };
}

/** Adapter für reale Quellen ohne Suchfunktion: meldet ehrlich den Integrationsstatus. */
export function statusAdapter(s: Supplier): SupplierAdapter {
  const approved = !!APPROVED_SOURCES[s.id];
  const prepared = s.adapterStatus === "DISABLED_PENDING_APPROVAL";
  return {
    id: `status:${s.id}`,
    supplierId: s.id,
    domain: hostOf(s.url),
    enabled: true,
    cacheable: false,
    async search(_lines, _delivery, ctx) {
      const fetchedAt = ctx.now().toISOString();
      if (s.isReference) {
        return { supplierId: s.id, status: "NOT_INTEGRATED", message: "Referenz: Preise bitte manuell erfassen (Angebot, Warenkorb). Keine öffentliche Preis-API.", offers: [], quote: null, fetchedAt };
      }
      if (prepared && !(approved && researchFetchEnabled())) {
        return { supplierId: s.id, status: "DISABLED", message: "Produktseiten-Prüfung vorbereitet, Nutzungsfreigabe fehlt", offers: [], quote: null, fetchedAt };
      }
      return { supplierId: s.id, status: "NOT_INTEGRATED", message: prepared ? "Freigegeben, aber keine automatische Suche implementiert – Produktlink im Angebot prüfen lassen" : "Kein Adapter vorhanden", offers: [], quote: null, fetchedAt };
    },
  };
}

/** Prüft eine einzelne Produkt-URL (nur freigegebene Händler, nur Recherchemodus). */
export async function verifyProductUrl(s: Supplier, url: string, ctx: SearchContext): Promise<ProductVerification> {
  if (!researchFetchEnabled()) return { ok: false, status: "DISABLED", message: "Recherchemodus ist deaktiviert (RESEARCH_FETCH_ENABLED=false)." };
  if (!APPROVED_SOURCES[s.id]) return { ok: false, status: "DISABLED", message: `Für ${s.name} liegt keine dokumentierte Nutzungsfreigabe vor.` };
  const host = hostOf(s.url);
  try {
    const res = await safeFetch(url, { allowHosts: [host], signal: ctx.signal, timeoutMs: 10_000 });
    const products = parseJsonLdProducts(res.body);
    const p = products[0];
    if (!p) return { ok: false, status: "PARSER_ERROR", message: "Keine strukturierten Produktdaten (JSON-LD) gefunden.", url: res.url };
    if (!p.price) return { ok: false, status: "PRICE_MISSING", message: "Produkt gefunden, aber kein Preis.", title: p.name ?? undefined, url: res.url };
    return {
      ok: true, status: "OK", message: "Produktdaten gelesen – bitte Preisbasis und Einheit prüfen.",
      title: p.name ?? undefined, sku: p.sku ?? undefined, priceAmount: p.price, priceCurrency: p.currency ?? undefined,
      priceUnitCode: p.unitCode ?? undefined, taxIncluded: p.taxIncluded, availability: p.availability ?? undefined,
      fetchedAt: ctx.now().toISOString(), url: res.url,
    };
  } catch (e) {
    const status = e instanceof AdapterError ? e.status : "NETWORK_ERROR";
    return { ok: false, status, message: e instanceof Error ? e.message : "Fehler beim Abruf" };
  }
}

export function adaptersFor(mode: "DEMO" | "RESEARCH", suppliers: Supplier[], opts: { demoSpeed?: number } = {}): SupplierAdapter[] {
  if (mode === "DEMO") return suppliers.filter((s) => s.isDemo).map((s) => demoAdapter(s, opts.demoSpeed));
  return suppliers.filter((s) => !s.isDemo && s.type !== "CUSTOM").map(statusAdapter);
}
