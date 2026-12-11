import { z } from "zod";
import { parseLine } from "./material/parse";
import type { MaterialGroup, Shape, Dims } from "./material/types";

/**
 * Automatisch gelesene Shop-Preise (Datei public/prices/latest.json, erzeugt von scripts/prices/collect.mjs).
 * Ein Preis gilt nur mit Zeitstempel, Quelle und den Angaben, die der Shop selbst macht. Unbekanntes bleibt unbekannt.
 */
export const ShopOfferSchema = z.object({
  id: z.string(),
  shopId: z.string(),
  url: z.string().url(),
  name: z.string().nullable(),
  sku: z.string().nullable().optional(),
  price: z.string().regex(/^\d+(\.\d+)?$/),
  currency: z.string().nullable(),
  vat: z.enum(["net", "gross", "unknown"]),
  unit: z.enum(["kg", "m", "piece", "cm", "t", "m2", "unknown"]),
  priceFrom: z.boolean().optional(),
  /** Anzahl Varianten (Maße/Längen) hinter einem "ab"-Preis */
  variants: z.number().int().positive().optional(),
  method: z.string(),
  fetchedAt: z.string(),
});
export type ShopOffer = z.infer<typeof ShopOfferSchema>;

export const ShopLocationSchema = z.object({
  street: z.string().nullable(),
  zip: z.string(),
  city: z.string(),
  country: z.string().nullable().optional(),
  lat: z.number().nullable(),
  lon: z.number().nullable(),
  precision: z.enum(["address", "city"]).nullable(),
  sourceUrl: z.string().nullable(),
  geocoder: z.string().nullable(),
  checkedAt: z.string(),
});
export type ShopLocation = z.infer<typeof ShopLocationSchema>;

export const ShopStatusSchema = z.object({
  id: z.string(),
  name: z.string(),
  base: z.string(),
  auto: z.boolean(),
  reason: z.string(),
  checkedAt: z.string(),
  state: z.enum(["ok", "stopped", "skipped", "manual"]),
  robots: z.number().nullable(),
  pagesFetched: z.number(),
  productsWithPrice: z.number(),
  stoppedBy: z.string().nullable(),
  candidates: z.number().optional(),
  loginOrRequest: z.number().optional(),
  location: ShopLocationSchema.nullable().optional(),
});
export type ShopStatus = z.infer<typeof ShopStatusSchema>;

export const PriceFileSchema = z.object({
  version: z.literal(1),
  generatedAt: z.string().nullable(),
  note: z.string(),
  userAgent: z.string(),
  shops: z.array(ShopStatusSchema),
  offers: z.array(ShopOfferSchema),
});
export type PriceFile = z.infer<typeof PriceFileSchema>;

/** Liest die Datei tolerant: ungültige Einzeleinträge werden verworfen statt die ganze Ansicht zu blockieren. */
export function parsePriceFile(raw: unknown): PriceFile | null {
  if (!raw || typeof raw !== "object") return null;
  const r = raw as Record<string, unknown>;
  const shops = Array.isArray(r.shops) ? r.shops.flatMap((s) => { const p = ShopStatusSchema.safeParse(s); return p.success ? [p.data] : []; }) : [];
  const offers = Array.isArray(r.offers) ? r.offers.flatMap((o) => { const p = ShopOfferSchema.safeParse(o); return p.success ? [p.data] : []; }) : [];
  const head = PriceFileSchema.pick({ version: true, generatedAt: true, note: true, userAgent: true }).safeParse(r);
  return head.success ? { ...head.data, shops, offers } : null;
}

export type OfferGroup = MaterialGroup | "COPPER" | "OTHER";
export const OFFER_GROUP_LABEL: Record<OfferGroup, string> = {
  STEEL: "Stahl",
  STAINLESS: "Edelstahl",
  ALUMINIUM: "Aluminium",
  CAST: "Guss",
  COPPER: "Messing/Kupfer",
  OTHER: "Sonstiges",
};
export type OfferShape = Shape | "PROFILE" | "OTHER";
export const OFFER_SHAPE_LABEL: Record<OfferShape, string> = {
  ROUND: "Rund",
  SQUARE: "Vierkant",
  FLAT: "Flach",
  TUBE: "Rohr",
  HEX: "Sechskant",
  PLATE: "Blech/Platte",
  PROFILE: "Profil/Träger",
  OTHER: "Sonstiges",
};

export interface ClassifiedOffer extends ShopOffer {
  group: OfferGroup;
  shape: OfferShape;
  dims: Dims;
  gradeId: string | null;
  /** Hauptmaß in mm (Ø, Kante, Breite …) für Filter/Sortierung, sonst null */
  mainMm: number | null;
}

