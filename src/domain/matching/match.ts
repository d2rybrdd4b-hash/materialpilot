import { gradeById } from "../material/catalog";
import { REQUIRED_DIMS, DIM_LABEL } from "../material/geometry";
import { PROCESS_LABEL, SHAPE_LABEL, type DemandLine } from "../material/types";
import type { MatchStatus, OfferedSpec } from "../offer/types";

export interface MatchResult {
  status: MatchStatus;
  reasons: string[];
}

const RANK: Record<MatchStatus, number> = { EXACT: 0, POSSIBLE: 1, UNKNOWN: 2, MISMATCH: 3 };
function worst(a: MatchStatus, b: MatchStatus): MatchStatus {
  return RANK[a] >= RANK[b] ? a : b;
}

const norm = (s: string | null) => (s ?? "").replace(/\s/g, "").toUpperCase();

/**
 * Deterministischer technischer Abgleich Bedarf ↔ Angebot.
 * Keine stillen Substitutionen: abweichende Güte = MISMATCH; fehlendes Pflichtmerkmal = UNKNOWN.
 */
export function matchOffer(line: DemandLine, offered: OfferedSpec): MatchResult {
  let status: MatchStatus = "EXACT";
  const reasons: string[] = [];
  const set = (s: MatchStatus, reason: string) => {
    status = worst(status, s);
    reasons.push(reason);
  };

  // Werkstoff
  if (!line.gradeId) set("UNKNOWN", "Bedarf ohne eindeutigen Werkstoff");
  else if (!offered.gradeId) set("UNKNOWN", "Werkstoff im Angebot nicht angegeben");
  else if (offered.gradeId !== line.gradeId) {
    const g = gradeById(line.gradeId);
    const o = gradeById(offered.gradeId);
    if (g?.notInterchangeableWith?.includes(offered.gradeId)) {
      set("MISMATCH", `${o?.name ?? offered.gradeId} ist nicht ${g.name} – nicht austauschbar`);
    } else if (
      (line.gradeId === "EN-GJL-250" && offered.gradeId === "EN-GJL-250C") ||
      (line.gradeId === "EN-GJL-250C" && offered.gradeId === "EN-GJL-250")
    ) {
      set("POSSIBLE", "Grauguss GG25: Strangguss- vs. Standardausführung – Eignung prüfen");
    } else {
      set("MISMATCH", `Werkstoff abweichend: angeboten ${o?.name ?? offered.gradeId}, gefordert ${g?.name ?? line.gradeId}`);
    }
  }
  if (line.gradeCandidate) set("POSSIBLE", "Geforderter Werkstoff ist nur ein unbestätigter Vorschlag");

  // Form und Maße
  if (!line.shape) set("UNKNOWN", "Bedarf ohne Form");
  else if (!offered.shape) set("UNKNOWN", "Form im Angebot nicht angegeben");
  else if (offered.shape !== line.shape) set("MISMATCH", `Form abweichend: ${SHAPE_LABEL[offered.shape]} statt ${SHAPE_LABEL[line.shape]}`);
  else {
    for (const k of REQUIRED_DIMS[line.shape]) {
      const want = line.dims[k];
      const got = offered.dims[k];
      if (want === undefined) continue;
      if (got === undefined) set("UNKNOWN", `${DIM_LABEL[k]} im Angebot nicht angegeben`);
      else if (Math.abs(want - got) > 0.001) set("MISMATCH", `${DIM_LABEL[k]} abweichend: ${got} mm statt ${want} mm`);
    }
  }

  // Lieferzustand
  if (line.condition) {
    if (!offered.condition) set("UNKNOWN", `Lieferzustand ${line.condition} nicht bestätigt`);
    else if (norm(offered.condition) !== norm(line.condition)) set("MISMATCH", `Lieferzustand ${offered.condition} statt ${line.condition}`);
  }
  // Toleranz
  if (line.tolerance) {
    if (!offered.tolerance) set("UNKNOWN", `Toleranz ${line.tolerance} nicht bestätigt`);
    else if (norm(offered.tolerance) !== norm(line.tolerance)) set("MISMATCH", `Toleranz ${offered.tolerance} statt ${line.tolerance}`);
  }
  // Herstellungsverfahren
  if (line.process) {
    if (!offered.process) set("UNKNOWN", `Verfahren „${PROCESS_LABEL[line.process]}“ nicht bestätigt`);
    else if (offered.process !== line.process) {
      set("POSSIBLE", `Verfahren ${PROCESS_LABEL[offered.process]} statt ${PROCESS_LABEL[line.process]} – technische Eignung prüfen`);
    }
  }
  // Zeugnis
  if (line.certificate) {
    if (!offered.certificate) set("UNKNOWN", `Zeugnis ${line.certificate} nicht bestätigt`);
    else if (offered.certificate !== line.certificate) {
      // 3.2 erfüllt 3.1-Anforderungen; umgekehrt nicht
      const ok = line.certificate === "3.1" && offered.certificate === "3.2";
      if (!ok) set("MISMATCH", `Zeugnis ${offered.certificate} statt ${line.certificate}`);
    }
  }
  return { status, reasons };
}

/** Übernimmt die Bedarfsmerkmale als angebotene Merkmale (wenn der Nutzer exakte Übereinstimmung bestätigt). */
export function specFromLine(line: DemandLine): OfferedSpec {
  return {
    gradeId: line.gradeId,
    gradeText: line.gradeText,
    group: line.group,
    shape: line.shape,
    dims: { ...line.dims },
    condition: line.condition,
    process: line.process,
    tolerance: line.tolerance,
    certificate: line.certificate,
  };
}
