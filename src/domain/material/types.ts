import { z } from "zod";

export const MATERIAL_GROUPS = ["STEEL", "STAINLESS", "ALUMINIUM", "CAST"] as const;
export type MaterialGroup = (typeof MATERIAL_GROUPS)[number];
export const GROUP_LABEL: Record<MaterialGroup, string> = {
  STEEL: "Stahl",
  STAINLESS: "Edelstahl",
  ALUMINIUM: "Aluminium",
  CAST: "Guss",
};

export const SHAPES = ["ROUND", "SQUARE", "FLAT", "TUBE", "HEX", "PLATE"] as const;
export type Shape = (typeof SHAPES)[number];
export const SHAPE_LABEL: Record<Shape, string> = {
  ROUND: "Rund",
  SQUARE: "Vierkant",
  FLAT: "Flach",
  TUBE: "Rohr",
  HEX: "Sechskant",
  PLATE: "Platte",
};

export const UNITS = ["m", "kg", "Stk", "t"] as const;
export type QtyUnit = (typeof UNITS)[number];

export const PROCESSES = ["ROLLED", "DRAWN", "PEELED", "GROUND", "CONTINUOUS_CAST", "FORGED", "SAWN"] as const;
export type Process = (typeof PROCESSES)[number];
export const PROCESS_LABEL: Record<Process, string> = {
  ROLLED: "gewalzt",
  DRAWN: "gezogen",
  PEELED: "geschält",
  GROUND: "geschliffen",
  CONTINUOUS_CAST: "Strangguss",
  FORGED: "geschmiedet",
  SAWN: "gesägt",
};

export const LENGTH_REQUIRED = ["YES", "NO", "UNKNOWN"] as const;
export type LengthRequired = (typeof LENGTH_REQUIRED)[number];

export const RECOGNITION = ["CONFIRMED", "UNCERTAIN", "ERROR"] as const;
export type Recognition = (typeof RECOGNITION)[number];

/** Abmessungen in mm. Welche Felder relevant sind, hängt von der Form ab. */
export const DimsSchema = z.object({
  d: z.number().positive().optional(), // Durchmesser (Rund) bzw. Außendurchmesser (Rohr)
  a: z.number().positive().optional(), // Kantenlänge (Vierkant)
  b: z.number().positive().optional(), // Breite (Flach, Platte)
  h: z.number().positive().optional(), // Dicke/Höhe (Flach)
  s: z.number().positive().optional(), // Wandstärke (Rohr)
  sw: z.number().positive().optional(), // Schlüsselweite (Sechskant)
  t: z.number().positive().optional(), // Dicke (Platte)
  l: z.number().positive().optional(), // Länge (Platte)
});
export type Dims = z.infer<typeof DimsSchema>;

export const IssueSchema = z.object({
  field: z.string(),
  message: z.string(),
  severity: z.enum(["error", "warning", "info"]),
});
export type Issue = z.infer<typeof IssueSchema>;

/** Eine Bedarfsposition. `null` bedeutet immer: unbekannt / nicht angegeben. */
export const DemandLineSchema = z.object({
  id: z.string().min(1),
  originalText: z.string().default(""),
  gradeId: z.string().nullable().default(null),
  gradeText: z.string().nullable().default(null),
  gradeCandidate: z.boolean().default(false), // nur Kandidat (z. B. aus Handschrift), Bestätigung nötig
  materialNumber: z.string().nullable().default(null),
  group: z.enum(MATERIAL_GROUPS).nullable().default(null),
  shape: z.enum(SHAPES).nullable().default(null),
  dims: DimsSchema.default({}),
  quantity: z.number().positive().nullable().default(null),
  unit: z.enum(UNITS).nullable().default(null),
  pieceLengthMm: z.number().positive().nullable().default(null),
  pieceCount: z.number().int().positive().nullable().default(null),
  lengthRequired: z.enum(LENGTH_REQUIRED).default("UNKNOWN"),
  condition: z.string().nullable().default(null),
  process: z.enum(PROCESSES).nullable().default(null),
  tolerance: z.string().nullable().default(null),
  certificate: z.string().nullable().default(null),
  desiredDate: z.string().nullable().default(null),
  densityOverride: z.number().positive().nullable().default(null),
  recognition: z.enum(RECOGNITION).default("UNCERTAIN"),
  issues: z.array(IssueSchema).default([]),
  notes: z.string().default(""),
});
export type DemandLine = z.infer<typeof DemandLineSchema>;

export function emptyLine(id: string): DemandLine {
  return DemandLineSchema.parse({ id });
}
