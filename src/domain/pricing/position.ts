import { D, ZERO, type Dec, formatEur, formatNum, parseDec } from "../money";
import type { DemandLine, Issue } from "../material/types";
import { demandMeasures } from "../material/validate";
import type { Offer, PriceUnit } from "../offer/types";

export type PriceBasis = "KG" | "M" | "PIECE";

export interface NormalizedPrice {
  value: Dec; // EUR netto
  per: PriceBasis;
}

export interface PositionCalc {
  lineId: string;
  offerId: string;
  supplierId: string;
  feasible: boolean;
  kgPerM: Dec | null;
  weightBasis: "BILLING" | "THEORETICAL" | null;
  billableM: Dec | null;
  billableKg: Dec | null;
  billablePieces: number | null;
  overM: Dec | null;
  cuts: number | null;
  netPrice: NormalizedPrice | null;
  eurPerKg: Dec | null;
  eurPerM: Dec | null;
  materialCost: Dec | null;
  cuttingCost: Dec | null;
  extraCosts: Dec;
  total: Dec | null;
  /** Gesamtpreis der Position ist vollständig bestimmbar. */
  complete: boolean;
  /** Abnahme (abrechenbare Menge) ist eindeutig, nicht nur angenommen. */
  takeoffConfirmed: boolean;
  /** Händler bestätigt die Menge. */
  stockConfirmed: boolean;
  steps: string[];
  issues: Issue[];
}

const m3 = (v: Dec | null) => formatNum(v, 3);

/** Preis in EUR netto je kg / m / Stück. Unbekannte Steuer oder Währung blockiert. */
export function normalizePrice(
  amountStr: string | null,
  unit: PriceUnit | null,
  offer: Pick<Offer, "currency" | "fx" | "taxBasis" | "vatRatePercent">,
  steps: string[],
  blockers: string[],
): NormalizedPrice | null {
  const amount = parseDec(amountStr);
  if (amount === null || unit === null) {
    blockers.push("Preis fehlt");
    return null;
  }
  let v = amount;
  if (offer.currency !== "EUR") {
    const rate = parseDec(offer.fx?.eurPerUnit ?? null);
    if (!offer.fx || rate === null) {
      blockers.push(`Währung ${offer.currency} ohne bestätigten Umrechnungskurs – kein vergleichbarer EUR-Preis`);
      return null;
    }
    v = v.times(rate);
    steps.push(`${formatNum(amount, 2)} ${offer.currency} × ${rate.toString()} EUR/${offer.currency} (Kurs: ${offer.fx.source}, ${offer.fx.date}) = ${formatNum(v, 4)} EUR`);
  }
  if (offer.taxBasis === "GROSS") {
    const vat = parseDec(offer.vatRatePercent);
    if (vat === null) {
      blockers.push("Bruttopreis ohne bestätigten Steuersatz – Nettopreis nicht bestimmbar");
      return null;
    }
    const net = v.div(vat.div(100).plus(1));
    steps.push(`Brutto ${formatNum(v, 4)} € ÷ ${formatNum(vat.div(100).plus(1), 2)} (USt ${vat.toString()} %) = netto ${formatNum(net, 4)} €`);
    v = net;
  } else if (offer.taxBasis === "UNKNOWN") {
    blockers.push("Unklar, ob Preis netto oder brutto ist");
    return null;
  }
  switch (unit) {
    case "KG":
      return { value: v, per: "KG" };
    case "100KG":
      steps.push(`${formatNum(v, 2)} €/100 kg ÷ 100 = ${formatNum(v.div(100), 4)} €/kg`);
      return { value: v.div(100), per: "KG" };
    case "T":
      steps.push(`${formatNum(v, 2)} €/t ÷ 1000 = ${formatNum(v.div(1000), 4)} €/kg`);
      return { value: v.div(1000), per: "KG" };
    case "M":
      return { value: v, per: "M" };
    case "CM":
      steps.push(`${formatNum(v, 4)} €/cm × 100 = ${formatNum(v.times(100), 2)} €/m`);
      return { value: v.times(100), per: "M" };
    case "PIECE":
      return { value: v, per: "PIECE" };
  }
}

/** €/kg = €/m ÷ kg/m;  €/m = €/kg × kg/m */
export function convertPerKgPerM(p: NormalizedPrice, kgPerM: Dec | null, pieceM: Dec | null): { eurPerKg: Dec | null; eurPerM: Dec | null } {
  let eurPerM: Dec | null = null;
  let eurPerKg: Dec | null = null;
  if (p.per === "KG") {
    eurPerKg = p.value;
    eurPerM = kgPerM ? p.value.times(kgPerM) : null;
  } else if (p.per === "M") {
    eurPerM = p.value;
    eurPerKg = kgPerM && !kgPerM.isZero() ? p.value.div(kgPerM) : null;
  } else if (pieceM && !pieceM.isZero()) {
    eurPerM = p.value.div(pieceM);
    eurPerKg = kgPerM && !kgPerM.isZero() ? eurPerM.div(kgPerM) : null;
  }
  return { eurPerKg, eurPerM };
}

