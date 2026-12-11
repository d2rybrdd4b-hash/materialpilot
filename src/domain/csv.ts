import { parseLine } from "./material/parse";
import type { DemandLine } from "./material/types";
import { specFromLine } from "./matching/match";
import { OfferSchema, type Offer, type PriceUnit, type SaleMode, type StockStatus, type CuttingStatus, type UrlQuality } from "./offer/types";
import { parseDec } from "./money";
import { safeExternalUrl } from "./links";

/** Minimaler CSV-Parser (RFC 4180, Trennzeichen ; oder , automatisch, Anführungszeichen). */
export function parseCsv(text: string): string[][] {
  const clean = text.replace(/^﻿/, "");
  const firstLine = clean.split(/\r?\n/)[0] ?? "";
  const sep = (firstLine.match(/;/g)?.length ?? 0) >= (firstLine.match(/,/g)?.length ?? 0) ? ";" : ",";
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let q = false;
  for (let i = 0; i < clean.length; i++) {
    const c = clean[i]!;
    if (q) {
      if (c === '"' && clean[i + 1] === '"') {
        cell += '"';
        i++;
      } else if (c === '"') q = false;
      else cell += c;
    } else if (c === '"') q = true;
    else if (c === sep) {
      row.push(cell);
      cell = "";
    } else if (c === "\n" || c === "\r") {
      if (c === "\r" && clean[i + 1] === "\n") i++;
      row.push(cell);
      if (row.some((x) => x.trim() !== "")) rows.push(row.map((x) => x.trim()));
      row = [];
      cell = "";
    } else cell += c;
  }
  row.push(cell);
  if (row.some((x) => x.trim() !== "")) rows.push(row.map((x) => x.trim()));
  return rows;
}

const norm = (h: string) => h.toLowerCase().replace(/ä/g, "ae").replace(/ö/g, "oe").replace(/ü/g, "ue").replace(/ß/g, "ss").normalize("NFKD").replace(/[̀-ͯ]/g, "").replace(/[^a-z0-9]/g, "");

/**
 * Bedarfs-CSV: entweder mit Kopfzeile (werkstoff, form, abmessung, menge, einheit, einzellaenge_mm, zustand, notiz)
 * oder ohne Kopfzeile – dann wird jede Zeile als Freitext gelesen.
 */
export function demandFromCsv(text: string, idFactory: (i: number) => string): DemandLine[] {
  const rows = parseCsv(text);
  if (rows.length === 0) return [];
  const header = rows[0]!.map(norm);
  const hasHeader = header.some((h) => ["werkstoff", "material", "guete"].includes(h));
  const body = hasHeader ? rows.slice(1) : rows;
  const col = (r: string[], ...names: string[]) => {
    const i = header.findIndex((h) => names.includes(h));
    return i >= 0 ? r[i] ?? "" : "";
  };
  return body
    .map((r, i) => {
      if (!hasHeader) return parseLine(r.join(" "), idFactory(i));
      const lenMm = col(r, "einzellaengemm", "einzellaenge", "laengemm");
      const qty = col(r, "menge", "anzahl");
      const unit = col(r, "einheit");
      const txt = [
        col(r, "werkstoff", "material", "guete"),
        col(r, "zustand", "lieferzustand"),
        col(r, "form"),
        col(r, "abmessung", "abmessungen", "mass"),
        lenMm && unit.toLowerCase().startsWith("st") ? `${qty} x ${lenMm} mm` : `${qty} ${unit}`,
        col(r, "toleranz"),
      ].filter(Boolean).join(" ");
      const line = parseLine(txt, idFactory(i));
      if (line) {
        line.originalText = r.join(" | ");
        line.notes = col(r, "notiz", "bemerkung");
      }
      return line;
    })
    .filter((l): l is DemandLine => l !== null);
}

const UNIT: Record<string, PriceUnit> = { kg: "KG", "100kg": "100KG", t: "T", m: "M", cm: "CM", stk: "PIECE", stueck: "PIECE", stuck: "PIECE", stange: "PIECE" };
const SALE: Record<string, SaleMode> = { zuschnitt: "CUT_TO_LENGTH", stange: "WHOLE_BAR", stangen: "WHOLE_BAR", stueck: "PIECE", stuck: "PIECE" };
const CUT: Record<string, CuttingStatus> = { inkl: "INCLUDED", inklusive: "INCLUDED", jeschnitt: "PER_CUT", keine: "NONE", unbekannt: "UNKNOWN" };
const STOCK: Record<string, StockStatus> = {
  bestaetigt: "QTY_CONFIRMED", lagernd: "IN_STOCK_UNCONFIRMED", teilmenge: "PARTIAL", bestellbar: "ORDERABLE", nicht: "UNAVAILABLE", unbekannt: "UNKNOWN",
};
const LINK: Record<string, UrlQuality> = { produkt: "EXACT_PRODUCT", massliste: "SIZE_LIST", masspreisliste: "SIZE_LIST", kategorie: "CATEGORY", shop: "SHOP" };

export interface OfferCsvResult {
  offers: Offer[];
  errors: string[];
}

