import type { PriceUnit } from "@/domain/offer/types";

/**
 * Extrahiert schema.org-Produktdaten (JSON-LD) aus HTML.
 * Externe Inhalte sind untrusted: es wird nichts ausgeführt oder gerendert,
 * nur strukturierte Felder werden gelesen und auf Länge begrenzt.
 */
export interface JsonLdProduct {
  name: string | null;
  sku: string | null;
  url: string | null;
  price: string | null;
  currency: string | null;
  unitCode: string | null;
  priceUnit: PriceUnit | null;
  taxIncluded: boolean | null;
  availability: string | null;
}

const UNIT_MAP: Record<string, PriceUnit> = { KGM: "KG", MTR: "M", CMT: "CM", TNE: "T", C62: "PIECE", H87: "PIECE" };

const clip = (v: unknown, n = 300): string | null => (typeof v === "string" || typeof v === "number" ? String(v).slice(0, n).trim() || null : null);

function collect(node: unknown, out: Record<string, unknown>[]) {
  if (Array.isArray(node)) node.forEach((n) => collect(n, out));
  else if (node && typeof node === "object") {
    const o = node as Record<string, unknown>;
    const t = o["@type"];
    if (t === "Product" || (Array.isArray(t) && t.includes("Product"))) out.push(o);
    if (o["@graph"]) collect(o["@graph"], out);
  }
}

export function parseJsonLdProducts(html: string): JsonLdProduct[] {
  const products: Record<string, unknown>[] = [];
  const re = /<script[^>]*type\s*=\s*["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi;
  let m: RegExpExecArray | null;
  let blocks = 0;
  while ((m = re.exec(html)) && blocks < 20) {
    blocks++;
    try {
      collect(JSON.parse(m[1]!.trim()), products);
    } catch {
      // ungültiges JSON ignorieren
    }
  }
  return products.map((p) => {
    const offersRaw = p.offers as unknown;
    const offer = (Array.isArray(offersRaw) ? offersRaw[0] : offersRaw) as Record<string, unknown> | undefined;
    const spec = (offer?.priceSpecification ?? null) as Record<string, unknown> | null;
    const price = clip(spec?.price ?? offer?.price ?? offer?.lowPrice, 32);
    const unitCode = clip(spec?.unitCode ?? (spec?.referenceQuantity as Record<string, unknown> | undefined)?.unitCode, 8);
    const taxRaw = spec?.valueAddedTaxIncluded;
    return {
      name: clip(p.name),
      sku: clip(p.sku, 64),
      url: clip(p.url ?? offer?.url, 500),
      price: price && /^\d+(\.\d+)?$/.test(price.replace(",", ".")) ? price.replace(",", ".") : null,
      currency: clip(spec?.priceCurrency ?? offer?.priceCurrency, 3),
      unitCode,
      priceUnit: unitCode ? UNIT_MAP[unitCode] ?? null : null,
      taxIncluded: typeof taxRaw === "boolean" ? taxRaw : taxRaw === "true" ? true : taxRaw === "false" ? false : null,
      availability: clip(offer?.availability, 80)?.replace(/^https?:\/\/schema\.org\//, "") ?? null,
    };
  });
}
