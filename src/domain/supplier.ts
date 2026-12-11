import { z } from "zod";
import { MATERIAL_GROUPS } from "./material/types";
import { distanceKm, GeoLocationSchema, type GeoLocation } from "./geo";

export const ADAPTER_STATUS = [
  "REFERENCE_MANUAL", // EHG: Referenz, Preise nur manuell
  "NOT_INTEGRATED", // Kandidat, kein Adapter
  "DISABLED_PENDING_APPROVAL", // Adapter-Code vorhanden, Nutzung nicht freigegeben
  "ACTIVE", // freigegeben und aktiv
  "LOGIN_REQUIRED",
  "DEMO", // fiktiver Demo-Händler
  "MANUAL_ONLY", // vom Nutzer angelegt
] as const;
export type AdapterStatus = (typeof ADAPTER_STATUS)[number];
export const ADAPTER_STATUS_LABEL: Record<AdapterStatus, string> = {
  REFERENCE_MANUAL: "Referenz – Preise manuell",
  NOT_INTEGRATED: "nicht integriert",
  DISABLED_PENDING_APPROVAL: "Adapter vorbereitet, nicht freigegeben",
  ACTIVE: "aktiv",
  LOGIN_REQUIRED: "Login erforderlich",
  DEMO: "Demo – fiktiv",
  MANUAL_ONLY: "nur manuelle Angebote",
};

export const APPROVAL_STATUS = ["UNCHECKED", "IN_REVIEW", "APPROVED", "REJECTED", "NOT_APPLICABLE"] as const;
export type ApprovalStatus = (typeof APPROVAL_STATUS)[number];
export const APPROVAL_LABEL: Record<ApprovalStatus, string> = {
  UNCHECKED: "Nutzungsrechte ungeprüft",
  IN_REVIEW: "Prüfung läuft",
  APPROVED: "Nutzung freigegeben",
  REJECTED: "Nutzung nicht erlaubt",
  NOT_APPLICABLE: "–",
};

/**
 * Recherchierter Standort (Sitz, Niederlassung, Werk). Adresse und Quelle stammen aus öffentlichen Angaben;
 * die Koordinate ist nur die ungefähre Ortsmitte (kein Geocoding der Hausnummer).
 */
export const SupplierSiteSchema = z.object({
  name: z.string().min(1),
  address: z.string().nullable(),
  lat: z.number().min(-90).max(90),
  lon: z.number().min(-180).max(180),
  sourceUrl: z.string().url(),
  checkedAt: z.string(), // Recherchedatum (YYYY-MM-DD)
  note: z.string().default(""),
});
export type SupplierSite = z.infer<typeof SupplierSiteSchema>;

export const SUPPLIER_TYPE_LABEL = {
  SHOP: "Online-Shop",
  DISTRIBUTOR: "Lagerhändler",
  PRODUCER: "Hersteller (Werk)",
  DEMO: "Demo – fiktiv",
  CUSTOM: "eigener Eintrag",
} as const;

export const SupplierSchema = z.object({
  id: z.string().regex(/^[a-z0-9-]+$/),
  name: z.string().min(1),
  country: z.string().length(2), // ISO 3166-1 alpha-2
  url: z.string().url().nullable(),
  type: z.enum(["SHOP", "DISTRIBUTOR", "PRODUCER", "DEMO", "CUSTOM"]),
  groups: z.array(z.enum(MATERIAL_GROUPS)),
  adapterStatus: z.enum(ADAPTER_STATUS),
  approvalStatus: z.enum(APPROVAL_STATUS),
  isReference: z.boolean().default(false),
  isDemo: z.boolean().default(false),
  shippingArea: z.string().default("ungeprüft"),
  sources: z.array(z.object({ label: z.string(), url: z.string().url() })).default([]),
  notes: z.string().default(""),
  lastCheckAt: z.string().nullable().default(null),
  lastCheckResult: z.string().nullable().default(null),
  /** Standort für den Lieferradar. Reale Händler: nur vom Nutzer eingetragen (keine erfundenen Adressen). */
  location: GeoLocationSchema.nullable().default(null),
  /** Recherchierte Standorte (mit Quelle). Der Radar nutzt den nächstgelegenen, sofern kein eigener Standort eingetragen ist. */
  sites: z.array(SupplierSiteSchema).default([]),
});
export type Supplier = z.infer<typeof SupplierSchema>;

/**
 * Standort für den Radar: eigener/Demo-Standort hat Vorrang, sonst der nächstgelegene recherchierte Standort.
 * Ohne Ursprung wird der erste recherchierte Standort (Sitz) genommen.
 */
export function effectiveLocation(s: Supplier, origin: { lat: number; lon: number } | null): (GeoLocation & { site?: SupplierSite }) | null {
  if (s.location) return s.location;
  if (!s.sites.length) return null;
  let best = s.sites[0]!;
  if (origin) for (const site of s.sites) if (distanceKm(origin, site) < distanceKm(origin, best)) best = site;
  return { lat: best.lat, lon: best.lon, label: best.name, source: "RESEARCHED", site: best };
}

export const COUNTRY_LABEL: Record<string, string> = {
  DE: "Deutschland",
  AT: "Österreich",
  CH: "Schweiz",
  CZ: "Tschechien",
  SK: "Slowakei",
  PL: "Polen",
  IT: "Italien",
  NL: "Niederlande",
  FR: "Frankreich",
  XX: "fiktiv",
  ZZ: "Land ungeprüft",
};

export function countryLabel(code: string): string {
  return COUNTRY_LABEL[code] ?? code;
}

export const EHG_ID = "ehg";
