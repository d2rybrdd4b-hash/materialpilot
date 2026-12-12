"use client";

import { useCallback, useSyncExternalStore } from "react";
import { z } from "zod";

/**
 * Lokaler Speicher der Plattform (im Browser des Nutzers, kein Server):
 * Lieferort, Absenderprofil, Anfrageliste, gesendete Anfragen, eigene Kundenpreise.
 */
const EVT = "mp-store";

function read<T>(key: string, schema: z.ZodType<T>, fallback: T): T {
  if (typeof window === "undefined") return fallback;
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    const r = schema.safeParse(JSON.parse(raw));
    return r.success ? r.data : fallback;
  } catch {
    return fallback;
  }
}

const snapshots = new Map<string, { raw: string | null; value: unknown }>();
/** Stabiler Startwert je Schlüssel (useSyncExternalStore verlangt gleiche Referenz). */
const fallbacks = new Map<string, unknown>();

export function useStored<T>(key: string, schema: z.ZodType<T>, initial: T): [T, (v: T | ((old: T) => T)) => void] {
  if (!fallbacks.has(key)) fallbacks.set(key, initial);
  const fallback = fallbacks.get(key) as T;
  const subscribe = useCallback((cb: () => void) => {
    const h = (e: Event) => {
      if (e instanceof StorageEvent && e.key !== key) return;
      if (e instanceof CustomEvent && e.detail !== key) return;
      cb();
    };
    window.addEventListener("storage", h);
    window.addEventListener(EVT, h);
    return () => {
      window.removeEventListener("storage", h);
      window.removeEventListener(EVT, h);
    };
  }, [key]);
  const getSnapshot = useCallback(() => {
    const raw = localStorage.getItem(key);
    const c = snapshots.get(key);
    if (c && c.raw === raw) return c.value as T;
    const value = read(key, schema, fallback);
    snapshots.set(key, { raw, value });
    return value;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  const value = useSyncExternalStore(subscribe, getSnapshot, () => fallback);
  const set = useCallback((v: T | ((old: T) => T)) => {
    const next = typeof v === "function" ? (v as (o: T) => T)(read(key, schema, fallback)) : v;
    localStorage.setItem(key, JSON.stringify(next));
    window.dispatchEvent(new CustomEvent(EVT, { detail: key }));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  return [value, set];
}

/* ---------- Schemas ---------- */

export const OriginSchema = z.object({ lat: z.number(), lon: z.number(), label: z.string() }).nullable();
export const ORIGIN_KEY = "mp-price-origin";
export const useOrigin = () => useStored(ORIGIN_KEY, OriginSchema, null);

export const SenderSchema = z.object({
  company: z.string().default(""),
  person: z.string().default(""),
  street: z.string().default(""),
  zipCity: z.string().default(""),
  email: z.string().default(""),
  phone: z.string().default(""),
  vatId: z.string().default(""),
  deliveryPlace: z.string().default(""),
  customerNumbers: z.record(z.string(), z.string()).default({}),
});
export type Sender = z.infer<typeof SenderSchema>;
export const EMPTY_SENDER: Sender = { company: "", person: "", street: "", zipCity: "", email: "", phone: "", vatId: "", deliveryPlace: "", customerNumbers: {} };
export const useSender = () => useStored("mp-sender", SenderSchema, EMPTY_SENDER);

export const UNITS = ["Stk", "m", "kg", "t"] as const;
export const RfqItemSchema = z.object({
  id: z.string(),
  text: z.string(),
  qty: z.string().default(""),
  unit: z.enum(UNITS).default("Stk"),
  note: z.string().default(""),
  /** Herkunft, z. B. Shop-Artikel, nur informativ */
  refUrl: z.string().nullable().default(null),
});
export type RfqItem = z.infer<typeof RfqItemSchema>;
export const useCart = () => useStored("mp-rfq-cart", z.array(RfqItemSchema), []);

export const RFQ_STATUS = ["draft", "sent", "answered", "ordered", "declined"] as const;
export type RfqStatus = (typeof RFQ_STATUS)[number];
export const RFQ_STATUS_LABEL: Record<RfqStatus, string> = { draft: "Entwurf", sent: "Gesendet", answered: "Angebot erhalten", ordered: "Bestellt", declined: "Abgesagt" };

export const AnswerSchema = z.object({
  prices: z.record(z.string(), z.object({ price: z.string(), unit: z.enum(UNITS) })).default({}),
  freight: z.string().default(""),
  leadTime: z.string().default(""),
  offerNo: z.string().default(""),
  note: z.string().default(""),
  at: z.string(),
});
export type Answer = z.infer<typeof AnswerSchema>;

export const RfqSchema = z.object({
  id: z.string(),
  createdAt: z.string(),
  title: z.string(),
  template: z.string(),
  dueDate: z.string().default(""),
  deliveryPlace: z.string().default(""),
  items: z.array(RfqItemSchema),
  suppliers: z.array(z.object({ id: z.string(), name: z.string(), email: z.string().nullable(), status: z.enum(RFQ_STATUS), sentAt: z.string().nullable(), answer: AnswerSchema.nullable().default(null) })),
});
export type Rfq = z.infer<typeof RfqSchema>;
export const useRfqs = () => useStored("mp-rfqs", z.array(RfqSchema), []);

/** Eigener Preis (aus Angebot oder Kundenportal) – nur sichtbar in diesem Browser. */
export const CustomerPriceSchema = z.object({
  id: z.string(),
  supplierId: z.string(),
  supplierName: z.string(),
  text: z.string(),
  price: z.string(),
  unit: z.enum(UNITS),
  source: z.enum(["offer", "portal", "manual"]),
  date: z.string(),
  rfqId: z.string().nullable().default(null),
});
export type CustomerPrice = z.infer<typeof CustomerPriceSchema>;
export const useCustomerPrices = () => useStored("mp-customer-prices", z.array(CustomerPriceSchema), []);

export const uid = () => (typeof crypto !== "undefined" && "randomUUID" in crypto ? crypto.randomUUID() : Math.random().toString(36).slice(2));
