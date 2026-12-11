import { z } from "zod";
import { MATERIAL_GROUPS } from "./material/types";
import { GeoLocationSchema } from "./geo";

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
});
export type Supplier = z.infer<typeof SupplierSchema>;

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
