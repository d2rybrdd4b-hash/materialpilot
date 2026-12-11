import { D, type Dec } from "./money";
import type { SupplierQuote } from "./offer/types";
import type { SupplierTotal } from "./pricing/supplier";

const ZERO = D(0);

export type OptionStatus = "COMPLETE" | "PARTIAL" | "UNAVAILABLE" | "UNCONFIRMED" | "NO_OFFERS";

export interface DeliveryOption {
  kind: "DELIVERY" | "PICKUP";
  status: OptionStatus;
  /** Vollständiger Preis dieser Option – nur wenn alle Positionen abgedeckt und alle Kosten bekannt sind. */
  amount: Dec | null;
  /** Untergrenze aus bekannten Kosten (für unvollständige Optionen, nie als Preis darstellen). */
  knownMin: Dec | null;
  note: string;
}

/**
 * Lieferung (inkl. Fracht) und Selbstabholung (ohne Fracht) getrennt bewerten.
 * Selbstabholung gilt nur, wenn sie ausdrücklich bestätigt ist; Fahrtkosten des Abholers sind nicht enthalten.
 */
export function deliveryOptions(t: SupplierTotal, quote: SupplierQuote | null): DeliveryOption[] {
  if (t.offeredCount === 0) {
    return [
      { kind: "DELIVERY", status: "NO_OFFERS", amount: null, knownMin: null, note: "kein passendes Angebot" },
      { kind: "PICKUP", status: "NO_OFFERS", amount: null, knownMin: null, note: "kein passendes Angebot" },
    ];
  }
  const allCovered = t.offeredCount === t.totalCount;
  const base = t.materialSum.plus(t.packaging ?? ZERO).plus(t.surcharges).plus(t.minOrderSurcharge ?? ZERO);
  const baseKnown = t.materialComplete && t.minOrderSurcharge !== null;

  let delivery: DeliveryOption;
  if (quote?.deliversToDestination === "NO") {
    delivery = { kind: "DELIVERY", status: "UNAVAILABLE", amount: null, knownMin: null, note: "liefert nicht an den Lieferort" };
  } else if (t.total) {
    delivery = { kind: "DELIVERY", status: "COMPLETE", amount: t.total, knownMin: null, note: "inkl. bestätigter Fracht" };
  } else {
    const why = !allCovered
      ? `nur ${t.offeredCount}/${t.totalCount} Positionen`
      : t.freight.status === "SCENARIO" ? "Fracht nur geschätzt (nicht enthalten)"
      : t.freight.status !== "CONFIRMED" ? "Fracht unbekannt"
      : "Kosten unvollständig";
    delivery = { kind: "DELIVERY", status: "PARTIAL", amount: null, knownMin: t.knownSum.isZero() ? null : t.knownSum, note: why };
  }
  if (delivery.status !== "UNAVAILABLE" && quote?.deliversToDestination !== "CONFIRMED" && delivery.status === "COMPLETE") {
    delivery = { ...delivery, status: "PARTIAL", amount: null, knownMin: t.total, note: "Lieferung an Lieferort unbestätigt" };
  }

  const pickupState = quote?.pickup ?? "UNCONFIRMED";
  let pickup: DeliveryOption;
  if (pickupState === "NO") pickup = { kind: "PICKUP", status: "UNAVAILABLE", amount: null, knownMin: null, note: "keine Selbstabholung" };
  else if (pickupState === "UNCONFIRMED") pickup = { kind: "PICKUP", status: "UNCONFIRMED", amount: null, knownMin: null, note: "Selbstabholung nicht bestätigt" };
  else if (allCovered && baseKnown) pickup = { kind: "PICKUP", status: "COMPLETE", amount: base, knownMin: null, note: "ohne Fracht, ohne eigene Fahrtkosten" };
  else pickup = { kind: "PICKUP", status: "PARTIAL", amount: null, knownMin: base.isZero() ? null : base, note: allCovered ? "Kosten unvollständig" : `nur ${t.offeredCount}/${t.totalCount} Positionen` };

  return [delivery, pickup];
}
