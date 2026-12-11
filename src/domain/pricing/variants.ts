import type { DemandLine } from "../material/types";
import { demandMeasures } from "../material/validate";
import { formatNum } from "../money";

/**
 * Bei unbekannter Einzellänge: alternative Lesarten des Bedarfs (alle unbestätigt).
 * a) Teilstücke zulässig (Gesamtlänge), b) eine durchgehende Länge.
 */
export function lengthVariants(line: DemandLine): Array<{ key: string; label: string; line: DemandLine }> {
  if (line.shape === "PLATE" || line.pieceLengthMm || line.lengthRequired === "YES") return [];
  const m = demandMeasures(line);
  if (!m.totalM || m.totalM.lte(0)) return [];
  const totalMm = m.totalM.times(1000).toDecimalPlaces(0).toNumber();
  return [
    { key: "split", label: `Teilstücke zulässig (gesamt ${formatNum(m.totalM, 2)} m)`, line: { ...line, lengthRequired: "NO" } },
    {
      key: "single",
      label: `eine durchgehende Länge à ${formatNum(m.totalM, 2)} m`,
      line: { ...line, unit: "Stk", quantity: 1, pieceCount: 1, pieceLengthMm: totalMm, lengthRequired: "YES" },
    },
  ];
}
