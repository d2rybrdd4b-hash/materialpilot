import { z } from "zod";
import { DimsSchema, MATERIAL_GROUPS, PROCESSES, SHAPES } from "../material/types";

/** Dezimalzahl als String (z. B. "12.50"). Geld wird nie als binärer Float gespeichert. */
const DecStr = z.string().regex(/^-?\d+(\.\d+)?$/, "Dezimalzahl mit Punkt erwartet");

export const DATA_MODES = ["DEMO", "MANUAL", "RESEARCH"] as const;
export type DataMode = (typeof DATA_MODES)[number];
export const DATA_MODE_LABEL: Record<DataMode, string> = {
  DEMO: "Demo (synthetisch)",
  MANUAL: "Eigene Angebote",
  RESEARCH: "Recherche (öffentliche Quellen)",
};

export const SOURCES = ["API", "FEED", "PUBLIC_PAGE", "SEARCH_INDEX", "MANUAL", "DEMO"] as const;
export type OfferSource = (typeof SOURCES)[number];
export const SOURCE_LABEL: Record<OfferSource, string> = {
  API: "Händler-API",
  FEED: "Datenfeed",
  PUBLIC_PAGE: "Öffentliche Produktseite",
  SEARCH_INDEX: "Suchindex (nur Hinweis)",
  MANUAL: "Eigene Eingabe",
  DEMO: "Demo – synthetisch",
};

export const URL_QUALITY = ["EXACT_PRODUCT", "SIZE_LIST", "CATEGORY", "SHOP"] as const;
export type UrlQuality = (typeof URL_QUALITY)[number];
export const URL_QUALITY_LABEL: Record<UrlQuality, string> = {
  EXACT_PRODUCT: "Produkt",
  SIZE_LIST: "Maßpreisliste",
  CATEGORY: "Kategorie",
  SHOP: "Shop/Login",
};

export const PRICE_UNITS = ["KG", "100KG", "T", "M", "CM", "PIECE"] as const;
export type PriceUnit = (typeof PRICE_UNITS)[number];
export const PRICE_UNIT_LABEL: Record<PriceUnit, string> = {
  KG: "je kg",
  "100KG": "je 100 kg",
  T: "je t",
  M: "je m",
  CM: "je cm",
  PIECE: "je Stück/Stange/Platte",
};

export const TAX_BASIS = ["NET", "GROSS", "UNKNOWN"] as const;
export type TaxBasis = (typeof TAX_BASIS)[number];

export const SALE_MODES = ["CUT_TO_LENGTH", "WHOLE_BAR", "PIECE", "UNKNOWN"] as const;
export type SaleMode = (typeof SALE_MODES)[number];
export const SALE_MODE_LABEL: Record<SaleMode, string> = {
  CUT_TO_LENGTH: "Zuschnitt auf Länge",
  WHOLE_BAR: "nur ganze Stangen",
  PIECE: "je Stück (Platte/Zuschnitt fix)",
  UNKNOWN: "Abnahmeart unbekannt",
};

export const STOCK_STATUS = ["QTY_CONFIRMED", "IN_STOCK_UNCONFIRMED", "PARTIAL", "ORDERABLE", "UNAVAILABLE", "UNKNOWN"] as const;
export type StockStatus = (typeof STOCK_STATUS)[number];
export const STOCK_LABEL: Record<StockStatus, string> = {
  QTY_CONFIRMED: "Menge bestätigt",
  IN_STOCK_UNCONFIRMED: "lagernd, Menge offen",
  PARTIAL: "Teilmenge",
  ORDERABLE: "bestellbar",
  UNAVAILABLE: "nicht verfügbar",
  UNKNOWN: "Bestand unbekannt",
};

export const MATCH_STATUS = ["EXACT", "POSSIBLE", "MISMATCH", "UNKNOWN"] as const;
export type MatchStatus = (typeof MATCH_STATUS)[number];
export const MATCH_LABEL: Record<MatchStatus, string> = {
  EXACT: "passt exakt",
  POSSIBLE: "möglich – prüfen",
  MISMATCH: "passt nicht",
  UNKNOWN: "Merkmale unbekannt",
};

export const VERIFICATION = ["VERIFIED_BY_USER", "UNVERIFIED", "SYNTHETIC"] as const;

export const CUTTING_STATUS = ["INCLUDED", "PER_CUT", "NONE", "UNKNOWN"] as const;
export type CuttingStatus = (typeof CUTTING_STATUS)[number];

export const FxSchema = z.object({
  eurPerUnit: DecStr, // 1 Einheit Fremdwährung = x EUR
  source: z.string().min(1),
  date: z.string().min(1),
});

export const TierSchema = z.object({
  minQty: DecStr,
  unit: z.enum(["kg", "m", "piece"]),
  amount: DecStr,
});

