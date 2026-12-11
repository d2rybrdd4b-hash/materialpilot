import { describe, expect, it } from "vitest";
import { calcSupplier } from "@/domain/pricing/supplier";
import { optimize } from "@/domain/optimizer/optimize";
import type { SupplierQuote, Offer } from "@/domain/offer/types";
import { line, offer, quote } from "./helpers";

const n = (v: { toDecimalPlaces: (d: number) => { toNumber: () => number } } | null | undefined) => (v ? v.toDecimalPlaces(2).toNumber() : null);

const L = [line("16MnCr5 Ø80 2 x 3 m", "A"), line("42CrMo4+QT Ø30 4 x 3 m", "B")];

function setup(offers: Offer[], quotes: SupplierQuote[]) {
  const sids = [...new Set([...offers.map((o) => o.supplierId), ...quotes.map((q) => q.supplierId)])];
  const qmap = new Map(quotes.map((q) => [q.supplierId, q]));
  const totals = sids.map((s) => calcSupplier(s, L, offers, qmap.get(s) ?? null));
  return { totals, qmap };
}
const freight = (amount: string | null, status: "CONFIRMED" | "UNKNOWN" | "SCENARIO" = "CONFIRMED") => [
  { label: "Versand", status, amount, source: "Test", tariffDate: null },
];

describe("Lieferantensumme", () => {
  it("gemeinsame Fracht wird nur einmal gezählt", () => {
    const offers = L.map((l) => offer(l, { supplierId: "x", priceAmount: "10" }));
    const { totals } = setup(offers, [quote("x", { freight: freight("100") })]);
    expect(n(totals[0]!.materialSum)).toBe(180); // 6 m + 12 m à 10 €
    expect(n(totals[0]!.total)).toBe(280);
  });
  it("unbekannte Fracht ≠ 0: kein Gesamtpreis", () => {
    const offers = L.map((l) => offer(l, { supplierId: "x" }));
    const { totals } = setup(offers, [quote("x")]);
    expect(totals[0]!.total).toBeNull();
    expect(totals[0]!.status).toBe("INCOMPLETE");
    expect(totals[0]!.freight.status).toBe("UNKNOWN");
  });
  it("Szenario-Fracht wird nie als bestätigter Preis ausgegeben", () => {
    const offers = L.map((l) => offer(l, { supplierId: "x" }));
    const { totals } = setup(offers, [quote("x", { freight: freight("80", "SCENARIO") })]);
    expect(totals[0]!.total).toBeNull();
    expect(n(totals[0]!.freight.scenario)).toBe(80);
  });
  it("Mindestbestellwert ohne bekannte Regel macht Summe unvollständig", () => {
    const offers = L.map((l) => offer(l, { supplierId: "x" }));
    const { totals } = setup(offers, [quote("x", { freight: freight("10"), minOrderValue: "500" })]);
    expect(totals[0]!.total).toBeNull();
    const { totals: t2 } = setup(offers, [quote("x", { freight: freight("10"), minOrderValue: "500", minOrderSurcharge: "25" })]);
    expect(n(t2[0]!.total)).toBe(215);
  });
  it("EHG ohne Preis: Karte vorhanden, keine Summe", () => {
    const { totals } = setup([], [quote("ehg")]);
    expect(totals[0]!.status).toBe("NO_OFFERS");
    expect(totals[0]!.total).toBeNull();
  });
});

