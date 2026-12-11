import { describe, expect, it } from "vitest";
import { parseLine, parseLines } from "@/domain/material/parse";
import { kgPerMeter, crossSectionMm2, plateKg } from "@/domain/material/geometry";
import { demandMeasures, validateLine, confirmLine } from "@/domain/material/validate";
import { matchOffer, specFromLine } from "@/domain/matching/match";
import { GRADES } from "@/domain/material/catalog";
import { line } from "./helpers";

const r2 = (v: { toDecimalPlaces: (n: number) => { toNumber: () => number } } | null) => v?.toDecimalPlaces(2).toNumber();

describe("Gewichtsberechnung (Pilotbedarf)", () => {
  it("Rundstahl Ø80 ≈ 39,46 kg/m", () => expect(r2(kgPerMeter("ROUND", { d: 80 }, 7.85))).toBe(39.46));
  it("Rundstahl Ø120 ≈ 88,78 kg/m", () => expect(r2(kgPerMeter("ROUND", { d: 120 }, 7.85))).toBe(88.78));
  it("Rundstahl Ø30 ≈ 5,55 kg/m", () => expect(r2(kgPerMeter("ROUND", { d: 30 }, 7.85))).toBe(5.55));
  it("Grauguss Ø160 mit 7,2 ≈ 144,76 kg/m, 2,4 m ≈ 347,44 kg", () => {
    const l = line("GG25 Ø160 2,4 m");
    const m = demandMeasures(l);
    expect(r2(m.kgPerM)).toBe(144.76);
    expect(r2(m.totalKg)).toBe(347.44);
  });
  it("Querschnitte aller Formen", () => {
    expect(crossSectionMm2("SQUARE", { a: 40 })?.toNumber()).toBe(1600);
    expect(crossSectionMm2("FLAT", { b: 50, h: 10 })?.toNumber()).toBe(500);
    expect(r2(crossSectionMm2("TUBE", { d: 60.3, s: 5 }))).toBe(868.65);
    expect(r2(crossSectionMm2("HEX", { sw: 24 }))).toBe(498.83);
    expect(crossSectionMm2("TUBE", { d: 20, s: 10 })).toBeNull(); // Wand zu dick
    expect(r2(plateKg({ t: 20, b: 1000, l: 2000 }, 2.7))).toBe(108);
  });
});

describe("Freitext-Parser", () => {
  it("erkennt die vier Pilotpositionen", () => {
    const lines = parseLines("16MnCr5 rund 80, 6 m\n16MnCr5 Ø120 3 m\nGG25 Ø160 2,4 m\n42CrMo4+QT Ø30 12 m", (i) => `L${i}`);
    expect(lines.map((l) => [l.gradeId, l.shape, l.dims.d, l.quantity, l.unit])).toEqual([
      ["16MnCr5", "ROUND", 80, 6, "m"],
      ["16MnCr5", "ROUND", 120, 3, "m"],
      ["EN-GJL-250", "ROUND", 160, 2.4, "m"],
      ["42CrMo4", "ROUND", 30, 12, "m"],
    ]);
    expect(lines[3]!.condition).toBe("+QT");
  });
  it("Dezimalkomma wird korrekt gelesen", () => expect(parseLine("S235JR Flach 50x10 2,5 m", "x")!.quantity).toBe(2.5));
  it("GG25-Alias → EN-GJL-250, niemals Edelstahl 1.4425", () => {
    for (const t of ["GG25 Ø160 1 m", "GG-25 rund 160 1 m", "GG 25 Ø160 1m", "EN-GJL-250 Ø160 1 m", "0.6025 Ø160 1 m"]) {
      const l = parseLine(t, "x")!;
      expect(l.gradeId).toBe("EN-GJL-250");
      expect(l.group).toBe("CAST");
      expect(l.materialNumber).not.toBe("1.4425");
    }
    expect(GRADES.some((g) => g.aliases.includes("1.4425"))).toBe(false);
  });
  it("GG25 Strangguss als gesonderte Ausführung", () => expect(parseLine("GG25 Strangguss Ø160 1 m", "x")!.gradeId).toBe("EN-GJL-250C"));
  it("16MnCrS5 wird nicht als 16MnCr5 gelesen (und umgekehrt)", () => {
    expect(parseLine("16MnCrS5 Ø80 3 m", "x")!.gradeId).toBe("16MnCrS5");
    expect(parseLine("1.7139 Ø80 3 m", "x")!.gradeId).toBe("16MnCrS5");
    expect(parseLine("42CrMoS4 Ø30 3 m", "x")!.gradeId).toBe("42CrMoS4");
  });
  it("42CrMoV4 nur als Kandidat 42CrMo4+QT mit Bestätigungspflicht", () => {
    const l = parseLine("42CrMoV4 Ø30 12 m", "x")!;
    expect(l.gradeId).toBe("42CrMo4");
    expect(l.gradeCandidate).toBe(true);
    expect(l.condition).toBe("+QT");
    expect(l.recognition).not.toBe("CONFIRMED");
    expect(confirmLine(l).gradeCandidate).toBe(false);
  });
  it("Sonderzeichen ø, ×, Fremdsprachen", () => {
    const a = parseLine("1.4404 kulatina ø 40 × 3000 mm 2 ks", "x")!;
    expect([a.shape, a.dims.d, a.pieceLengthMm]).toEqual(["ROUND", 40, 3000]);
    const b = parseLine("S355J2 płaskownik 80x20 12 m", "x")!;
    expect([b.shape, b.dims.b, b.dims.h]).toEqual(["FLAT", 80, 20]);
    const c = parseLine("11SMn30 šestihran SW 24 3 m", "x")!;
    expect([c.shape, c.dims.sw]).toEqual(["HEX", 24]);
  });
  it("Stück × Länge und Platte", () => {
    const f = parseLine("Flach 50x10 S235JR 4x 2000mm", "x")!;
    expect([f.pieceCount, f.pieceLengthMm, f.unit, f.lengthRequired]).toEqual([4, 2000, "Stk", "YES"]);
    const p = parseLine("Platte 20x1000x2000 EN AW-6082 2 Stk", "x")!;
    expect([p.shape, p.dims.t, p.dims.b, p.dims.l, p.quantity, p.unit]).toEqual(["PLATE", 20, 1000, 2000, 2, "Stk"]);
  });
  it("6 m Gesamtbedarf ist nicht automatisch eine 6-m-Stange", () => {
    const l = parseLine("16MnCr5 Ø80 6 m", "x")!;
    expect(l.pieceLengthMm).toBeNull();
    expect(l.lengthRequired).toBe("UNKNOWN");
    expect(l.issues.some((i) => i.message.includes("nicht automatisch eine durchgehende Stange"))).toBe(true);
  });
  it("unbekannter Werkstoff → Fehler, keine Rateversuche", () => {
    const l = parseLine("Foo123 Ø50 3 m", "x")!;
    expect(l.gradeId).toBeNull();
    expect(l.recognition).toBe("ERROR");
  });
  it("Stk ohne Einzellänge ist ungültig; Platte braucht drei Maße", () => {
    const l = validateLine({ ...line("C45 Ø50 3 m"), unit: "Stk", quantity: 3, pieceLengthMm: null });
    expect(l.recognition).toBe("ERROR");
    const p = validateLine({ ...line("Platte 20x1000x2000 EN AW-6082 2 Stk"), dims: { t: 20, b: 1000 } });
    expect(p.issues.some((i) => i.field === "dims.l")).toBe(true);
  });
});

