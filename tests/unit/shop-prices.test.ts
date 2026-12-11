import { describe, expect, it } from "vitest";
import { classifyOffer, parsePriceFile, ageLabel, comparableKey } from "@/domain/shop-prices";

const offer = (name: string, url = "https://example.org/x") => ({ id: "a", shopId: "s", url, name, price: "1", currency: "EUR", vat: "net" as const, unit: "kg" as const, method: "json-ld", fetchedAt: "2026-12-11T00:00:00Z" });

describe("Shop-Preise: Einordnung der Artikelnamen", () => {
  it.each([
    ["Rundstahl S235JR Ø40 mm", "STEEL", "ROUND", 40],
    ["Round bar rolled diameter 95 mm 1.7225 - 42CrMo4", "STEEL", "ROUND", 95],
    ["Flach 20 X 4 MM h11 1.4301", "STAINLESS", "FLAT", 20],
    ["Stahl Quadratrohr 50x50x2mm 2000mm", "STEEL", "TUBE", null],
    ["Aluminium Rundstangen (AlMgSi1 - 6082)", "ALUMINIUM", "ROUND", null],
    ["Messing Vierkantstangen (CuZn39Pb3 - MS58)", "COPPER", "SQUARE", null],
    ["HEA Stahlträger 300 6000mm", "STEEL", "PROFILE", null],
  ])("%s → %s/%s", (name, group, shape, main) => {
    const c = classifyOffer(offer(name));
    expect([c.group, c.shape, c.mainMm]).toEqual([group, shape, main]);
  });

  it("liest die Preisdatei tolerant und verwirft ungültige Einträge", () => {
    const f = parsePriceFile({ version: 1, generatedAt: null, note: "", userAgent: "", shops: [{ id: "x" }], offers: [offer("ok"), { ...offer("kaputt"), price: "0,00" }] });
    expect(f?.offers).toHaveLength(1);
    expect(f?.shops).toHaveLength(0);
    expect(parsePriceFile(null)).toBeNull();
  });

  it("Hilfen: Alter und Vergleichbarkeit", () => {
    const now = Date.parse("2026-12-11T12:00:00Z");
    expect(ageLabel("2026-12-11T11:30:00Z", now)).toBe("vor 30 Min.");
    expect(ageLabel("2026-12-11T09:00:00Z", now)).toBe("vor 3 Std.");
    expect(ageLabel("2026-12-08T12:00:00Z", now)).toBe("vor 3 Tagen");
    expect(comparableKey({ currency: "EUR", vat: "net", unit: "kg" })).not.toBe(comparableKey({ currency: "EUR", vat: "gross", unit: "kg" }));
  });
});
