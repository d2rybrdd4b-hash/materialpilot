import { gradeById } from "@/domain/material/catalog";
import { dimsLabel } from "@/domain/material/geometry";
import { SHAPE_LABEL, type DemandLine } from "@/domain/material/types";
import { formatMm, formatNum } from "@/domain/money";

export function gradeShort(id: string | null): string {
  const g = gradeById(id);
  if (!g) return "Werkstoff ?";
  return g.name.replace(/\s*\(.*\)$/, "");
}

export function gradeDisplay(id: string | null): string {
  const g = gradeById(id);
  if (!g) return "Werkstoff ?";
  return g.name;
}

export function lineTitle(l: DemandLine): string {
  return `${gradeShort(l.gradeId)}${l.condition ? l.condition : ""} ${l.shape ? SHAPE_LABEL[l.shape] : ""} ${dimsLabel(l.shape, l.dims)}`.replace(/\s+/g, " ").trim();
}

export function qtyLabel(l: DemandLine): string {
  if (l.quantity === null || !l.unit) return "Menge ?";
  if (l.unit === "Stk" && l.pieceLengthMm) return `${l.quantity} × ${formatNum(l.pieceLengthMm / 1000, l.pieceLengthMm % 1000 === 0 ? 0 : 2)} m`;
  if (l.unit === "Stk") return `${l.quantity} Stk`;
  const v = formatNum(l.quantity, l.quantity % 1 === 0 ? 0 : 2);
  if (l.unit === "m" && l.pieceLengthMm) return `${v} m (Einzellänge ${formatMm(l.pieceLengthMm)} mm)`;
  return `${v} ${l.unit}`;
}

export function fmtDateTime(iso: string | null | undefined): string {
  if (!iso) return "–";
  return new Intl.DateTimeFormat("de-DE", { dateStyle: "short", timeStyle: "short" }).format(new Date(iso));
}

export function newId(): string {
  return typeof crypto !== "undefined" && "randomUUID" in crypto ? crypto.randomUUID().slice(0, 8) : Math.random().toString(36).slice(2, 10);
}

/** Dezimaleingabe mit Komma → number | null */
export function toNumber(s: string): number | null {
  const v = s.trim().replace(/\s/g, "").replace(",", ".");
  if (!v) return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
}

export function toDecString(s: string): string | null {
  const n = s.trim().replace(/\s/g, "").replace(",", ".");
  if (!n) return null;
  return /^\d+(\.\d+)?$/.test(n) ? n : null;
}

export function decToInput(s: string | null | undefined): string {
  return s ? s.replace(".", ",") : "";
}

export function downloadText(filename: string, text: string, type = "text/csv;charset=utf-8") {
  const blob = new Blob(["﻿" + text], { type });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
