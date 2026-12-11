import { ZERO, type Dec, formatEur, parseDec } from "../money";
import type { DemandLine } from "../material/types";
import { matchOffer, type MatchResult } from "../matching/match";
import type { Offer, SupplierQuote } from "../offer/types";
import { calcPosition, type PositionCalc } from "./position";

export interface PositionEntry {
  line: DemandLine;
  offer: Offer | null;
  calc: PositionCalc | null;
  match: MatchResult | null;
}

export interface FreightResult {
  confirmed: Dec | null; // nur bestätigte Fracht (null = unbekannt)
  scenario: Dec | null; // Schätzung, falls hinterlegt (nie als Händlerpreis)
  status: "CONFIRMED" | "UNKNOWN" | "SCENARIO" | "NONE";
  notes: string[];
}

export type SupplierStatus = "COMPLETE" | "PARTIAL" | "INCOMPLETE" | "NO_OFFERS";

export interface SupplierTotal {
  supplierId: string;
  positions: PositionEntry[];
  offeredCount: number; // Positionen mit Angebot, die technisch nicht abweichen
  totalCount: number;
  materialSum: Dec; // Summe bekannter Positionspreise
  materialComplete: boolean; // alle angebotenen Positionen bepreist
  freight: FreightResult;
  packaging: Dec | null;
  surcharges: Dec;
  minOrderSurcharge: Dec | null;
  minOrderIssue: string | null;
  /** Summe der bekannten Kosten (Material + bestätigte Fracht + Zuschläge). */
  knownSum: Dec;
  /** Vollständiger, bestätigter Gesamtpreis – nur wenn alles bekannt und alle Positionen abgedeckt. */
  total: Dec | null;
  status: SupplierStatus;
  missing: string[]; // fehlende Angaben in Klartext
}

/** Gemeinsame Fracht je Versandgruppe wird genau einmal gezählt. */
export function calcFreight(quote: SupplierQuote | null, materialSum: Dec): FreightResult {
  const notes: string[] = [];
  if (!quote || quote.freight.length === 0) return { confirmed: null, scenario: null, status: "UNKNOWN", notes: ["Frachtkosten unbekannt"] };
  let confirmed: Dec | null = ZERO;
  let scenario: Dec | null = ZERO;
  let anyScenario = false;
  for (const g of quote.freight) {
    const amt = parseDec(g.amount);
    switch (g.status) {
      case "CONFIRMED":
        if (amt === null) {
          confirmed = null;
          notes.push(`${g.label}: Betrag fehlt`);
        } else {
          confirmed = confirmed?.plus(amt) ?? null;
          scenario = scenario?.plus(amt) ?? null;
        }
        break;
      case "FREE_CONFIRMED":
        notes.push(`${g.label}: frei Haus laut ${g.source || "Angebot"}`);
        break;
      case "SCENARIO":
        confirmed = null;
        anyScenario = true;
        if (amt === null) scenario = null;
        else scenario = scenario?.plus(amt) ?? null;
        notes.push(`${g.label}: nur Schätzung (${amt ? formatEur(amt) : "ohne Betrag"}) – kein Händlerpreis`);
        break;
      case "UNKNOWN":
        confirmed = null;
        scenario = null;
        notes.push(`${g.label}: Fracht unbekannt`);
        break;
    }
  }
  void materialSum;
  const status = confirmed !== null ? "CONFIRMED" : anyScenario && scenario !== null ? "SCENARIO" : "UNKNOWN";
  return { confirmed, scenario: status === "UNKNOWN" ? null : scenario, status, notes };
}

export function calcSupplier(
  supplierId: string,
  lines: DemandLine[],
  offers: Offer[],
  quote: SupplierQuote | null,
): SupplierTotal {
  const positions: PositionEntry[] = lines.map((line) => {
    const offer = offers.find((o) => o.demandLineId === line.id && o.supplierId === supplierId) ?? null;
    if (!offer) return { line, offer: null, calc: null, match: null };
    return { line, offer, calc: calcPosition(line, offer), match: matchOffer(line, offer.offered) };
  });
  const missing: string[] = [];
  const offered = positions.filter((p) => p.offer && p.match?.status !== "MISMATCH" && p.calc?.feasible !== false);
  let materialSum = ZERO;
  let materialComplete = true;
  for (const p of offered) {
    if (p.calc?.total) materialSum = materialSum.plus(p.calc.total);
    else {
      materialComplete = false;
      const reason = p.calc?.issues.find((i) => i.severity === "error")?.message;
      missing.push(`${p.line.originalText || p.line.id}: ${reason ?? "Preis unvollständig"}`);
    }
  }
  const freight = offered.length > 0 ? calcFreight(quote, materialSum) : { confirmed: null, scenario: null, status: "NONE" as const, notes: [] };
  if (offered.length > 0 && freight.status !== "CONFIRMED") missing.push("Fracht nicht bestätigt");

  const packaging = quote ? parseDec(quote.packaging) : null;
  let surcharges = ZERO;
  for (const s of quote?.surcharges ?? []) surcharges = surcharges.plus(parseDec(s.amount) ?? ZERO);

  let minOrderSurcharge: Dec | null = ZERO;
  let minOrderIssue: string | null = null;
  const mov = quote ? parseDec(quote.minOrderValue) : null;
  if (mov && offered.length > 0 && materialSum.lt(mov)) {
    const sur = parseDec(quote?.minOrderSurcharge ?? null);
    if (sur) minOrderSurcharge = sur;
    else {
      minOrderSurcharge = null;
      minOrderIssue = `Mindestbestellwert ${formatEur(mov)} nicht erreicht – Regel (Zuschlag/Auffüllung) unbekannt`;
      missing.push(minOrderIssue);
    }
  }

  const knownSum = materialSum
    .plus(freight.confirmed ?? ZERO)
    .plus(packaging ?? ZERO)
    .plus(surcharges)
    .plus(minOrderSurcharge ?? ZERO);
  const allCovered = offered.length === lines.length;
  const costsKnown = materialComplete && freight.status === "CONFIRMED" && minOrderSurcharge !== null;
  const total = allCovered && costsKnown ? knownSum : null;
  for (const p of positions) {
    if (!p.offer) missing.push(`Kein Angebot: ${p.line.originalText || p.line.id}`);
    else if (p.match?.status === "MISMATCH" || p.calc?.feasible === false) missing.push(`Technisch nicht passend: ${p.line.originalText || p.line.id}`);
  }
  const status: SupplierStatus =
    offered.length === 0 ? "NO_OFFERS" : total !== null ? "COMPLETE" : costsKnown ? "PARTIAL" : "INCOMPLETE";
  return {
    supplierId, positions, offeredCount: offered.length, totalCount: lines.length, materialSum, materialComplete,
    freight, packaging, surcharges, minOrderSurcharge, minOrderIssue, knownSum, total, status, missing,
  };
}
