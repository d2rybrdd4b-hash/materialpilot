import { describe, expect, it } from "vitest";
import { calcPosition } from "@/domain/pricing/position";
import { formatEur } from "@/domain/money";
import { safeExternalUrl } from "@/domain/links";
import { line, offer } from "./helpers";

const n = (v: { toDecimalPlaces: (d: number) => { toNumber: () => number } } | null) => (v ? v.toDecimalPlaces(2).toNumber() : null);

describe("Preisnormalisierung", () => {
  const l = line("16MnCr5 Ø80 6 m");

  it("€/cm × 100 → €/m", () => {
    const c = calcPosition(l, offer(l, { priceAmount: "0.85", priceUnit: "CM" }));
    expect(n(c.eurPerM)).toBe(85);
    expect(n(c.total)).toBe(510);
  });
  it("Brutto → netto nur mit bestätigtem Steuersatz", () => {
    const c = calcPosition(l, offer(l, { priceAmount: "119", priceUnit: "M", taxBasis: "GROSS", vatRatePercent: "19" }));
    expect(n(c.eurPerM)).toBe(100);
    expect(n(c.total)).toBe(600);
  });
  it("unbekannte USt sperrt den Nettopreis", () => {
    const c = calcPosition(l, offer(l, { taxBasis: "GROSS", vatRatePercent: null }));
    expect(c.total).toBeNull();
    expect(c.complete).toBe(false);
    expect(c.issues.some((i) => i.message.includes("Steuersatz"))).toBe(true);
    expect(calcPosition(l, offer(l, { taxBasis: "UNKNOWN" })).total).toBeNull();
  });
  it("Preis je 100 kg und je t", () => {
    const c = calcPosition(l, offer(l, { priceAmount: "180", priceUnit: "100KG" }));
    expect(n(c.eurPerKg)).toBe(1.8);
    expect(n(c.total)).toBe(n(c.billableKg!.times(1.8)));
    const t = calcPosition(l, offer(l, { priceAmount: "1800", priceUnit: "T" }));
    expect(n(t.total)).toBe(n(c.total));
  });
  it("€/kg ↔ €/m Umrechnung über kg/m", () => {
    const c = calcPosition(l, offer(l, { priceAmount: "2", priceUnit: "KG" }));
    expect(n(c.eurPerM)).toBe(78.92); // 2 × 39,458
  });
  it("Fremdwährung nur mit Kursquelle", () => {
    const blocked = calcPosition(l, offer(l, { currency: "CZK", priceAmount: "2000" }));
    expect(blocked.total).toBeNull();
    const ok = calcPosition(l, offer(l, { currency: "CZK", priceAmount: "2000", fx: { eurPerUnit: "0.04", source: "Nutzereingabe", date: "2026-12-11" } }));
    expect(n(ok.eurPerM)).toBe(80);
  });
  it("fehlender Preis ist unbekannt, nicht 0", () => {
    const c = calcPosition(l, offer(l, { priceAmount: null }));
    expect(c.total).toBeNull();
    expect(formatEur(c.total)).toBe("unbekannt");
  });
});

