import { describe, expect, it } from "vitest";
import { bearingDeg, compassLabel, distanceKm, parseCoordinates, radarPoint, radarScaleKm } from "@/domain/geo";
import { deliveryOptions } from "@/domain/delivery-options";
import { calcSupplier } from "@/domain/pricing/supplier";
import { DEMO_SUPPLIERS } from "@/server/suppliers-registry";
import { REAL_SUPPLIERS } from "@/server/suppliers-registry";
import { effectiveLocation } from "@/domain/supplier";
import { line, offer, quote } from "./helpers";

describe("Geo", () => {
  it("Großkreisentfernung: bekannte Referenzstrecke (Paris–London ≈ 343,6 km)", () => {
    expect(distanceKm({ lat: 48.8566, lon: 2.3522 }, { lat: 51.5074, lon: -0.1278 })).toBeCloseTo(343.6, 0);
    expect(distanceKm({ lat: 47.7, lon: 10.6 }, { lat: 47.7, lon: 10.6 })).toBe(0);
  });
  it("Kurs und Himmelsrichtung", () => {
    const o = { lat: 47.7, lon: 10.6 };
    expect(compassLabel(bearingDeg(o, { lat: 50, lon: 10.6 }))).toBe("N");
    expect(compassLabel(bearingDeg(o, { lat: 47.7, lon: 13 }))).toBe("O");
    expect(compassLabel(bearingDeg(o, { lat: 45, lon: 10.6 }))).toBe("S");
    expect(compassLabel(bearingDeg(o, { lat: 47.7, lon: 8 }))).toBe("W");
  });
  it("Koordinaten aus Text und Kartenlinks", () => {
    expect(parseCoordinates("47.70, 10.60")).toEqual({ lat: 47.7, lon: 10.6 });
    expect(parseCoordinates("47,70; 10,60")).toEqual({ lat: 47.7, lon: 10.6 });
    expect(parseCoordinates("47,70 10,60")).toEqual({ lat: 47.7, lon: 10.6 });
    expect(parseCoordinates("geo:47.7,10.6")).toEqual({ lat: 47.7, lon: 10.6 });
    expect(parseCoordinates("https://www.google.com/maps/place/X/@47.7012,10.6034,15z")).toEqual({ lat: 47.7012, lon: 10.6034 });
    expect(parseCoordinates("https://www.openstreetmap.org/#map=14/47.7012/10.6034")).toEqual({ lat: 47.7012, lon: 10.6034 });
    expect(parseCoordinates("https://www.openstreetmap.org/?mlat=47.7&mlon=10.6#map=12")).toEqual({ lat: 47.7, lon: 10.6 });
    expect(parseCoordinates("47.7° N, 10.6° E")).toEqual({ lat: 47.7, lon: 10.6 });
  });
  it("ungültige Koordinaten werden abgelehnt", () => {
    expect(parseCoordinates("")).toBeNull();
    expect(parseCoordinates("87663 Lengenwang")).toBeNull();
    expect(parseCoordinates("95, 10")).toBeNull();
    expect(parseCoordinates("47.7, 190")).toBeNull();
    expect(parseCoordinates("47,7, 10,6")).toBeNull(); // mehrdeutig
  });
  it("Radarmaßstab und Projektion", () => {
    expect(radarScaleKm([30, 80], null)).toBe(100);
    expect(radarScaleKm([30, 800], null)).toBe(1000);
    expect(radarScaleKm([30, 800], 250)).toBe(250);
    const p = radarPoint(100, 90, 100);
    expect(p.x).toBeCloseTo(1);
    expect(p.y).toBeCloseTo(0);
    expect(radarPoint(400, 0, 100)).toMatchObject({ outside: true });
    expect(radarPoint(400, 0, 100).y).toBeCloseTo(-1);
  });
});