/** Angebotene Merkmale (was der Händler tatsächlich anbietet). */
export const OfferedSpecSchema = z.object({
  gradeId: z.string().nullable(),
  gradeText: z.string().nullable().default(null),
  group: z.enum(MATERIAL_GROUPS).nullable().default(null),
  shape: z.enum(SHAPES).nullable(),
  dims: DimsSchema,
  condition: z.string().nullable().default(null),
  process: z.enum(PROCESSES).nullable().default(null),
  tolerance: z.string().nullable().default(null),
  certificate: z.string().nullable().default(null),
});
export type OfferedSpec = z.infer<typeof OfferedSpecSchema>;

export const OfferSchema = z.object({
  id: z.string(),
  demandLineId: z.string(),
  supplierId: z.string(),
  sku: z.string().nullable().default(null),
  originalTitle: z.string().default(""),
  url: z.string().nullable().default(null),
  urlQuality: z.enum(URL_QUALITY).nullable().default(null),
  offered: OfferedSpecSchema,
  priceAmount: DecStr.nullable(),
  priceUnit: z.enum(PRICE_UNITS).nullable(),
  currency: z.string().length(3).default("EUR"),
  fx: FxSchema.nullable().default(null),
  taxBasis: z.enum(TAX_BASIS).default("UNKNOWN"),
  vatRatePercent: DecStr.nullable().default(null),
  tiers: z.array(TierSchema).default([]),
  tierSource: z.string().nullable().default(null),
  saleMode: z.enum(SALE_MODES).default("UNKNOWN"),
  barLengthMm: z.number().positive().nullable().default(null),
  kerfMm: z.number().nonnegative().nullable().default(null),
  cutting: z.enum(CUTTING_STATUS).default("UNKNOWN"),
  cutCostPerCut: DecStr.nullable().default(null),
  minQty: z.object({ value: DecStr, unit: z.enum(["kg", "m", "piece"]) }).nullable().default(null),
  billingKgPerM: DecStr.nullable().default(null),
  billingKgPerPiece: DecStr.nullable().default(null),
  positionCosts: z.array(z.object({ label: z.string(), amount: DecStr })).default([]),
  stockStatus: z.enum(STOCK_STATUS).default("UNKNOWN"),
  stockQtyText: z.string().nullable().default(null),
  shipReadiness: z.string().nullable().default(null), // Versandbereitschaft (Händlerangabe)
  leadTimeDays: z.number().int().nonnegative().nullable().default(null), // tatsächliche Lieferzeit, falls bestätigt
  source: z.enum(SOURCES),
  fetchedAt: z.string(), // ISO-Zeitpunkt des Abrufs/der Erfassung
  sourceUpdatedAt: z.string().nullable().default(null),
  staleAt: z.string().nullable().default(null),
  validUntil: z.string().nullable().default(null),
  evidence: z.string().default(""), // Belegtext (gekürzt, nie als HTML gerendert)
  verification: z.enum(VERIFICATION).default("UNVERIFIED"),
  notes: z.string().default(""),
});
export type Offer = z.infer<typeof OfferSchema>;

export const FREIGHT_STATUS = ["CONFIRMED", "FREE_CONFIRMED", "UNKNOWN", "SCENARIO"] as const;
export type FreightStatus = (typeof FREIGHT_STATUS)[number];
export const FREIGHT_LABEL: Record<FreightStatus, string> = {
  CONFIRMED: "bestätigt",
  FREE_CONFIRMED: "frei Haus (bestätigt)",
  UNKNOWN: "unbekannt",
  SCENARIO: "Schätzung (Szenario)",
};

export const FreightGroupSchema = z.object({
  label: z.string().default("Versand"),
  status: z.enum(FREIGHT_STATUS).default("UNKNOWN"),
  amount: DecStr.nullable().default(null), // netto EUR; bei SCENARIO der Schätzwert
  source: z.string().default(""),
  tariffDate: z.string().nullable().default(null),
});
export type FreightGroup = z.infer<typeof FreightGroupSchema>;

/** Lieferantenbezogene Kosten je Vergleich (gemeinsame Fracht etc.). */
export const SupplierQuoteSchema = z.object({
  supplierId: z.string(),
  freight: z.array(FreightGroupSchema).default([{ label: "Versand", status: "UNKNOWN", amount: null, source: "", tariffDate: null }]),
  packaging: DecStr.nullable().default(null),
  surcharges: z.array(z.object({ label: z.string(), amount: DecStr })).default([]),
  minOrderValue: DecStr.nullable().default(null),
  minOrderSurcharge: DecStr.nullable().default(null),
  deliversToDestination: z.enum(["CONFIRMED", "UNCONFIRMED", "NO"]).default("UNCONFIRMED"),
  /** Selbstabholung beim Händler möglich? Nur „CONFIRMED“ wird als Option berechnet. */
  pickup: z.enum(["CONFIRMED", "UNCONFIRMED", "NO"]).default("UNCONFIRMED"),
  source: z.enum(SOURCES).default("MANUAL"),
  note: z.string().default(""),
  updatedAt: z.string().nullable().default(null),
});
export type SupplierQuote = z.infer<typeof SupplierQuoteSchema>;

export function defaultQuote(supplierId: string): SupplierQuote {
  return SupplierQuoteSchema.parse({ supplierId });
}