describe("Staffeln, Abrechnungsgewicht, Abnahme", () => {
  const l = line("16MnCr5 Ø80 6 m");
  const tiers = [
    { minQty: "0", unit: "kg" as const, amount: "2.00" },
    { minQty: "200", unit: "kg" as const, amount: "1.80" },
  ];
  it("Staffelgrenze mit Quelle angewendet", () => {
    const c = calcPosition(l, offer(l, { priceUnit: "KG", priceAmount: "2.00", tiers, tierSource: "Preisliste 12/2026" }));
    expect(n(c.eurPerKg)).toBe(1.8); // 236,75 kg ≥ 200 kg
  });
  it("Staffel ohne Quelle wird nicht verwendet", () => {
    const c = calcPosition(l, offer(l, { priceUnit: "KG", priceAmount: "2.00", tiers, tierSource: null }));
    expect(n(c.eurPerKg)).toBe(2);
    expect(c.issues.some((i) => i.message.includes("ohne Quellenangabe"))).toBe(true);
  });
  it("Abrechnungsgewicht hat Vorrang vor theoretischem Gewicht", () => {
    const c = calcPosition(l, offer(l, { priceUnit: "KG", priceAmount: "2", billingKgPerM: "40.5" }));
    expect(c.weightBasis).toBe("BILLING");
    expect(n(c.billableKg)).toBe(243);
    expect(n(c.total)).toBe(486);
  });
  it("3 m Bedarf bei 6-m-Stangen: volle Abnahme, Übermenge separat", () => {
    const l3 = line("16MnCr5 Ø120 3 m");
    const c = calcPosition(l3, offer(l3, { saleMode: "WHOLE_BAR", barLengthMm: 6000, priceUnit: "M", priceAmount: "100" }));
    expect(n(c.billableM)).toBe(6);
    expect(n(c.overM)).toBe(3);
    expect(n(c.total)).toBe(600);
    expect(c.takeoffConfirmed).toBe(false); // Einzellänge unbekannt
  });
  it("6 m Einzellänge ist nicht gleich 2 × 3 m", () => {
    const l6 = line("16MnCr5 Ø80 1 Stange 6 m");
    expect(l6.lengthRequired).toBe("YES");
    const c = calcPosition(l6, offer(l6, { saleMode: "WHOLE_BAR", barLengthMm: 3000 }));
    expect(c.feasible).toBe(false);
    expect(c.complete).toBe(false);
  });
  it("2 × 3 m aus 6-m-Stange ohne bekannte Schnittbreite nur unbestätigt", () => {
    const l2 = line("16MnCr5 Ø80 2 x 3 m");
    const c = calcPosition(l2, offer(l2, { saleMode: "WHOLE_BAR", barLengthMm: 6000 }));
    expect(c.billablePieces).toBe(1);
    expect(c.takeoffConfirmed).toBe(false);
    const k = calcPosition(l2, offer(l2, { saleMode: "WHOLE_BAR", barLengthMm: 6000, kerfMm: 3 }));
    expect(k.billablePieces).toBe(2); // mit 3 mm Schnittbreite passen keine zwei 3-m-Stücke
  });
  it("Zuschnittkosten je Schnitt, unbekannte Zuschnittkosten blockieren", () => {
    const l4 = line("42CrMo4+QT Ø30 4 x 3 m");
    const c = calcPosition(l4, offer(l4, { cutting: "PER_CUT", cutCostPerCut: "4.50" }));
    expect(n(c.cuttingCost)).toBe(18);
    expect(n(c.total)).toBe(138); // 12 m × 10 + 18
    expect(calcPosition(l4, offer(l4, { cutting: "UNKNOWN" })).total).toBeNull();
  });
  it("Mindestmenge in m", () => {
    const c = calcPosition(l, offer(l, { minQty: { value: "10", unit: "m" } }));
    expect(n(c.billableM)).toBe(10);
    expect(n(c.overM)).toBe(4);
  });
  it("Teillager: Menge nicht bestätigt", () => {
    expect(calcPosition(l, offer(l, { stockStatus: "PARTIAL" })).stockConfirmed).toBe(false);
  });
  it("Guss: Händlergewicht statt theoretischem Gewicht", () => {
    const g = line("GG25 Ø160 2,4 m");
    const theo = calcPosition(g, offer(g, { priceUnit: "KG", priceAmount: "3" }));
    const bill = calcPosition(g, offer(g, { priceUnit: "KG", priceAmount: "3", billingKgPerM: "158" }));
    expect(n(theo.billableKg)).toBe(347.44);
    expect(n(bill.billableKg)).toBe(379.2);
  });
});

describe("Linkqualität", () => {
  it("nur https, keine Zugangsdaten, keine IPs", () => {
    expect(safeExternalUrl("https://www.jabimetal.at/eshop/art/11110000805")?.host).toBe("jabimetal.at");
    expect(safeExternalUrl("http://example.com")).toBeNull();
    expect(safeExternalUrl("https://user:pw@example.com")).toBeNull();
    expect(safeExternalUrl("https://127.0.0.1/x")).toBeNull();
    expect(safeExternalUrl("javascript:alert(1)")).toBeNull();
  });
});