describe("Standortdaten", () => {
  it("reale Händler haben keinen vorgegebenen eigenen Standort, nur recherchierte Standorte mit Quelle und Datum", () => {
    expect(REAL_SUPPLIERS.every((s) => s.location === null)).toBe(true);
    const withSites = REAL_SUPPLIERS.filter((s) => s.sites.length > 0);
    expect(withSites.length).toBeGreaterThanOrEqual(10);
    for (const s of withSites) for (const site of s.sites) {
      expect(site.sourceUrl).toMatch(/^https:\/\//);
      expect(site.checkedAt).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    }
  });
  it("Radar nimmt den nächstgelegenen recherchierten Standort; eigener Standort hat Vorrang", () => {
    const ehg = REAL_SUPPLIERS.find((s) => s.id === "ehg")!;
    const lengenwang = { lat: 47.7, lon: 10.6 };
    const near = effectiveLocation(ehg, { lat: 47.78, lon: 9.61 })!; // Ravensburg
    expect(near.source).toBe("RESEARCHED");
    expect(near.label).toBe("Baienfurt");
    expect(effectiveLocation(ehg, { lat: 48.37, lon: 10.9 })!.label).toBe("Aichach"); // Augsburg
    expect(effectiveLocation(ehg, { lat: 52.0, lon: 8.7 })!.label).toBe("Bad Oeynhausen");
    expect(effectiveLocation(ehg, null)!.label).toMatch(/Dornbirn/);
    const own = { ...ehg, location: { lat: 47.5, lon: 10.0, label: "Lager", source: "USER" as const } };
    expect(effectiveLocation(own, lengenwang)!.source).toBe("USER");
  });
  it("Produzenten sind als Hersteller gekennzeichnet, nicht als Shop", () => {
    for (const id of ["lech-stahlwerke", "gmh", "stahl-judenburg", "swiss-steel"]) {
      expect(REAL_SUPPLIERS.find((s) => s.id === id)?.type).toBe("PRODUCER");
    }
  });
  it("Demo-Händler haben nur als fiktiv gekennzeichnete Standorte", () => {
    for (const s of DEMO_SUPPLIERS) {
      expect(s.location?.source).toBe("DEMO_FICTIONAL");
    }
  });
});

describe("Liefermöglichkeiten", () => {
  const l = line("C45 Ø50 2 x 3 m");
  const offers = [offer(l, { supplierId: "s1", priceAmount: "10" })]; // 6 m × 10 € = 60 €

  it("Lieferung mit bestätigter Fracht und bestätigte Abholung ohne Fracht", () => {
    const q = quote("s1", { freight: [{ label: "Versand", status: "CONFIRMED", amount: "40", source: "Angebot", tariffDate: null }], pickup: "CONFIRMED" });
    const [d, p] = deliveryOptions(calcSupplier("s1", [l], offers, q), q);
    expect(d!.status).toBe("COMPLETE");
    expect(d!.amount!.toNumber()).toBe(100);
    expect(p!.status).toBe("COMPLETE");
    expect(p!.amount!.toNumber()).toBe(60);
  });
  it("unbestätigte Abholung wird nicht berechnet", () => {
    const q = quote("s1", { freight: [{ label: "Versand", status: "CONFIRMED", amount: "40", source: "Angebot", tariffDate: null }] });
    const [, p] = deliveryOptions(calcSupplier("s1", [l], offers, q), q);
    expect(p!.status).toBe("UNCONFIRMED");
    expect(p!.amount).toBeNull();
  });
  it("unbekannte Fracht: Lieferung nur als Untergrenze, nie als Preis", () => {
    const q = quote("s1", { pickup: "CONFIRMED" });
    const [d, p] = deliveryOptions(calcSupplier("s1", [l], offers, q), q);
    expect(d!.status).toBe("PARTIAL");
    expect(d!.amount).toBeNull();
    expect(d!.knownMin!.toNumber()).toBe(60);
    expect(p!.amount!.toNumber()).toBe(60);
  });
  it("Szenario-Fracht wird nicht in den Lieferpreis übernommen", () => {
    const q = quote("s1", { freight: [{ label: "Spedition", status: "SCENARIO", amount: "140", source: "Schätzung", tariffDate: null }] });
    const [d] = deliveryOptions(calcSupplier("s1", [l], offers, q), q);
    expect(d!.amount).toBeNull();
    expect(d!.note).toMatch(/geschätzt/);
  });
  it("Lieferung an Lieferort unbestätigt → kein vollständiger Lieferpreis", () => {
    const q = quote("s1", { deliversToDestination: "UNCONFIRMED", freight: [{ label: "Versand", status: "CONFIRMED", amount: "40", source: "Angebot", tariffDate: null }] });
    const [d] = deliveryOptions(calcSupplier("s1", [l], offers, q), q);
    expect(d!.amount).toBeNull();
    expect(d!.note).toMatch(/unbestätigt/);
  });
  it("liefert nicht → Lieferung nicht möglich", () => {
    const q = quote("s1", { deliversToDestination: "NO", pickup: "CONFIRMED" });
    const [d, p] = deliveryOptions(calcSupplier("s1", [l], offers, q), q);
    expect(d!.status).toBe("UNAVAILABLE");
    expect(p!.status).toBe("COMPLETE");
  });
  it("Teilabdeckung: Abholung ohne Preis", () => {
    const l2 = line("S235JR Flach 50x10 4 x 2000 mm", "L2");
    const q = quote("s1", { pickup: "CONFIRMED" });
    const [, p] = deliveryOptions(calcSupplier("s1", [l, l2], offers, q), q);
    expect(p!.status).toBe("PARTIAL");
    expect(p!.amount).toBeNull();
    expect(p!.note).toMatch(/1\/2/);
  });
});

describe("Radar-Beschriftung", () => {
  it("Kurznamen ohne Zusätze, höchstens 16 Zeichen", async () => {
    const { shortName } = await import("@/components/radar/radar-view");
    expect(shortName("Demo-Händler Alpen")).toBe("Alpen");
    expect(shortName("Lech-Stahlwerke (Hersteller)")).toBe("Lech-Stahlwerke");
    expect(shortName("BÖHLER – voestalpine High Performance Metals Deutschland")).toBe("BÖHLER");
    expect(shortName("thyssenkrupp Schulte (thyssenkrupp Materials Services)")).toBe("thyssenkrupp Sc…");
    expect(shortName("Swiss Steel Group / Deutsche Edelstahlwerke (Hersteller)")).toBe("Swiss Steel Group".slice(0, 15) + "…");
  });
});
