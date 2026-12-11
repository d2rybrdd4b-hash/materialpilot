import "server-only";
import { randomUUID } from "node:crypto";
import { and, desc, eq } from "drizzle-orm";
import { db } from "./db/client";
import * as t from "./db/tables";
import { SupplierSchema, type Supplier } from "@/domain/supplier";
import { GeoLocationSchema, type GeoLocation } from "@/domain/geo";
import { OfferSchema, SupplierQuoteSchema, type Offer, type SupplierQuote } from "@/domain/offer/types";
import { DeliverySchema, SettingsSchema, type DemandRequest, type RequestInput, type Settings } from "@/domain/request";
import { DemandLineSchema } from "@/domain/material/types";
import { dimsLabel } from "@/domain/material/geometry";
import { z } from "zod";
import type { AdapterResult } from "./adapters/types";

const now = () => new Date().toISOString();

// ---------- Lieferanten ----------
function userLocations(): Map<string, GeoLocation> {
  return new Map(db().select().from(t.supplierLocations).all().map((r) => [r.supplierId, GeoLocationSchema.parse(r.data)]));
}

/** Nutzer-Standort hat Vorrang vor dem Registry-Wert (Demo: fiktiv, real: leer). */
function withLocation(s: Supplier, locs: Map<string, GeoLocation>): Supplier {
  const l = locs.get(s.id);
  return l ? { ...s, location: l } : s;
}

export function listSuppliers(): Supplier[] {
  const locs = userLocations();
  return db()
    .select()
    .from(t.suppliers)
    .all()
    .map((r) => withLocation(SupplierSchema.parse(r.data), locs))
    .sort((a, b) => Number(b.isReference) - Number(a.isReference) || Number(a.isDemo) - Number(b.isDemo) || a.name.localeCompare(b.name, "de"));
}

export function getSupplier(id: string): Supplier | null {
  const r = db().select().from(t.suppliers).where(eq(t.suppliers.id, id)).get();
  return r ? withLocation(SupplierSchema.parse(r.data), userLocations()) : null;
}

export function setSupplierLocation(id: string, loc: GeoLocation | null): Supplier | null {
  if (!getSupplier(id)) return null;
  if (loc === null) db().delete(t.supplierLocations).where(eq(t.supplierLocations.supplierId, id)).run();
  else {
    const data = GeoLocationSchema.parse(loc);
    db().insert(t.supplierLocations).values({ supplierId: id, data, updatedAt: now() })
      .onConflictDoUpdate({ target: t.supplierLocations.supplierId, set: { data, updatedAt: now() } }).run();
  }
  return getSupplier(id);
}

export function createCustomSupplier(input: { name: string; country: string; url: string | null }): Supplier {
  const slug = input.name.toLowerCase().normalize("NFKD").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 40) || "lieferant";
  let id = `custom-${slug}`;
  if (getSupplier(id)) id = `${id}-${randomUUID().slice(0, 6)}`;
  const s = SupplierSchema.parse({
    id, name: input.name, country: input.country, url: input.url, type: "CUSTOM", groups: [],
    adapterStatus: "MANUAL_ONLY", approvalStatus: "NOT_APPLICABLE", notes: "Vom Nutzer angelegt – nur manuelle Angebote.",
  });
  db().insert(t.suppliers).values({ id, name: s.name, data: s, isCustom: true, updatedAt: now() }).run();
  return s;
}

// ---------- Anfragen ----------
function toRequest(r: typeof t.requests.$inferSelect): DemandRequest {
  return {
    id: r.id,
    name: r.name,
    dataMode: r.dataMode as DemandRequest["dataMode"],
    delivery: DeliverySchema.parse(r.delivery),
    lines: z.array(DemandLineSchema).parse(r.lines),
    createdAt: r.createdAt,
    updatedAt: r.updatedAt,
  };
}