export function calcPosition(line: DemandLine, offer: Offer): PositionCalc {
  const steps: string[] = [];
  const issues: Issue[] = [];
  const blockers: string[] = [];
  const warn = (message: string, field = "calc") => issues.push({ field, message, severity: "warning" });
  const error = (message: string, field = "calc") => issues.push({ field, message, severity: "error" });

  const res: PositionCalc = {
    lineId: line.id, offerId: offer.id, supplierId: offer.supplierId, feasible: true,
    kgPerM: null, weightBasis: null, billableM: null, billableKg: null, billablePieces: null, overM: null, cuts: null,
    netPrice: null, eurPerKg: null, eurPerM: null, materialCost: null, cuttingCost: null, extraCosts: ZERO, total: null,
    complete: false, takeoffConfirmed: true, stockConfirmed: offer.stockStatus === "QTY_CONFIRMED", steps, issues,
  };

  const m = demandMeasures(line);
  if (offer.stockStatus === "UNAVAILABLE") {
    res.feasible = false;
    error("Händler meldet: nicht verfügbar");
  }

  // ---------- Platten ----------
  if (line.shape === "PLATE") {
    const kgEach = parseDec(offer.billingKgPerPiece) ?? m.plateKgEach;
    res.weightBasis = offer.billingKgPerPiece ? "BILLING" : kgEach ? "THEORETICAL" : null;
    if (m.plates === null) blockers.push("Plattenanzahl nicht bestimmbar");
    else {
      res.billablePieces = m.plates;
      if (kgEach) {
        res.billableKg = kgEach.times(m.plates);
        steps.push(`${m.plates} Platte(n) × ${m3(kgEach)} kg (${res.weightBasis === "BILLING" ? "Händlergewicht" : "theoretisch"}) = ${m3(res.billableKg)} kg`);
      }
    }
    res.cuttingCost = ZERO;
  } else {
    // ---------- Stangen ----------
    const theo = m.kgPerM;
    const billing = parseDec(offer.billingKgPerM);
    res.kgPerM = billing ?? theo;
    res.weightBasis = billing ? "BILLING" : theo ? "THEORETICAL" : null;
    if (res.kgPerM) {
      steps.push(
        billing
          ? `Abrechnungsgewicht laut Händler: ${m3(billing)} kg/m${theo ? ` (theoretisch ${m3(theo)} kg/m)` : ""}`
          : `Theoretisches Gewicht: ${m3(theo)} kg/m (${m.densityNote})`,
      );
    }
    if (m.totalM === null) {
      blockers.push("Bedarf in Metern nicht bestimmbar");
    } else {
      const totalM = m.totalM;
      const pieceLenM = m.pieceLenM;
      const pieces = m.pieces;
      const strict = line.lengthRequired === "YES";
      const barM = offer.barLengthMm ? new D(offer.barLengthMm).div(1000) : null;
      const kerfMm = offer.kerfMm;

      if (offer.saleMode === "WHOLE_BAR" || offer.saleMode === "PIECE") {
        if (!barM) {
          blockers.push("Stangenlänge fehlt – Abnahmemenge nicht bestimmbar");
          res.takeoffConfirmed = false;
        } else {
          let bars: number | null = null;
          if (pieceLenM && pieces) {
            if (pieceLenM.gt(barM)) {
              if (strict) {
                res.feasible = false;
                error(`Einzellänge ${formatNum(pieceLenM, 2)} m ist länger als die Stangenlänge ${formatNum(barM, 2)} m – Anforderung „Länge zwingend“ nicht erfüllbar.`, "length");
              } else {
                warn(`Einzellänge ${formatNum(pieceLenM, 2)} m länger als Stange ${formatNum(barM, 2)} m – nur gestückelt lieferbar.`, "length");
                res.takeoffConfirmed = false;
              }
              bars = totalM.div(barM).ceil().toNumber();
            } else {
              const k = new D(kerfMm ?? 0);
              const perBar = new D(offer.barLengthMm!).plus(k).div(pieceLenM.times(1000).plus(k)).floor().toNumber();
              bars = Math.ceil(pieces / perBar);
              steps.push(`${pieces} × ${formatNum(pieceLenM, 2)} m aus Stangen à ${formatNum(barM, 2)} m: ${perBar} Stück je Stange${kerfMm !== null ? ` (Schnittbreite ${kerfMm} mm)` : ""} → ${bars} Stange(n)`);
              if (kerfMm === null && perBar > 1 && pieceLenM.times(perBar).eq(barM)) {
                warn("Schnittbreite unbekannt: Stückzahl je Stange gilt nur ohne Schnittverlust – bitte beim Händler bestätigen.", "length");
                res.takeoffConfirmed = false;
              }
            }
          } else {
            bars = totalM.div(barM).ceil().toNumber();
            steps.push(`Einzellänge unbekannt: ${formatNum(totalM, 2)} m ÷ ${formatNum(barM, 2)} m je Stange → ${bars} ganze Stange(n) (Annahme)`);
            warn("Einzellänge unbekannt – Abnahme in ganzen Stangen nur angenommen.", "length");
            res.takeoffConfirmed = false;
          }
          res.billablePieces = bars;
          res.billableM = barM.times(bars);
          res.overM = res.billableM.minus(totalM);
          if (res.overM.gt(0)) steps.push(`Abrechenbar ${formatNum(res.billableM, 2)} m, Übermenge ${formatNum(res.overM, 2)} m (wird separat ausgewiesen)`);
          if (offer.cutting === "PER_CUT") {
            const perCut = parseDec(offer.cutCostPerCut);
            const cuts = pieces && pieceLenM && pieceLenM.lt(barM) ? pieces : 0;
            res.cuts = cuts;
            res.cuttingCost = perCut ? perCut.times(cuts) : null;
            if (!perCut) blockers.push("Schnittkosten je Schnitt fehlen");
          } else {
            res.cuttingCost = ZERO; // ganze Stangen ohne Zuschnittservice
          }
        }
      } else if (offer.saleMode === "CUT_TO_LENGTH") {
        if (pieceLenM && barM && pieceLenM.gt(barM) && strict) {
          res.feasible = false;
          error(`Einzellänge ${formatNum(pieceLenM, 2)} m übersteigt die maximale Lagerlänge ${formatNum(barM, 2)} m.`, "length");
        }
        if (pieceLenM && pieces) {
          res.billableM = pieceLenM.times(pieces);
          res.cuts = pieces;
          steps.push(`Zuschnitt: ${pieces} × ${formatNum(pieceLenM, 2)} m = ${formatNum(res.billableM, 2)} m`);
          if (res.billableM.gt(totalM)) res.overM = res.billableM.minus(totalM);
        } else {
          res.billableM = totalM;
          steps.push(`Zuschnitt: Gesamtlänge ${formatNum(totalM, 2)} m (Einzellänge unbekannt)`);
          warn("Einzellänge unbekannt – Zuschnitt und Schnittanzahl unbestätigt.", "length");
          res.takeoffConfirmed = false;
        }
        switch (offer.cutting) {
          case "INCLUDED":
          case "NONE":
            res.cuttingCost = ZERO;
            if (offer.cutting === "INCLUDED") steps.push("Zuschnitt im Preis enthalten (laut Angebot)");
            break;
          case "PER_CUT": {
            const perCut = parseDec(offer.cutCostPerCut);
            if (!perCut) blockers.push("Schnittkosten je Schnitt fehlen");
            else if (res.cuts === null) blockers.push("Schnittanzahl unbekannt (Einzellänge fehlt) – Zuschnittkosten offen");
            else {
              res.cuttingCost = perCut.times(res.cuts);
              steps.push(`Zuschnitt: ${res.cuts} Schnitt(e) × ${formatEur(perCut)} = ${formatEur(res.cuttingCost)}`);
            }
            break;
          }
          case "UNKNOWN":
            blockers.push("Zuschnittkosten nicht angegeben");
            break;
        }
      } else {
        res.billableM = totalM;
        res.takeoffConfirmed = false;
        blockers.push("Abnahmeart unbekannt (Zuschnitt oder ganze Stangen?) – Menge nicht bestimmbar");
      }

      // Mindestmenge
      if (offer.minQty && res.billableM) {
        const min = parseDec(offer.minQty.value);
        if (min) {
          if (offer.minQty.unit === "m" && res.billableM.lt(min)) {
            steps.push(`Mindestmenge ${formatNum(min, 2)} m angewendet (statt ${formatNum(res.billableM, 2)} m)`);
            res.overM = (res.overM ?? ZERO).plus(min.minus(res.billableM));
            res.billableM = min;
          } else if (offer.minQty.unit === "kg" && res.kgPerM) {
            const kg = res.billableM.times(res.kgPerM);
            if (kg.lt(min)) {
              const newM = min.div(res.kgPerM);
              steps.push(`Mindestmenge ${formatNum(min, 2)} kg angewendet`);
              res.overM = (res.overM ?? ZERO).plus(newM.minus(res.billableM));
              res.billableM = newM;
            }
          } else if (offer.minQty.unit === "piece" && res.billablePieces !== null && res.billablePieces < min.toNumber()) {
            steps.push(`Mindestabnahme ${min.toNumber()} Stück angewendet`);
            res.billablePieces = min.toNumber();
            if (barM) {
              res.overM = (res.overM ?? ZERO).plus(barM.times(res.billablePieces).minus(res.billableM));
              res.billableM = barM.times(res.billablePieces);
            }
          }
        }
      }
      if (res.billableM && res.kgPerM) {
        res.billableKg = res.billableM.times(res.kgPerM);
        steps.push(`Abrechenbares Gewicht: ${formatNum(res.billableM, 2)} m × ${m3(res.kgPerM)} kg/m = ${m3(res.billableKg)} kg`);
      }
    }
  }

  // ---------- Preis ----------
  let amount = offer.priceAmount;
  if (offer.tiers.length > 0) {
    if (!offer.tierSource) {
      warn("Preisstaffel ohne Quellenangabe – nicht verwendet.", "price");
    } else {
      const qtyFor = (u: "kg" | "m" | "piece") => (u === "kg" ? res.billableKg : u === "m" ? res.billableM : res.billablePieces !== null ? new D(res.billablePieces) : null);
      const applicable = offer.tiers
        .filter((t) => {
          const q = qtyFor(t.unit);
          return q !== null && q.gte(t.minQty);
        })
        .sort((a, b) => new D(b.minQty).cmp(a.minQty));
      const tier = applicable[0];
      if (tier) {
        amount = tier.amount;
        steps.push(`Staffelpreis ab ${formatNum(new D(tier.minQty), 0)} ${tier.unit === "piece" ? "Stk" : tier.unit}: ${tier.amount} ${offer.currency} (Quelle: ${offer.tierSource})`);
      }
    }
  }
  const price = normalizePrice(amount, offer.priceUnit, offer, steps, blockers);
  res.netPrice = price;
  if (price) {
    if (line.shape === "PLATE" && price.per === "M") {
      blockers.push("Meter-/Zentimeterpreis passt nicht zu einer Platte");
    } else {
      const pieceM = offer.barLengthMm ? new D(offer.barLengthMm).div(1000) : null;
      const conv = convertPerKgPerM(price, res.kgPerM, pieceM);
      res.eurPerKg = line.shape === "PLATE" && price.per === "PIECE" && res.billableKg && res.billablePieces
        ? price.value.times(res.billablePieces).div(res.billableKg)
        : line.shape === "PLATE" && price.per === "KG" ? price.value : conv.eurPerKg;
      res.eurPerM = line.shape === "PLATE" ? null : conv.eurPerM;
      if (price.per === "KG") {
        if (res.billableKg) {
          res.materialCost = res.billableKg.times(price.value);
          steps.push(`Material: ${m3(res.billableKg)} kg × ${formatNum(price.value, 4)} €/kg = ${formatEur(res.materialCost)}`);
        } else blockers.push("Gewicht unbekannt – kg-Preis nicht anwendbar");
      } else if (price.per === "M") {
        if (res.billableM) {
          res.materialCost = res.billableM.times(price.value);
          steps.push(`Material: ${formatNum(res.billableM, 2)} m × ${formatNum(price.value, 4)} €/m = ${formatEur(res.materialCost)}`);
        }
      } else {
        const count = line.shape === "PLATE" || offer.saleMode !== "CUT_TO_LENGTH" ? res.billablePieces : res.cuts;
        if (count !== null) {
          res.materialCost = price.value.times(count);
          steps.push(`Material: ${count} Stück × ${formatEur(price.value)} = ${formatEur(res.materialCost)}`);
        } else blockers.push("Stückzahl unbekannt – Stückpreis nicht anwendbar");
      }
    }
  }

  // ---------- Positionsbezogene Kosten ----------
  for (const c of offer.positionCosts) {
    const a = parseDec(c.amount);
    if (a) {
      res.extraCosts = res.extraCosts.plus(a);
      steps.push(`${c.label}: ${formatEur(a)}`);
    }
  }

  for (const b of blockers) issues.push({ field: "calc", message: b, severity: "error" });
  if (res.materialCost !== null && res.cuttingCost !== null && blockers.length === 0) {
    res.total = res.materialCost.plus(res.cuttingCost).plus(res.extraCosts);
    steps.push(`Positionspreis: ${formatEur(res.total)}`);
  }
  res.complete = res.total !== null && res.feasible;
  return res;
}
