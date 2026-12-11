import { gradeById } from "./catalog";
import { DIM_LABEL, missingDims, crossSectionMm2, kgPerMeter, plateKg, densityFor } from "./geometry";
import { SHAPE_LABEL, type DemandLine, type Issue, type Recognition } from "./types";
import { D, type Dec, formatNum } from "../money";

/** Strukturprüfung einer Bedarfsposition. Parser-Hinweise (field "parse") bleiben erhalten. */
export function validateLine(line: DemandLine): DemandLine {
  const issues: Issue[] = line.issues.filter((i) => i.field === "parse");
  const err = (field: string, message: string) => issues.push({ field, message, severity: "error" });
  const warn = (field: string, message: string) => issues.push({ field, message, severity: "warning" });
  const info = (field: string, message: string) => issues.push({ field, message, severity: "info" });

  const grade = gradeById(line.gradeId);
  if (!grade) {
    if (line.gradeText) err("grade", `„${line.gradeText}“ ist nicht im Materialstamm – bitte Werkstoff auswählen.`);
    else err("grade", "Werkstoff nicht erkannt – bitte auswählen.");
  } else if (line.gradeCandidate) {
    warn("grade", `Werkstoff ${grade.name} ist nur ein Vorschlag aus „${line.gradeText ?? line.originalText}“ – Bestätigung erforderlich.`);
  }

  if (!line.shape) {
    err("shape", "Form (Rund, Vierkant, Flach, Rohr, Sechskant, Platte) fehlt.");
  } else {
    if (grade && !grade.shapes.includes(line.shape)) {
      warn("shape", `${SHAPE_LABEL[line.shape]} ist für ${grade.name} unüblich – bitte prüfen.`);
    }
    for (const k of missingDims(line.shape, line.dims)) err(`dims.${k}`, `${DIM_LABEL[k]} fehlt.`);
    if (missingDims(line.shape, line.dims).length === 0 && !crossSectionMm2(line.shape, line.dims)) {
      err("dims", "Abmessungen geometrisch nicht möglich (z. B. Wandstärke ≥ halber Außendurchmesser).");
    }
  }

  if (line.quantity === null || line.unit === null) {
    err("quantity", "Menge oder Einheit fehlt.");
  } else {
    if (line.shape === "PLATE" && line.unit === "m") err("unit", "Platten bitte in Stk, kg oder t angeben.");
    if (line.unit === "Stk" && line.shape !== "PLATE" && !line.pieceLengthMm) {
      err("pieceLengthMm", "Stückzahl ist nur mit Einzellänge eindeutig – bitte Einzellänge angeben.");
    }
    if (line.unit === "Stk" && !Number.isInteger(line.quantity)) err("quantity", "Stückzahl muss ganzzahlig sein.");
    if (line.unit === "m" && line.pieceLengthMm) {
      const ratio = new D(line.quantity).times(1000).div(line.pieceLengthMm);
      if (!ratio.isInteger()) warn("pieceLengthMm", "Gesamtmenge ist kein ganzzahliges Vielfaches der Einzellänge.");
    }
    if (line.unit === "m" && !line.pieceLengthMm && line.shape !== "PLATE") {
      if (line.lengthRequired === "YES") {
        err("pieceLengthMm", "Länge als zwingend markiert, aber keine Einzellänge angegeben.");
      } else if (line.lengthRequired === "UNKNOWN") {
        warn(
          "pieceLengthMm",
          `Einzellänge unbekannt: ${formatNum(line.quantity, line.quantity % 1 === 0 ? 0 : 2)} m Gesamtbedarf ist nicht automatisch eine durchgehende Stange. Abnahmevarianten werden als unbestätigt berechnet.`,
        );
      }
    }
    if (line.unit === "kg" || line.unit === "t") info("unit", "Länge wird über das theoretische Gewicht abgeleitet.");
  }

  if (line.gradeId === "EN-GJL-250" || line.gradeId === "EN-GJL-250C") {
    info("grade", "Guss: theoretisches Gewicht mit Dichteannahme; Händler-Abrechnungsgewicht (Bearbeitungszugabe) kann abweichen.");
  }

  const group = grade?.group ?? line.group ?? null;
  const materialNumber = grade?.number ?? line.materialNumber ?? null;
  return { ...line, group, materialNumber, issues, recognition: recognitionOf(issues) };
}

export function recognitionOf(issues: Issue[]): Recognition {
  if (issues.some((i) => i.severity === "error")) return "ERROR";
  if (issues.some((i) => i.severity === "warning")) return "UNCERTAIN";
  return "CONFIRMED";
}

/** Bestätigt eine Position durch den Nutzer: Kandidatenstatus und Parser-Hinweise entfallen. */
export function confirmLine(line: DemandLine): DemandLine {
  return validateLine({ ...line, gradeCandidate: false, issues: [] });
}

export interface DemandMeasures {
  density: number | null;
  densityNote: string;
  kgPerM: Dec | null; // theoretisch
  totalM: Dec | null; // Bedarf in Metern (Stangen)
  pieces: number | null; // Anzahl Einzelstücke, falls bekannt
  pieceLenM: Dec | null;
  totalKg: Dec | null; // theoretisch
  plateKgEach: Dec | null;
  plates: number | null;
  derivedFromWeight: boolean;
}

/** Leitet den Bedarf in m / kg / Stück ab (theoretische Werte). */
export function demandMeasures(line: DemandLine): DemandMeasures {
  const { density, note } = densityFor(line.gradeId, line.densityOverride);
  const out: DemandMeasures = {
    density, densityNote: note, kgPerM: null, totalM: null, pieces: null, pieceLenM: null,
    totalKg: null, plateKgEach: null, plates: null, derivedFromWeight: false,
  };
  if (!line.shape || density === null || line.quantity === null || !line.unit) return out;

  if (line.shape === "PLATE") {
    out.plateKgEach = plateKg(line.dims, density);
    if (line.unit === "Stk") out.plates = line.quantity;
    else if (out.plateKgEach && (line.unit === "kg" || line.unit === "t")) {
      const kg = new D(line.quantity).times(line.unit === "t" ? 1000 : 1);
      out.plates = kg.div(out.plateKgEach).ceil().toNumber();
      out.derivedFromWeight = true;
    }
    if (out.plates !== null && out.plateKgEach) out.totalKg = out.plateKgEach.times(out.plates);
    return out;
  }

  out.kgPerM = kgPerMeter(line.shape, line.dims, density);
  if (line.pieceLengthMm) out.pieceLenM = new D(line.pieceLengthMm).div(1000);
  const q = new D(line.quantity);
  switch (line.unit) {
    case "m":
      out.totalM = q;
      if (out.pieceLenM) out.pieces = q.div(out.pieceLenM).ceil().toNumber();
      break;
    case "Stk":
      out.pieces = line.quantity;
      if (out.pieceLenM) out.totalM = out.pieceLenM.times(line.quantity);
      break;
    case "kg":
    case "t":
      if (out.kgPerM && !out.kgPerM.isZero()) {
        out.totalM = q.times(line.unit === "t" ? 1000 : 1).div(out.kgPerM);
        out.derivedFromWeight = true;
        if (out.pieceLenM) out.pieces = out.totalM.div(out.pieceLenM).ceil().toNumber();
      }
      break;
  }
  if (line.pieceCount && !out.pieces) out.pieces = line.pieceCount;
  if (out.totalM && out.kgPerM) out.totalKg = out.totalM.times(out.kgPerM);
  return out;
}