export function listRequests(): DemandRequest[] {
  return db().select().from(t.requests).orderBy(desc(t.requests.updatedAt)).all().map(toRequest);
}

export function getRequest(id: string): DemandRequest | null {
  const r = db().select().from(t.requests).where(eq(t.requests.id, id)).get();
  return r ? toRequest(r) : null;
}

export function createRequest(input: RequestInput): DemandRequest {
  const id = randomUUID();
  const ts = now();
  db().insert(t.requests).values({ id, name: input.name, dataMode: input.dataMode, delivery: input.delivery, lines: input.lines, createdAt: ts, updatedAt: ts }).run();
  return getRequest(id)!;
}

export function updateRequest(id: string, input: Partial<RequestInput>): DemandRequest | null {
  const cur = getRequest(id);
  if (!cur) return null;
  db()
    .update(t.requests)
    .set({
      name: input.name ?? cur.name,
      dataMode: input.dataMode ?? cur.dataMode,
      delivery: input.delivery ?? cur.delivery,
      lines: input.lines ?? cur.lines,
      updatedAt: now(),
    })
    .where(eq(t.requests.id, id))
    .run();
  if (input.lines) {
    // Angebote zu gelöschten Positionen entfernen
    const ids = new Set(input.lines.map((l) => l.id));
    for (const o of listManualOffers(id)) if (!ids.has(o.demandLineId)) deleteManualOffer(id, o.id);
  }
  return getRequest(id);
}

export function deleteRequest(id: string): boolean {
  return db().delete(t.requests).where(eq(t.requests.id, id)).run().changes > 0;
}

// ---------- Manuelle Angebote ----------
export function listManualOffers(requestId: string): Offer[] {
  return db().select().from(t.manualOffers).where(eq(t.manualOffers.requestId, requestId)).all().map((r) => OfferSchema.parse(r.data));
}

export function upsertManualOffer(requestId: string, offer: Offer): Offer {
  const ts = now();
  const o = OfferSchema.parse({ ...offer, source: "MANUAL", fetchedAt: offer.fetchedAt || ts });
  const existing = db().select().from(t.manualOffers).where(and(eq(t.manualOffers.requestId, requestId), eq(t.manualOffers.id, o.id))).get();
  if (existing) {
    db().update(t.manualOffers).set({ data: o, lineId: o.demandLineId, supplierId: o.supplierId, updatedAt: ts }).where(eq(t.manualOffers.id, o.id)).run();
  } else {
    // je Position und Lieferant genau ein Angebot
    db().delete(t.manualOffers).where(and(eq(t.manualOffers.requestId, requestId), eq(t.manualOffers.lineId, o.demandLineId), eq(t.manualOffers.supplierId, o.supplierId))).run();
    db().insert(t.manualOffers).values({ id: o.id, requestId, lineId: o.demandLineId, supplierId: o.supplierId, data: o, createdAt: ts, updatedAt: ts }).run();
  }
  recordObservation(requestId, o);
  return o;
}

export function deleteManualOffer(requestId: string, offerId: string): boolean {
  return db().delete(t.manualOffers).where(and(eq(t.manualOffers.requestId, requestId), eq(t.manualOffers.id, offerId))).run().changes > 0;
}

// ---------- Lieferantenkonditionen ----------
export function listQuotes(requestId: string): SupplierQuote[] {
  return db().select().from(t.supplierQuotes).where(eq(t.supplierQuotes.requestId, requestId)).all().map((r) => SupplierQuoteSchema.parse(r.data));
}

export function upsertQuote(requestId: string, q: SupplierQuote): SupplierQuote {
  const ts = now();
  const data = SupplierQuoteSchema.parse({ ...q, source: "MANUAL", updatedAt: ts });
  db()
    .insert(t.supplierQuotes)
    .values({ requestId, supplierId: q.supplierId, data, updatedAt: ts })
    .onConflictDoUpdate({ target: [t.supplierQuotes.requestId, t.supplierQuotes.supplierId], set: { data, updatedAt: ts } })
    .run();
  return data;
}

