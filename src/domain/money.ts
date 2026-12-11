import Decimal from "decimal.js";

/**
 * Eigene Decimal-Instanz für alle Geld- und Gewichtsberechnungen.
 * Keine binäre Float-Akkumulation: Eingaben werden als String übergeben.
 */
export const D = Decimal.clone({ precision: 40, rounding: Decimal.ROUND_HALF_UP });
export type Dec = InstanceType<typeof D>;

export const PI = D.acos(-1);
export const ZERO = new D(0);

/** Parst eine Dezimalzahl (Komma oder Punkt). Gibt null zurück, wenn ungültig/leer. */
export function parseDec(input: string | number | null | undefined): Dec | null {
  if (input === null || input === undefined) return null;
  if (typeof input === "number") return Number.isFinite(input) ? new D(input) : null;
  const s = input.trim().replace(/\s/g, "").replace(",", ".");
  if (s === "" || !/^[-+]?\d*\.?\d+(e[-+]?\d+)?$/i.test(s)) return null;
  try {
    return new D(s);
  } catch {
    return null;
  }
}

export function sumKnown(values: Array<Dec | null>): { sum: Dec; complete: boolean } {
  let sum = ZERO;
  let complete = true;
  for (const v of values) {
    if (v === null) complete = false;
    else sum = sum.plus(v);
  }
  return { sum, complete };
}

const eurFmt = new Intl.NumberFormat("de-DE", { style: "currency", currency: "EUR", minimumFractionDigits: 2, maximumFractionDigits: 2 });

/** Formatiert EUR (de-DE). null → "unbekannt" (niemals 0,00 €). */
export function formatEur(v: Dec | null | undefined, unknownLabel = "unbekannt"): string {
  if (v === null || v === undefined) return unknownLabel;
  return eurFmt.format(v.toDecimalPlaces(2).toNumber());
}

export function formatNum(v: Dec | number | null | undefined, digits = 2, unknownLabel = "–"): string {
  if (v === null || v === undefined) return unknownLabel;
  const d = typeof v === "number" ? new D(v) : v;
  return new Intl.NumberFormat("de-DE", { minimumFractionDigits: digits, maximumFractionDigits: digits }).format(
    d.toDecimalPlaces(digits).toNumber(),
  );
}

/** mm-Werte ohne überflüssige Nachkommastellen, deutsch formatiert (60,3). */
export function formatMm(v: number): string {
  return new Intl.NumberFormat("de-DE", { maximumFractionDigits: 2 }).format(v);
}

export function round2(v: Dec): Dec {
  return v.toDecimalPlaces(2);
}
