import type { MaterialGroup, Shape } from "./types";

/**
 * Materialstamm (Start-Umfang laut Master-Prompt).
 *
 * Dichten sind Rechenannahmen für theoretische Gewichte, keine Händlerangaben.
 * Ein vom Händler genanntes Abrechnungsgewicht hat immer Vorrang.
 * Quellenangaben sind Normbezüge; vor produktiver Nutzung fachlich gegenprüfen
 * (siehe docs/VALIDATION.md).
 */
export interface MaterialGrade {
  id: string;
  name: string; // Kurzname
  number: string | null; // Werkstoffnummer
  group: MaterialGroup;
  norm: string;
  aliases: string[]; // weitere Schreibweisen / alte Bezeichnungen (exakt gleichwertig)
  density: number; // kg/dm³
  densityNote: string;
  shapes: Shape[];
  /** Ähnliche, aber NICHT austauschbare Güten (Warnhinweis bei Verwechslung). */
  notInterchangeableWith?: string[];
  notes?: string;
}

const BAR_SHAPES: Shape[] = ["ROUND", "SQUARE", "FLAT", "HEX"];
const ALL: Shape[] = ["ROUND", "SQUARE", "FLAT", "TUBE", "HEX", "PLATE"];

export const GRADES: MaterialGrade[] = [
  {
    id: "16MnCr5", name: "16MnCr5", number: "1.7131", group: "STEEL", norm: "EN ISO 683-3 (Einsatzstahl)",
    aliases: ["1.7131", "16 MnCr 5"], density: 7.85, densityNote: "Stahl, Rechenwert 7,85 kg/dm³",
    shapes: BAR_SHAPES, notInterchangeableWith: ["16MnCrS5"],
  },
  {
    id: "16MnCrS5", name: "16MnCrS5", number: "1.7139", group: "STEEL", norm: "EN ISO 683-3 (Einsatzstahl, mit Schwefel)",
    aliases: ["1.7139"], density: 7.85, densityNote: "Stahl, Rechenwert 7,85 kg/dm³",
    shapes: BAR_SHAPES, notInterchangeableWith: ["16MnCr5"],
  },
  {
    id: "42CrMo4", name: "42CrMo4", number: "1.7225", group: "STEEL", norm: "EN ISO 683-2 (Vergütungsstahl)",
    aliases: ["1.7225", "42 CrMo 4"], density: 7.85, densityNote: "Stahl, Rechenwert 7,85 kg/dm³",
    shapes: BAR_SHAPES, notInterchangeableWith: ["42CrMoS4"],
  },
  {
    id: "42CrMoS4", name: "42CrMoS4", number: "1.7227", group: "STEEL", norm: "EN ISO 683-2 (Vergütungsstahl, mit Schwefel)",
    aliases: ["1.7227"], density: 7.85, densityNote: "Stahl, Rechenwert 7,85 kg/dm³",
    shapes: BAR_SHAPES, notInterchangeableWith: ["42CrMo4"],
  },
  {
    id: "C45", name: "C45", number: "1.0503", group: "STEEL", norm: "EN ISO 683-1 / EN 10083-2",
    aliases: ["1.0503", "CK45"], density: 7.85, densityNote: "Stahl, Rechenwert 7,85 kg/dm³",
    shapes: [...BAR_SHAPES, "PLATE"],
    notes: "C45E (1.1191) ist eine eigene Güte und wird nicht automatisch gleichgesetzt. CK45 ist die alte DIN-Bezeichnung für C45E – bitte prüfen.",
  },
  {
    id: "11SMn30", name: "11SMn30", number: "1.0715", group: "STEEL", norm: "EN ISO 683-4 (Automatenstahl)",
    aliases: ["1.0715", "9SMn28"], density: 7.85, densityNote: "Stahl, Rechenwert 7,85 kg/dm³",
    shapes: BAR_SHAPES,
    notes: "9SMn28 ist die alte DIN-Bezeichnung (DIN 1651); Gleichwertigkeit im Einzelfall prüfen.",
  },
  {
    id: "S235JR", name: "S235JR", number: "1.0038", group: "STEEL", norm: "EN 10025-2",
    aliases: ["1.0038", "St37-2", "ST37"], density: 7.85, densityNote: "Stahl, Rechenwert 7,85 kg/dm³", shapes: ALL,
  },
  {
    id: "S355J2", name: "S355J2", number: "1.0577", group: "STEEL", norm: "EN 10025-2",
    aliases: ["1.0577", "S355J2+N", "St52-3", "ST52"], density: 7.85, densityNote: "Stahl, Rechenwert 7,85 kg/dm³", shapes: ALL,
  },
  {
    id: "1.4301", name: "1.4301", number: "1.4301", group: "STAINLESS", norm: "EN 10088-3",
    aliases: ["X5CrNi18-10", "V2A", "AISI 304"], density: 7.9, densityNote: "EN 10088-1: 7,9 kg/dm³", shapes: ALL,
  },
  {
    id: "1.4305", name: "1.4305", number: "1.4305", group: "STAINLESS", norm: "EN 10088-3",
    aliases: ["X8CrNiS18-9", "AISI 303"], density: 7.9, densityNote: "EN 10088-1: 7,9 kg/dm³", shapes: ALL,
  },
  {
    id: "1.4404", name: "1.4404", number: "1.4404", group: "STAINLESS", norm: "EN 10088-3",
    aliases: ["X2CrNiMo17-12-2", "AISI 316L"], density: 8.0, densityNote: "EN 10088-1: 8,0 kg/dm³", shapes: ALL,
  },
  {
    id: "EN AW-6082", name: "EN AW-6082", number: "3.2315", group: "ALUMINIUM", norm: "EN 573-3",
    aliases: ["AW-6082", "AW6082", "AlSi1MgMn", "3.2315", "6082"], density: 2.7, densityNote: "ca. 2,70 kg/dm³ (Datenblattwert)", shapes: ALL,
  },
  {
    id: "EN AW-7075", name: "EN AW-7075", number: "3.4365", group: "ALUMINIUM", norm: "EN 573-3",
    aliases: ["AW-7075", "AW7075", "AlZn5,5MgCu", "3.4365", "7075"], density: 2.8, densityNote: "ca. 2,80 kg/dm³ (Datenblattwert)", shapes: ALL,
  },
  {
    id: "EN-GJL-250", name: "EN-GJL-250 (GG25)", number: "5.1301", group: "CAST", norm: "EN 1561 (Grauguss)",
    aliases: ["GG25", "GG-25", "GG 25", "GJL-250", "GJL250", "0.6025"], density: 7.2,
    densityNote: "Annahme 7,2 kg/dm³ (übliche Spanne 7,2–7,25); Händlergewicht hat Vorrang",
    shapes: ["ROUND", "SQUARE", "FLAT", "TUBE"],
    notes: "GG25 = Grauguss EN-GJL-250, niemals Edelstahl 1.4425. Strangguss-Ausführung EN-GJL-250C wird gesondert geführt.",
  },
  {
    id: "EN-GJL-250C", name: "EN-GJL-250C (GG25 Strangguss)", number: "5.1203", group: "CAST", norm: "Strangguss-Ausführung (Angabe laut Briefing – mit Händlerdatenblatt prüfen)",
    aliases: ["GJL-250C", "GG25C"], density: 7.2,
    densityNote: "Annahme 7,2 kg/dm³; Händlergewicht hat Vorrang",
    shapes: ["ROUND", "SQUARE", "FLAT", "TUBE"],
    notes: "Gesonderte Strangguss-Ausführung. Frühere Bezeichnung GG-25 / 0.6025.",
  },
  {
    id: "EN-GJL-200", name: "EN-GJL-200 (GG20)", number: "5.1300", group: "CAST", norm: "EN 1561 (Grauguss)",
    aliases: ["GG20", "GG-20", "GG 20", "GJL-200", "0.6020"], density: 7.2,
    densityNote: "Annahme 7,2 kg/dm³; Händlergewicht hat Vorrang", shapes: ["ROUND", "SQUARE", "FLAT", "TUBE"],
  },
  {
    id: "EN-GJS-400-15", name: "EN-GJS-400-15 (GGG40)", number: "5.3106", group: "CAST", norm: "EN 1563 (Sphäroguss)",
    aliases: ["GGG40", "GGG-40", "GGG 40", "GJS-400-15", "GJS-400", "0.7040"], density: 7.1,
    densityNote: "Annahme 7,1 kg/dm³; Händlergewicht hat Vorrang", shapes: ["ROUND", "SQUARE", "FLAT", "TUBE"],
  },
  {
    id: "EN-GJS-500-7", name: "EN-GJS-500-7 (GGG50)", number: "5.3200", group: "CAST", norm: "EN 1563 (Sphäroguss)",
    aliases: ["GGG50", "GGG-50", "GGG 50", "GJS-500-7", "GJS-500", "0.7050"], density: 7.1,
    densityNote: "Annahme 7,1 kg/dm³; Händlergewicht hat Vorrang", shapes: ["ROUND", "SQUARE", "FLAT", "TUBE"],
  },
];