/**
 * Angebots-CSV (Kopfzeile Pflicht): position;lieferant;preis;einheit;waehrung;steuer;ust;abnahme;stangenlaenge_mm;
 * zuschnitt;schnittkosten;bestand;lieferzeit_tage;url;link_typ;exakt;notiz
 * `position` = laufende Nummer der Bedarfsposition (1, 2, …). Lieferant = ID oder Name aus der Lieferantenliste.
 */
export function offersFromCsv(
  text: string,
  lines: DemandLine[],
  resolveSupplier: (s: string) => string | null,
  idFactory: () => string,
  nowIso: string,
): OfferCsvResult {
  const rows = parseCsv(text);
  const errors: string[] = [];
  if (rows.length < 2) return { offers: [], errors: ["Keine Datenzeilen gefunden (Kopfzeile erforderlich)."] };
  const header = rows[0]!.map(norm);
  const get = (r: string[], name: string) => {
    const i = header.indexOf(norm(name));
    return i >= 0 ? (r[i] ?? "").trim() : "";
  };
  for (const req of ["position", "lieferant", "preis", "einheit", "steuer"]) {
    if (!header.includes(req)) errors.push(`Spalte „${req}“ fehlt.`);
  }
  if (errors.length) return { offers: [], errors };
  const offers: Offer[] = [];
  rows.slice(1).forEach((r, idx) => {
    const rowNo = idx + 2;
    const pos = Number(get(r, "position"));
    const line = lines[pos - 1];
    if (!line) return errors.push(`Zeile ${rowNo}: Position ${get(r, "position")} existiert nicht.`);
    const supplierId = resolveSupplier(get(r, "lieferant"));
    if (!supplierId) return errors.push(`Zeile ${rowNo}: Lieferant „${get(r, "lieferant")}“ unbekannt – bitte zuerst anlegen.`);
    const price = parseDec(get(r, "preis"));
    const unit = UNIT[norm(get(r, "einheit"))];
    if (get(r, "preis") && price === null) return errors.push(`Zeile ${rowNo}: Preis „${get(r, "preis")}“ ungültig.`);
    if (!unit) return errors.push(`Zeile ${rowNo}: Einheit „${get(r, "einheit")}“ unbekannt (kg, 100kg, t, m, cm, stk).`);
    const steuer = norm(get(r, "steuer"));
    const taxBasis = steuer === "netto" ? "NET" : steuer === "brutto" ? "GROSS" : "UNKNOWN";
    const url = get(r, "url");
    const safe = url ? safeExternalUrl(url) : null;
    if (url && !safe) errors.push(`Zeile ${rowNo}: Link verworfen (nur https ohne Zugangsdaten erlaubt).`);
    const exact = ["ja", "j", "yes", "x", "1"].includes(norm(get(r, "exakt")));
    const bar = Number(get(r, "stangenlaengemm")) || null;
    const lead = get(r, "lieferzeittage");
    const parsed = OfferSchema.safeParse({
      id: idFactory(),
      demandLineId: line.id,
      supplierId,
      offered: exact ? specFromLine(line) : { ...specFromLine(line), condition: null, tolerance: null, process: null, certificate: null },
      priceAmount: price ? price.toString() : null,
      priceUnit: unit,
      currency: (get(r, "waehrung") || "EUR").toUpperCase(),
      taxBasis,
      vatRatePercent: parseDec(get(r, "ust"))?.toString() ?? null,
      saleMode: SALE[norm(get(r, "abnahme"))] ?? "UNKNOWN",
      barLengthMm: bar,
      cutting: CUT[norm(get(r, "zuschnitt"))] ?? "UNKNOWN",
      cutCostPerCut: parseDec(get(r, "schnittkosten"))?.toString() ?? null,
      stockStatus: STOCK[norm(get(r, "bestand"))] ?? "UNKNOWN",
      leadTimeDays: lead && /^\d+$/.test(lead) ? Number(lead) : null,
      url: safe?.href ?? null,
      urlQuality: safe ? LINK[norm(get(r, "linktyp"))] ?? null : null,
      source: "MANUAL",
      verification: "VERIFIED_BY_USER",
      fetchedAt: nowIso,
      notes: get(r, "notiz").slice(0, 500),
      evidence: "CSV-Import",
    });
    if (!parsed.success) errors.push(`Zeile ${rowNo}: ${parsed.error.issues[0]?.message ?? "ungültig"}`);
    else offers.push(parsed.data);
  });
  return { offers, errors };
}

export const OFFER_CSV_TEMPLATE =
  "position;lieferant;preis;einheit;waehrung;steuer;ust;abnahme;stangenlaenge_mm;zuschnitt;schnittkosten;bestand;lieferzeit_tage;url;link_typ;exakt;notiz\n" +
  "1;ehg;;m;EUR;netto;;zuschnitt;;inkl;;bestaetigt;;;;ja;Preis aus Angebot eintragen\n";

export function toCsv(rows: Array<Array<string | number | null>>): string {
  return rows
    .map((r) => r.map((c) => {
      const s = c === null ? "" : String(c);
      return /[;"\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
    }).join(";"))
    .join("\n");
}
