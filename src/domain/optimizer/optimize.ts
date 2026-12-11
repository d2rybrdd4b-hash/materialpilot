import { ZERO, type Dec, parseDec } from "../money";
import type { DemandLine } from "../material/types";
import type { SupplierQuote } from "../offer/types";
import type { SupplierTotal } from "../pricing/supplier";

export type OptimizeMode = "CONFIRMED" | "SCENARIO";

export interface Plan {
  suppliers: string[];
  assignment: Record<string, string>; // lineId → supplierId
  material: Dec;
  fixed: Dec; // Fracht, Verpackung, Zuschläge (nur bekannte Werte)
  total: Dec;
  missing: string[]; // fehlende Angaben (Szenario)
}

export interface OptimizeResult {
  mode: OptimizeMode;
  exact: boolean;
  method: string;
  evaluated: number;
  reference: Plan | null; // alles beim Referenzlieferanten (EHG), falls vollständig möglich
  bestSingle: Plan | null;
  bestSplit: Plan | null; // 2–3 Lieferanten, nur wenn günstiger als bestSingle
  best: Plan | null;
  singles: Plan[];
  uncoverable: string[]; // lineIds ohne geeignetes Angebot
  excludedNotes: string[];
  savingsVsReference: { abs: Dec; pct: Dec } | null;
}

export interface OptimizeOptions {
  mode: OptimizeMode;
  referenceId?: string;
  maxSuppliers?: number;
  exactMaxPositions?: number;
  exactMaxSuppliers?: number;
  nodeBudget?: number;
  timeLimitMs?: number;
}

interface Cand {
  supplierId: string;
  cost: Dec;
}
interface SupInfo {
  fixed: Dec;
  missing: string[];
  feasible: boolean;
  mov: Dec | null;
  movSurcharge: Dec | null;
}

function supplierInfo(t: SupplierTotal, quote: SupplierQuote | null, mode: OptimizeMode): SupInfo {
  const missing: string[] = [];
  let feasible = true;
  let fixed = (t.packaging ?? ZERO).plus(t.surcharges);
  if (t.freight.status === "CONFIRMED") fixed = fixed.plus(t.freight.confirmed!);
  else if (mode === "CONFIRMED") feasible = false;
  else if (t.freight.status === "SCENARIO" && t.freight.scenario) {
    fixed = fixed.plus(t.freight.scenario);
    missing.push(`${t.supplierId}: Fracht nur geschätzt`);
  } else missing.push(`${t.supplierId}: Fracht unbekannt (nicht enthalten)`);
  if (quote?.deliversToDestination !== "CONFIRMED") {
    if (mode === "CONFIRMED") feasible = false;
    else missing.push(`${t.supplierId}: Lieferung an Lieferort nicht bestätigt`);
  }
  return {
    fixed, missing, feasible,
    mov: quote ? parseDec(quote.minOrderValue) : null,
    movSurcharge: quote ? parseDec(quote.minOrderSurcharge) : null,
  };
}

function eligible(t: SupplierTotal, lineId: string, mode: OptimizeMode): Dec | null {
  const p = t.positions.find((x) => x.line.id === lineId);
  if (!p?.offer || !p.calc || !p.match) return null;
  if (p.match.status !== "EXACT" || !p.calc.complete || !p.calc.total) return null;
  if (mode === "CONFIRMED" && (!p.calc.takeoffConfirmed || !p.calc.stockConfirmed)) return null;
  return p.calc.total;
}

function evaluate(
  assignment: Record<string, string>,
  candCost: Map<string, Dec>,
  infos: Map<string, SupInfo>,
  mode: OptimizeMode,
): Plan | null {
  const perSup = new Map<string, Dec>();
  let material = ZERO;
  for (const [lineId, sid] of Object.entries(assignment)) {
    const c = candCost.get(`${sid}|${lineId}`)!;
    material = material.plus(c);
    perSup.set(sid, (perSup.get(sid) ?? ZERO).plus(c));
  }
  let fixed = ZERO;
  const missing: string[] = [];
  for (const [sid, sum] of perSup) {
    const info = infos.get(sid)!;
    if (!info.feasible) return null;
    fixed = fixed.plus(info.fixed);
    missing.push(...info.missing);
    if (info.mov && sum.lt(info.mov)) {
      if (info.movSurcharge) fixed = fixed.plus(info.movSurcharge);
      else if (mode === "CONFIRMED") return null;
      else missing.push(`${sid}: Mindestbestellwert nicht erreicht, Regel unbekannt`);
    }
  }
  return { suppliers: [...perSup.keys()], assignment, material, fixed, total: material.plus(fixed), missing };
}