/** Kandidaten-Regeln: unsichere Schreibweisen, die nur einen Vorschlag erzeugen (Bestätigung Pflicht). */
export const CANDIDATE_RULES: Array<{ pattern: RegExp; gradeId: string; condition?: string; message: string }> = [
  {
    pattern: /42\s*CR\s*MO\s*(?:V\s*4|4\s*V)(?![A-Z0-9])/i,
    gradeId: "42CrMo4",
    condition: "+QT",
    message: "„42CrMoV4/42CrMo4V“ ist keine eindeutige Bezeichnung. Vorschlag: 42CrMo4+QT (vergütet) – bitte bestätigen.",
  },
];

export function gradeById(id: string | null | undefined): MaterialGrade | undefined {
  if (!id) return undefined;
  return GRADES.find((g) => g.id === id);
}

export function gradeLabel(id: string | null | undefined): string {
  const g = gradeById(id);
  if (!g) return id ?? "Werkstoff unbekannt";
  return g.number && g.number !== g.name ? `${g.name} / ${g.number}` : g.name;
}

/** Suchvarianten für Formen inkl. tschechischer, slowakischer und polnischer Begriffe. */
export const SHAPE_KEYWORDS: Record<Shape, string[]> = {
  ROUND: ["rundstahl", "rundmaterial", "rund", "rd", "round", "kulatina", "tyč kruhová", "tyc kruhova", "pręt okrągły", "pret okragly", "okrągły", "okragly"],
  SQUARE: ["vierkantstahl", "vierkant", "vkt", "vk", "quadrat", "square", "čtyřhran", "ctyrhran", "štvorec", "stvorec", "kwadrat"],
  FLAT: ["flachstahl", "flach", "fl", "flat", "plochá ocel", "plocha ocel", "plochá", "plocha", "płaskownik", "plaskownik"],
  TUBE: ["rohr", "präzisionsrohr", "hohlstange", "tube", "pipe", "trubka", "rúra", "rura"],
  HEX: ["sechskantstahl", "sechskant", "6kt", "6-kant", "hex", "šestihran", "sestihran", "šesťhran", "sesthran", "sześciokąt", "szesciokat"],
  PLATE: ["platte", "blech", "zuschnitt", "plate", "plech", "blacha"],
};
