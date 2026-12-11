import { describe, expect, it } from "vitest";
import { demandFromCsv, offersFromCsv, parseCsv, toCsv, OFFER_CSV_TEMPLATE } from "@/domain/csv";
import { line } from "./helpers";

const ids = (i: number) => `L${i + 1}`;
const NOW = "2026-12-11T10:00:00.000Z";

describe("parseCsv", () => {
  it("erkennt Semikolon, Anführungszeichen, BOM und CRLF", () => {
    const rows = parseCsv('﻿a;b;c\r\n"x;y";"sag ""hallo""";3\r\n\r\n');
    expect(rows).toEqual([["a", "b", "c"], ["x;y", 'sag "hallo"', "3"]]);
  });
  it("erkennt Komma als Trenner", () => {
    expect(parseCsv("a,b\n1,2")).toEqual([["a", "b"], ["1", "2"]]);
  });
  it("toCsv ist mit parseCsv umkehrbar", () => {
    const data = [["Werkstoff", "Notiz"], ["16MnCr5", 'mit ; und "x"']];
    expect(parseCsv(toCsv(data))).toEqual(data);
  });
});

describe("demandFromCsv", () => {
  it("liest Bedarf mit Kopfzeile inkl. Einzellänge", () => {
    const csv = "Werkstoff;Form;Abmessung;Menge;Einheit;Einzellänge mm;Notiz\n16MnCr5;rund;80;2;Stk;3000;Welle\nGG25;rund;160;2,4;m;;";
    const lines = demandFromCsv(csv, ids);
    expect(lines).toHaveLength(2);
    expect(lines[0]!.gradeId).toBe("16MnCr5");
    expect(lines[0]!.dims.d).toBe(80);
    expect(lines[0]!.quantity).toBe(2);
    expect(lines[0]!.pieceLengthMm).toBe(3000);
    expect(lines[0]!.notes).toBe("Welle");
    expect(lines[1]!.gradeId).toBe("EN-GJL-250");
    expect(lines[1]!.quantity).toBe(2.4);
    expect(lines[1]!.unit).toBe("m");
  });
  it("liest Zeilen ohne Kopfzeile als Freitext", () => {
    const lines = demandFromCsv("C45;Ø50;3 m", ids);
    expect(lines).toHaveLength(1);
    expect(lines[0]!.gradeId).toBe("C45");
    expect(lines[0]!.dims.d).toBe(50);
  });
});

describe("offersFromCsv", () => {
  const demand = [line("16MnCr5 Ø80 2 x 3 m", "L1"), line("C45 Ø50 6 m", "L2")];
  const resolve = (s: string) => (["ehg", "EHG"].includes(s) ? "ehg" : null);
  let n = 0;
  const offerId = () => `o${++n}`;

  it("übernimmt gültige Zeilen und meldet fehlerhafte einzeln", () => {
    const csv = [
      "position;lieferant;preis;einheit;waehrung;steuer;ust;abnahme;stangenlaenge_mm;zuschnitt;schnittkosten;bestand;lieferzeit_tage;url;link_typ;exakt;notiz",
      "1;ehg;20,50;m;EUR;netto;;zuschnitt;;inkl;;bestaetigt;5;https://example.com/p/1;produkt;ja;A",
      "2;EHG;;kg;EUR;netto;;stange;6000;keine;;lagernd;;http://example.com;produkt;nein;",
      "3;ehg;10;m;EUR;netto;;;;;;;;;;;",
      "1;unbekannt;10;m;EUR;netto;;;;;;;;;;;",
      "1;ehg;abc;m;EUR;netto;;;;;;;;;;;",
      "1;ehg;10;fass;EUR;netto;;;;;;;;;;;",
    ].join("\n");
    const r = offersFromCsv(csv, demand, resolve, offerId, NOW);
    expect(r.offers).toHaveLength(2);
    const [a, b] = r.offers;
    expect(a!.priceAmount).toBe("20.5");
    expect(a!.cutting).toBe("INCLUDED");
    expect(a!.stockStatus).toBe("QTY_CONFIRMED");
    expect(a!.leadTimeDays).toBe(5);
    expect(a!.url).toBe("https://example.com/p/1");
    expect(a!.urlQuality).toBe("EXACT_PRODUCT");
    expect(a!.offered.condition).toBe(demand[0]!.condition);
    // Fehlender Preis bleibt null – niemals 0.
    expect(b!.priceAmount).toBeNull();
    expect(b!.saleMode).toBe("WHOLE_BAR");
    expect(b!.barLengthMm).toBe(6000);
    expect(b!.url).toBeNull(); // http verworfen
    expect(b!.offered.condition).toBeNull(); // nicht exakt → nicht als bestätigt übernommen
    expect(r.errors.join("\n")).toMatch(/Link verworfen/);
    expect(r.errors.join("\n")).toMatch(/Position 3 existiert nicht/);
    expect(r.errors.join("\n")).toMatch(/Lieferant „unbekannt“ unbekannt/);
    expect(r.errors.join("\n")).toMatch(/Preis „abc“ ungültig/);
    expect(r.errors.join("\n")).toMatch(/Einheit „fass“ unbekannt/);
  });

  it("Steuerbasis unbekannt bleibt unbekannt", () => {
    const csv = "position;lieferant;preis;einheit;steuer\n1;ehg;10;m;?";
    expect(offersFromCsv(csv, demand, resolve, offerId, NOW).offers[0]!.taxBasis).toBe("UNKNOWN");
  });

  it("fehlende Pflichtspalten werden gemeldet", () => {
    const r = offersFromCsv("position;preis\n1;10", demand, resolve, offerId, NOW);
    expect(r.offers).toHaveLength(0);
    expect(r.errors).toContain("Spalte „lieferant“ fehlt.");
  });

  it("Vorlage ist importierbar und enthält keinen Preis", () => {
    const r = offersFromCsv(OFFER_CSV_TEMPLATE, demand, resolve, offerId, NOW);
    expect(r.errors).toEqual([]);
    expect(r.offers[0]!.priceAmount).toBeNull();
  });
});