// ---------- Suchläufe ----------
export function createRun(requestId: string, mode: string): { id: string; startedAt: string } {
  const id = `run-${randomUUID().slice(0, 8)}`;
  const startedAt = now();
  db().insert(t.searchRuns).values({ id, requestId, mode, status: "RUNNING", startedAt, results: [] }).run();
  return { id, startedAt };
}

export function finishRun(id: string, status: string, results: AdapterResult[]) {
  db().update(t.searchRuns).set({ status, finishedAt: now(), results }).where(eq(t.searchRuns.id, id)).run();
  for (const r of results) {
    for (const o of r.offers) if (o.source !== "DEMO") recordObservation(null, o);
  }
}

export interface RunRecord {
  id: string;
  requestId: string;
  mode: string;
  status: string;
  startedAt: string;
  finishedAt: string | null;
  results: AdapterResult[];
}

export function latestRun(requestId: string, mode: string): RunRecord | null {
  const r = db()
    .select()
    .from(t.searchRuns)
    .where(and(eq(t.searchRuns.requestId, requestId), eq(t.searchRuns.mode, mode)))
    .orderBy(desc(t.searchRuns.startedAt))
    .get();
  return r ? { ...r, results: r.results as AdapterResult[] } : null;
}

// ---------- Preisbeobachtungen (append-only) ----------
export function recordObservation(requestId: string | null, o: Offer) {
  if (o.source === "DEMO") return;
  db()
    .insert(t.priceObservations)
    .values({
      observedAt: now(), supplierId: o.supplierId, source: o.source, requestId, offerId: o.id, gradeId: o.offered.gradeId,
      shape: o.offered.shape, dims: dimsLabel(o.offered.shape, o.offered.dims), priceAmount: o.priceAmount, priceUnit: o.priceUnit,
      currency: o.currency, taxBasis: o.taxBasis, url: o.url, data: o,
    })
    .run();
}

export function countObservations(): number {
  return db().select().from(t.priceObservations).all().length;
}

// ---------- Einstellungen ----------
export function getSettings(): Settings {
  const r = db().select().from(t.settings).where(eq(t.settings.key, "app")).get();
  return SettingsSchema.parse(r?.value ?? {});
}

export function saveSettings(s: Settings): Settings {
  const v = SettingsSchema.parse(s);
  db().insert(t.settings).values({ key: "app", value: v }).onConflictDoUpdate({ target: t.settings.key, set: { value: v } }).run();
  return v;
}

// ---------- Datenschutz ----------
export function exportAll() {
  const d = db();
  return {
    exportedAt: now(),
    requests: listRequests(),
    manualOffers: d.select().from(t.manualOffers).all(),
    supplierQuotes: d.select().from(t.supplierQuotes).all(),
    customSuppliers: d.select().from(t.suppliers).where(eq(t.suppliers.isCustom, true)).all(),
    supplierLocations: d.select().from(t.supplierLocations).all(),
    priceObservations: d.select().from(t.priceObservations).all(),
    settings: getSettings(),
  };
}

/** Löscht alle Nutzerdaten (Anfragen, Angebote, Läufe, Beobachtungen, eigene Lieferanten, Einstellungen). */
export function deleteAllUserData() {
  const d = db();
  d.transaction((tx) => {
    tx.delete(t.searchRuns).run();
    tx.delete(t.manualOffers).run();
    tx.delete(t.supplierQuotes).run();
    tx.delete(t.requests).run();
    tx.delete(t.suppliers).where(eq(t.suppliers.isCustom, true)).run();
    tx.delete(t.settings).run();
    tx.delete(t.supplierLocations).run();
  });
  // Append-only-Tabelle: Löschen ist erlaubt (Datenschutz), Ändern nicht.
  d.$client.exec("DELETE FROM price_observations");
}
