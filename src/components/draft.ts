import { z } from "zod";
import { DemandLineSchema, type DemandLine } from "@/domain/material/types";

/** Lokaler Entwurf der Sammelbestellung (nur im Browser, bis zum Vergleich). */
const KEY = "mp-draft-lines-v1";

export function loadDraft(): DemandLine[] {
  if (typeof window === "undefined") return [];
  try {
    const parsed = z.array(DemandLineSchema).safeParse(JSON.parse(localStorage.getItem(KEY) ?? "[]"));
    return parsed.success ? parsed.data : [];
  } catch {
    return [];
  }
}

export function saveDraft(lines: DemandLine[]) {
  localStorage.setItem(KEY, JSON.stringify(lines));
}

export function appendDraft(line: DemandLine) {
  saveDraft([...loadDraft(), line]);
}

export function clearDraft() {
  localStorage.removeItem(KEY);
}
