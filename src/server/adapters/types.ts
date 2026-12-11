import type { DemandLine } from "@/domain/material/types";
import type { DataMode, Offer, SupplierQuote } from "@/domain/offer/types";

export const RESULT_STATUS = [
  "OK",
  "NO_MATCH",
  "LOGIN_REQUIRED",
  "BLOCKED",
  "TIMEOUT",
  "PRICE_MISSING",
  "PARSER_ERROR",
  "NOT_INTEGRATED",
  "DISABLED",
  "NETWORK_ERROR",
  "ABORTED",
  "MANUAL",
] as const;
export type ResultStatus = (typeof RESULT_STATUS)[number];

export const RESULT_LABEL: Record<ResultStatus, string> = {
  OK: "Angebote gefunden",
  NO_MATCH: "keine passenden Treffer",
  LOGIN_REQUIRED: "Login erforderlich",
  BLOCKED: "Zugriff gesperrt – ausgesetzt",
  TIMEOUT: "Zeitüberschreitung",
  PRICE_MISSING: "Treffer ohne Preis",
  PARSER_ERROR: "Seite nicht auswertbar",
  NOT_INTEGRATED: "nicht integriert",
  DISABLED: "Adapter nicht freigegeben",
  NETWORK_ERROR: "Netzwerkfehler",
  ABORTED: "abgebrochen",
  MANUAL: "eigene Angebote",
};

/** Transiente Fehler dürfen mit Backoff wiederholt werden. */
export const TRANSIENT: ResultStatus[] = ["NETWORK_ERROR"];

export interface DeliveryTarget {
  postcode: string;
  city: string;
  country: string;
}

export interface SearchContext {
  signal: AbortSignal;
  runId: string;
  mode: DataMode;
  now: () => Date;
}

export interface AdapterResult {
  supplierId: string;
  status: ResultStatus;
  message: string;
  offers: Offer[];
  quote: SupplierQuote | null;
  fetchedAt: string | null;
  fromCache: boolean;
  durationMs: number;
  attempts: number;
}

export interface SupplierAdapter {
  id: string;
  supplierId: string;
  /** Domain für Concurrency-Begrenzung (1 Anfrage je Domain). */
  domain: string;
  enabled: boolean;
  disabledReason?: string;
  /** Eigenes Zeitlimit (überschreibt das globale). */
  timeoutMs?: number;
  cacheable: boolean;
  search(lines: DemandLine[], delivery: DeliveryTarget, ctx: SearchContext): Promise<Omit<AdapterResult, "durationMs" | "attempts" | "fromCache">>;
  quoteShipping?(lines: DemandLine[], delivery: DeliveryTarget, ctx: SearchContext): Promise<SupplierQuote | null>;
  verifyProduct?(url: string, ctx: SearchContext): Promise<ProductVerification>;
}

export interface ProductVerification {
  ok: boolean;
  status: ResultStatus;
  message: string;
  title?: string;
  sku?: string;
  priceAmount?: string;
  priceCurrency?: string;
  priceUnitCode?: string;
  taxIncluded?: boolean | null;
  availability?: string;
  fetchedAt?: string;
  url?: string;
}

export class AdapterError extends Error {
  constructor(public status: ResultStatus, message: string) {
    super(message);
  }
}