describe("Optimierer", () => {
  const full = (sid: string, a: string, b: string, fr: string | null = "50") => ({
    offers: [offer(L[0]!, { supplierId: sid, priceAmount: a }), offer(L[1]!, { supplierId: sid, priceAmount: b })],
    quote: quote(sid, { freight: fr === null ? freight(null, "UNKNOWN") : freight(fr) }),
  });

  it("EHG manuell mit gleicher Vergleichsbasis → Einsparung berechnet", () => {
    const e = full("ehg", "20", "10");
    const d = full("dobro", "15", "8");
    const { totals, qmap } = setup([...e.offers, ...d.offers], [e.quote, d.quote]);
    const r = optimize(L, totals, qmap, { mode: "CONFIRMED", referenceId: "ehg" });
    expect(r.exact).toBe(true);
    expect(n(r.reference?.total)).toBe(290); // 6×20 + 12×10 + 50
    expect(n(r.best?.total)).toBe(236); // 6×15 + 12×8 + 50
    expect(n(r.savingsVsReference?.abs)).toBe(54);
    expect(n(r.savingsVsReference?.pct)).toBe(18.62);
  });
  it("Split nur wenn günstiger trotz doppelter Fracht", () => {
    const a = full("a", "10", "30", "20");
    const b = full("b", "30", "10", "20");
    const { totals, qmap } = setup([...a.offers, ...b.offers], [a.quote, b.quote]);
    const r = optimize(L, totals, qmap, { mode: "CONFIRMED" });
    expect(r.bestSplit?.suppliers.sort()).toEqual(["a", "b"]);
    expect(n(r.bestSplit?.total)).toBe(220); // 60 + 120 + 2 × 20
    expect(n(r.bestSingle?.total)).toBe(320); // b: 180 + 120 + 20
  });
  it("kein Bestpreis bei unvollständigen Angeboten (Fracht unbekannt)", () => {
    const a = full("a", "10", "10", null);
    const { totals, qmap } = setup(a.offers, [a.quote]);
    const confirmed = optimize(L, totals, qmap, { mode: "CONFIRMED" });
    expect(confirmed.best).toBeNull();
    const scen = optimize(L, totals, qmap, { mode: "SCENARIO" });
    expect(scen.best).not.toBeNull();
    expect(scen.best!.missing.join()).toContain("Fracht unbekannt");
    expect(scen.savingsVsReference).toBeNull();
  });
  it("Teillager und unbestätigte Merkmale werden aus gesicherter Rangfolge ausgeschlossen", () => {
    const a = full("a", "10", "10");
    a.offers[0] = offer(L[0]!, { supplierId: "a", stockStatus: "PARTIAL" });
    const { totals, qmap } = setup(a.offers, [a.quote]);
    expect(optimize(L, totals, qmap, { mode: "CONFIRMED" }).uncoverable).toEqual(["A"]);
    const b = full("b", "10", "10");
    b.offers[1] = offer(L[1]!, { supplierId: "b", offered: { ...b.offers[1]!.offered, condition: null } });
    const s2 = setup(b.offers, [b.quote]);
    const r = optimize(L, s2.totals, s2.qmap, { mode: "SCENARIO" });
    expect(r.uncoverable).toEqual(["B"]);
    expect(r.excludedNotes.join()).toContain("+QT");
  });
  it("Heuristik-Grenze wird transparent gekennzeichnet", () => {
    const a = full("a", "10", "30", "20");
    const b = full("b", "30", "10", "20");
    const { totals, qmap } = setup([...a.offers, ...b.offers], [a.quote, b.quote]);
    const r = optimize(L, totals, qmap, { mode: "CONFIRMED", exactMaxPositions: 1 });
    expect(r.exact).toBe(false);
    expect(r.method).toContain("Heuristik");
    expect(n(r.best?.total)).toBe(220);
  });
  it("exakte Enumeration findet Optimum bei 6 Positionen × 6 Anbietern", () => {
    const lines = Array.from({ length: 6 }, (_, i) => line(`C45 Ø${40 + i * 10} 2 x 3 m`, `P${i}`));
    const offers: Offer[] = [];
    const quotes: SupplierQuote[] = [];
    for (let s = 0; s < 6; s++) {
      quotes.push(quote(`s${s}`, { freight: freight(String(30 + s * 5)) }));
      lines.forEach((l, i) => offers.push(offer(l, { supplierId: `s${s}`, priceAmount: String(10 + ((s * 7 + i * 3) % 11)) })));
    }
    const qmap = new Map(quotes.map((q) => [q.supplierId, q]));
    const totals = quotes.map((q) => calcSupplier(q.supplierId, lines, offers, q));
    const r = optimize(lines, totals, qmap, { mode: "CONFIRMED" });
    // Brute force zum Vergleich
    let best = Infinity;
    const sids = quotes.map((q) => q.supplierId);
    const rec = (i: number, assign: string[]) => {
      if (i === lines.length) {
        const used = new Set(assign);
        if (used.size > 3) return;
        let t = 0;
        assign.forEach((s, j) => (t += 6 * Number(offers.find((o) => o.supplierId === s && o.demandLineId === lines[j]!.id)!.priceAmount)));
        used.forEach((s) => (t += 30 + Number(s.slice(1)) * 5));
        best = Math.min(best, t);
        return;
      }
      for (const s of sids) rec(i + 1, [...assign, s]);
    };
    rec(0, []);
    expect(r.exact).toBe(true);
    expect(n(r.best?.total)).toBe(best);
  });
});