export function optimize(
  lines: DemandLine[],
  totals: SupplierTotal[],
  quotes: Map<string, SupplierQuote>,
  opts: OptimizeOptions,
): OptimizeResult {
  const mode = opts.mode;
  const maxK = opts.maxSuppliers ?? 3;
  const infos = new Map<string, SupInfo>();
  const candCost = new Map<string, Dec>();
  const cands: Cand[][] = [];
  const excludedNotes: string[] = [];
  for (const t of totals) infos.set(t.supplierId, supplierInfo(t, quotes.get(t.supplierId) ?? null, mode));

  for (const line of lines) {
    const list: Cand[] = [];
    for (const t of totals) {
      const info = infos.get(t.supplierId)!;
      const cost = eligible(t, line.id, mode);
      const p = t.positions.find((x) => x.line.id === line.id);
      if (cost && info.feasible) {
        list.push({ supplierId: t.supplierId, cost });
        candCost.set(`${t.supplierId}|${line.id}`, cost);
      } else if (p?.offer && p.match && p.match.status !== "EXACT" && p.match.status !== "MISMATCH") {
        excludedNotes.push(`${t.supplierId} / ${line.originalText || line.id}: ${p.match.reasons.join("; ")}`);
      }
    }
    list.sort((a, b) => a.cost.cmp(b.cost));
    cands.push(list);
  }
  const uncoverable = lines.filter((_, i) => cands[i]!.length === 0).map((l) => l.id);

  // Einzellieferanten-Lösungen
  const singles: Plan[] = [];
  for (const t of totals) {
    if (!lines.every((l) => candCost.has(`${t.supplierId}|${l.id}`))) continue;
    const assignment = Object.fromEntries(lines.map((l) => [l.id, t.supplierId]));
    const plan = evaluate(assignment, candCost, infos, mode);
    if (plan) singles.push(plan);
  }
  singles.sort((a, b) => a.total.cmp(b.total));
  const reference = opts.referenceId ? singles.find((p) => p.suppliers[0] === opts.referenceId) ?? null : null;
  const bestSingle = singles[0] ?? null;

  let exact = true;
  let method = "";
  let evaluated = 0;
  const bestByK: Array<Plan | null> = new Array(maxK + 1).fill(null);

  if (uncoverable.length === 0 && lines.length > 0) {
    const nSup = new Set([...candCost.keys()].map((k) => k.split("|")[0])).size;
    const canExact = lines.length <= (opts.exactMaxPositions ?? 8) && nSup <= (opts.exactMaxSuppliers ?? 8);
    const budget = opts.nodeBudget ?? 400_000;
    const deadline = Date.now() + (opts.timeLimitMs ?? 1500);
    let aborted = false;

    if (canExact) {
      method = "Exakte Enumeration mit Pruning";
      const order = lines.map((l, i) => ({ l, c: cands[i]! })).sort((a, b) => a.c.length - b.c.length);
      const minRem: Dec[] = new Array(order.length + 1).fill(ZERO);
      for (let i = order.length - 1; i >= 0; i--) minRem[i] = minRem[i + 1]!.plus(order[i]!.c[0]!.cost);
      const assignment: Record<string, string> = {};
      const used = new Map<string, number>();
      const boundFor = (k: number): Dec | null => {
        let b: Dec | null = ZERO;
        for (let j = k; j <= maxK; j++) {
          const p = bestByK[j];
          if (!p) return null;
          if (b === null || p.total.gt(b)) b = p.total;
        }
        return b;
      };
      const dfs = (i: number, partial: Dec) => {
        if (aborted) return;
        evaluated++;
        if (evaluated > budget || (evaluated % 2048 === 0 && Date.now() > deadline)) {
          aborted = true;
          return;
        }
        let fixedLb = ZERO;
        for (const sid of used.keys()) fixedLb = fixedLb.plus(infos.get(sid)!.fixed);
        const lb = partial.plus(minRem[i]!).plus(fixedLb);
        const bound = boundFor(Math.max(1, used.size));
        if (bound && lb.gte(bound)) return;
        if (i === order.length) {
          const plan = evaluate({ ...assignment }, candCost, infos, mode);
          if (plan) {
            const k = plan.suppliers.length;
            if (!bestByK[k] || plan.total.lt(bestByK[k]!.total)) bestByK[k] = plan;
          }
          return;
        }
        const { l, c } = order[i]!;
        for (const cand of c) {
          const isNew = !used.has(cand.supplierId);
          if (isNew && used.size >= maxK) continue;
          assignment[l.id] = cand.supplierId;
          used.set(cand.supplierId, (used.get(cand.supplierId) ?? 0) + 1);
          dfs(i + 1, partial.plus(cand.cost));
          const n = used.get(cand.supplierId)! - 1;
          if (n === 0) used.delete(cand.supplierId);
          else used.set(cand.supplierId, n);
          delete assignment[l.id];
        }
      };
      dfs(0, ZERO);
      if (aborted) {
        exact = false;
        bestByK.fill(null);
        method = "Laufzeitlimit erreicht – Heuristik";
      }
    } else {
      exact = false;
      method = `Heuristik (mehr als ${opts.exactMaxPositions ?? 8} Positionen oder ${opts.exactMaxSuppliers ?? 8} Anbieter)`;
    }

    if (!exact) {
      // Heuristik: alle Lieferantenkombinationen bis maxK, je Position günstigster Anbieter der Kombination.
      const sids = [...new Set([...candCost.keys()].map((k) => k.split("|")[0]!))];
      const combos: string[][] = [];
      const rec = (start: number, acc: string[]) => {
        if (acc.length > 0) combos.push([...acc]);
        if (acc.length === maxK || combos.length > 20_000) return;
        for (let i = start; i < sids.length; i++) rec(i + 1, [...acc, sids[i]!]);
      };
      rec(0, []);
      for (const combo of combos) {
        evaluated++;
        const assignment: Record<string, string> = {};
        let ok = true;
        for (let i = 0; i < lines.length; i++) {
          const best = cands[i]!.find((c) => combo.includes(c.supplierId));
          if (!best) {
            ok = false;
            break;
          }
          assignment[lines[i]!.id] = best.supplierId;
        }
        if (!ok) continue;
        const plan = evaluate(assignment, candCost, infos, mode);
        if (!plan) continue;
        const k = plan.suppliers.length;
        if (!bestByK[k] || plan.total.lt(bestByK[k]!.total)) bestByK[k] = plan;
      }
    }
  }

  const splitCands = bestByK.slice(2).filter((p): p is Plan => p !== null).sort((a, b) => a.total.cmp(b.total));
  const bestSplitRaw = splitCands[0] ?? null;
  const bestSplit = bestSplitRaw && (!bestSingle || bestSplitRaw.total.lt(bestSingle.total)) ? bestSplitRaw : null;
  const best = [bestSingle, bestSplit, bestByK[1]].filter((p): p is Plan => p !== null).sort((a, b) => a.total.cmp(b.total))[0] ?? null;

  let savingsVsReference: OptimizeResult["savingsVsReference"] = null;
  if (reference && best && reference !== best && reference.missing.length === 0 && best.missing.length === 0 && reference.total.gt(0)) {
    const abs = reference.total.minus(best.total);
    if (abs.gt(0)) savingsVsReference = { abs, pct: abs.div(reference.total).times(100) };
  }

  return {
    mode, exact, method: method || "–", evaluated, reference, bestSingle, bestSplit, best, singles, uncoverable,
    excludedNotes: [...new Set(excludedNotes)], savingsVsReference,
  };
}

