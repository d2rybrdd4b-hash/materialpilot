import { D, PI, type Dec, formatMm } from "../money";
import type { Dims, Shape } from "./types";
import { gradeById } from "./catalog";

/** Pflichtmaße je Form. */
export const REQUIRED_DIMS: Record<Shape, Array<keyof Dims>> = {
  ROUND: ["d"],
  SQUARE: ["a"],
  FLAT: ["b", "h"],
  TUBE: ["d", "s"],
  HEX: ["sw"],
  PLATE: ["t", "b", "l"],
};

export const DIM_LABEL: Record<keyof Dims, string> = {
  d: "Durchmesser",
  a: "Kantenlänge",
  b: "Breite",
  h: "Dicke",
  s: "Wandstärke",
  sw: "Schlüsselweite",
  t: "Dicke",
  l: "Länge",
};

export function missingDims(shape: Shape, dims: Dims): Array<keyof Dims> {
  return REQUIRED_DIMS[shape].filter((k) => !dims[k]);
}

/**
 * Querschnitt in mm². Für Platten der Querschnitt quer zur Länge (Dicke × Breite).
 * Gibt null zurück, wenn Maße fehlen oder geometrisch unmöglich sind.
 */
export function crossSectionMm2(shape: Shape, dims: Dims): Dec | null {
  if (missingDims(shape, dims).length > 0) return null;
  switch (shape) {
    case "ROUND":
      return PI.times(new D(dims.d!).pow(2)).div(4);
    case "SQUARE":
      return new D(dims.a!).pow(2);
    case "FLAT":
      return new D(dims.b!).times(dims.h!);
    case "TUBE": {
      const od = new D(dims.d!);
      const id = od.minus(new D(dims.s!).times(2));
      if (id.lte(0)) return null; // Wandstärke zu groß
      return PI.times(od.pow(2).minus(id.pow(2))).div(4);
    }
    case "HEX":
      return new D(3).sqrt().div(2).times(new D(dims.sw!).pow(2));
    case "PLATE":
      return new D(dims.t!).times(dims.b!);
  }
}

/** kg/m = A[mm²] × ρ[kg/dm³] / 1000 */
export function kgPerMeter(shape: Shape, dims: Dims, density: number): Dec | null {
  const a = crossSectionMm2(shape, dims);
  if (!a) return null;
  return a.times(density).div(1000);
}

/** Gewicht einer Platte in kg = t × b × l [mm] × ρ / 1 000 000 */
export function plateKg(dims: Dims, density: number): Dec | null {
  if (!dims.t || !dims.b || !dims.l) return null;
  return new D(dims.t).times(dims.b).times(dims.l).times(density).div(1_000_000);
}

export function densityFor(gradeId: string | null, override?: number | null): { density: number | null; note: string } {
  if (override) return { density: override, note: "Dichte manuell vorgegeben" };
  const g = gradeById(gradeId);
  if (!g) return { density: null, note: "Werkstoff unbekannt – keine Dichte" };
  return { density: g.density, note: g.densityNote };
}

export function dimsLabel(shape: Shape | null, dims: Dims): string {
  if (!shape) return "Form unbekannt";
  const f = (v: number | undefined) => (v ? formatMm(v) : "?");
  switch (shape) {
    case "ROUND":
      return `Ø${f(dims.d)}`;
    case "SQUARE":
      return `□${f(dims.a)}`;
    case "FLAT":
      return `${f(dims.b)}×${f(dims.h)}`;
    case "TUBE":
      return `Ø${f(dims.d)}×${f(dims.s)}`;
    case "HEX":
      return `SW${f(dims.sw)}`;
    case "PLATE":
      return `${f(dims.t)}×${f(dims.b)}×${f(dims.l)}`;
  }
}