const GROUP_WORDS: Array<[OfferGroup, RegExp]> = [
  ["STAINLESS", /edelstahl|niro|inox|rostfrei|v2a|v4a|1\.4\d{3}|stainless|nerez/i],
  ["ALUMINIUM", /alu(minium)?\b|aluminium|almg|alsi|alzn|almgsi|en aw|aw-?\d{4}|hliník/i],
  ["CAST", /guss|gusseisen|grauguss|gg-?\d{2}|ggg|gjl|gjs|strangguss|litin/i],
  ["COPPER", /messing|kupfer|bronze|cuzn|cusn|ms58|mosaz|měď/i],
  ["STEEL", /stahl|steel|s235|s355|c45|42crmo4|16mncr5|st37|st52|ocel|baustahl|automatenstahl|11smnpb|1\.0\d{3}|1\.7\d{3}/i],
];
const SHAPE_WORDS: Array<[OfferShape, RegExp]> = [
  ["TUBE", /rohr|tube|pipe|hohl|trubk|jekl/i],
  ["PLATE", /blech|platte|plate|sheet|tafel|zuschnitt|plech|band/i],
  ["PROFILE", /träger|traeger|\bhea\b|\bheb\b|\bipe\b|\bunp\b|\bupe\b|winkel|u-?stahl|t-?stahl|profil|z-profil|nosník|úhelník/i],
  ["HEX", /sechskant|hex|šestihran/i],
  ["SQUARE", /vierkant|quadrat(?!rohr)|square|čtyřhran/i],
  ["FLAT", /flach|flat|ploch/i],
  ["ROUND", /rund|round|ronde|welle|kruh|Ø|ø|\bd\s?\d/i],
];

/** Shop-Artikelnamen (DE/EN/CZ) in die Schreibweise bringen, die der Anfrage-Parser versteht. */
export function normalizeOfferName(n: string): string {
  return n
    .replace(/(\d)\s*[xX×]\s*(?=\d)/g, "$1x")
    .replace(/\bMM\b/g, "mm")
    .replace(/\b(diameter|dia\.?|průměr|Durchmesser)\s*/gi, "Ø")
    .replace(/\b(round\s+(bar|steel)|tyč\s+kruhová)\b/gi, "rund")
    .replace(/\bflat\s+bar\b/gi, "flach")
    .replace(/\bsquare\s+bar\b/gi, "vierkant")
    .replace(/\bhexagon(al)?\s+bar\b/gi, "sechskant")
    .replace(/\b(sheet\s+metal\s+blank|sheet\s+metal|plate)\b/gi, "Platte")
    .replace(/\bthickness\b/gi, "");
}

export function classifyOffer(o: ShopOffer): ClassifiedOffer {
  const name = normalizeOfferName(o.name ?? "");
  let path = "";
  try {
    path = decodeURIComponent(new URL(o.url).pathname).replace(/[-_/]/g, " ");
  } catch {
    /* ungültige URL: nur Name verwenden */
  }
  const text = `${name} ${path}`;
  // Shop-Namen sind beliebiger Text: der Anfrage-Parser darf hier nie die ganze Ansicht abbrechen
  let parsed: ReturnType<typeof parseLine> = null;
  try {
    parsed = name ? parseLine(name, o.id) : null;
  } catch {
    parsed = null;
  }
  const group: OfferGroup = (GROUP_WORDS.find(([, re]) => re.test(text))?.[0] ?? parsed?.group ?? "OTHER") as OfferGroup;
  // Schlüsselwort im Namen (z. B. "Quadratrohr") hat Vorrang; Maße nur übernehmen, wenn der Parser dieselbe Form erkannt hat
  const kw = SHAPE_WORDS.find(([, re]) => re.test(name))?.[0] ?? null;
  const shape: OfferShape = (kw ?? parsed?.shape ?? SHAPE_WORDS.find(([, re]) => re.test(path))?.[0] ?? "OTHER") as OfferShape;
  const dims: Dims = parsed?.shape === shape ? parsed.dims : {};
  const mainMm = dims.d ?? dims.a ?? dims.sw ?? dims.b ?? dims.t ?? null;
  return { ...o, group, shape, dims, gradeId: parsed?.gradeId ?? null, mainMm: typeof mainMm === "number" ? mainMm : null };
}

export const VAT_LABEL: Record<ShopOffer["vat"], string> = { net: "netto", gross: "brutto", unknown: "MwSt. ?" };
export const UNIT_LABEL: Record<ShopOffer["unit"], string> = { kg: "/ kg", m: "/ m", piece: "/ Stk", cm: "/ cm", t: "/ t", m2: "/ m²", unknown: "Einheit ?" };

/** "vor 3 Std." usw. – relativ zu `now`. */
export function ageLabel(iso: string, now = Date.now()): string {
  const min = Math.max(0, Math.round((now - Date.parse(iso)) / 60000));
  if (min < 60) return `vor ${min} Min.`;
  const h = Math.round(min / 60);
  if (h < 48) return `vor ${h} Std.`;
  return `vor ${Math.round(h / 24)} Tagen`;
}

/** Preise sind nur vergleichbar bei gleicher Währung, MwSt.-Basis und Einheit. */
export function comparableKey(o: Pick<ShopOffer, "currency" | "vat" | "unit">): string {
  return `${o.currency ?? "?"}|${o.vat}|${o.unit}`;
}