describe("Technisches Matching", () => {
  it("exakt bei gleichen Merkmalen", () => {
    const l = line("42CrMo4+QT Ø30 12 m");
    expect(matchOffer(l, specFromLine(l)).status).toBe("EXACT");
  });
  it("16MnCrS5 statt 16MnCr5 → MISMATCH", () => {
    const l = line("16MnCr5 Ø80 6 m");
    expect(matchOffer(l, { ...specFromLine(l), gradeId: "16MnCrS5" }).status).toBe("MISMATCH");
  });
  it("nicht bestätigtes +QT → UNKNOWN, keine EXAKT-Freigabe", () => {
    const l = line("42CrMo4+QT Ø30 12 m");
    const r = matchOffer(l, { ...specFromLine(l), condition: null });
    expect(r.status).toBe("UNKNOWN");
    expect(r.reasons.join()).toContain("+QT");
  });
  it("roh ≠ h9 und Maßabweichung → MISMATCH", () => {
    const l = line("C45 Ø50 h9 3 m");
    expect(matchOffer(l, { ...specFromLine(l), tolerance: "h11" }).status).toBe("MISMATCH");
    expect(matchOffer(l, { ...specFromLine(l), dims: { d: 52 } }).status).toBe("MISMATCH");
  });
  it("Zeugnis 3.2 erfüllt 3.1, nicht umgekehrt", () => {
    const l = line("C45 Ø50 Zeugnis 3.1 3 m");
    expect(matchOffer(l, { ...specFromLine(l), certificate: "3.2" }).status).toBe("EXACT");
    const l2 = line("C45 Ø50 Zeugnis 3.2 3 m");
    expect(matchOffer(l2, { ...specFromLine(l2), certificate: "3.1" }).status).toBe("MISMATCH");
  });
});

describe("Parser bleibt robust bei Null-Maßen (reale Shop-Artikelnamen)", () => {
  it("bricht nicht ab und übernimmt 0-Maße nicht", async () => {
    const { parseLine } = await import("@/domain/material/parse");
    const l = parseLine("RESTPOSTEN | Flach 1.4305 (X10CrNiS18-9) BreitexStärke: 100x20 mm | L:400,00xB:0,00xH:0,00mm", "x");
    expect(l).not.toBeNull();
    expect(Object.values(l!.dims).every((v) => typeof v === "number" && v > 0)).toBe(true);
    expect(() => parseLine("Rund 0 mm", "y")).not.toThrow();
  });
});
