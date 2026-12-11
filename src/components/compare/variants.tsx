"use client";

import type { OptimizeResult, Plan } from "@/domain/optimizer/optimize";
import type { DemandLine } from "@/domain/material/types";
import type { Supplier } from "@/domain/supplier";
import { formatEur, formatNum } from "@/domain/money";
import { Badge, Card, Notice } from "../ui";
import { lineTitle } from "../format";

function PlanCard({ title, plan, why, lines, names, savings, scenario }: {
  title: string;
  plan: Plan;
  why: string;
  lines: DemandLine[];
  names: Map<string, string>;
  savings?: OptimizeResult["savingsVsReference"];
  scenario: boolean;
}) {
  return (
    <div className="rounded-md border border-line bg-white p-3 print-break" data-testid="variant">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <p className="font-semibold">{title}</p>
          <p className="text-xs text-muted">{why}</p>
        </div>
        <div className="text-right">
          <p className="num text-lg font-semibold">{scenario && plan.missing.length ? "≥ " : ""}{formatEur(plan.total)}</p>
          <p className="text-xs text-muted">{plan.suppliers.length} Lieferant(en)</p>
        </div>
      </div>
      <ul className="mt-2 space-y-0.5 text-sm">
        {lines.map((l) => (
          <li key={l.id} className="flex justify-between gap-2">
            <span className="truncate">{lineTitle(l)}</span>
            <span className="shrink-0 text-muted">{names.get(plan.assignment[l.id] ?? "") ?? "–"}</span>
          </li>
        ))}
      </ul>
      <p className="num mt-2 text-xs text-muted">
        Material {formatEur(plan.material)} · Fracht/Zuschläge {formatEur(plan.fixed)}
      </p>
      {savings && (
        <p className="mt-1 text-sm font-medium text-ok">
          Ersparnis ggü. EHG-Referenz: {formatEur(savings.abs)} ({formatNum(savings.pct, 1)} %) bei gleicher Bedarfserfüllung
        </p>
      )}
      {plan.missing.length > 0 && (
        <ul className="mt-2 space-y-0.5 text-xs text-warn">
          {[...new Set(plan.missing)].map((m, i) => (
            <li key={i}>Offen: {m.replace(/^([^:\s]+):/, (_, id: string) => `${names.get(id) ?? id}:`)}</li>
          ))}
        </ul>
      )}
    </div>
  );
}

function Section({ r, lines, names, title, scenario }: { r: OptimizeResult; lines: DemandLine[]; names: Map<string, string>; title: string; scenario: boolean }) {
  const plans: Array<{ key: string; title: string; why: string; plan: Plan; savings?: OptimizeResult["savingsVsReference"] }> = [];
  if (r.reference) plans.push({ key: "ref", title: "Komplett bei EHG (Referenz)", why: "Alle Positionen beim Referenzlieferanten", plan: r.reference });
  if (r.bestSingle && r.bestSingle !== r.reference) {
    plans.push({ key: "single", title: `Günstigster Einzellieferant: ${names.get(r.bestSingle.suppliers[0]!)}`, why: "Ein Lieferant, eine Fracht, geringster Aufwand", plan: r.bestSingle, savings: r.best === r.bestSingle ? r.savingsVsReference : null });
  }
  if (r.bestSplit) {
    plans.push({ key: "split", title: `Aufteilung auf ${r.bestSplit.suppliers.length} Lieferanten`, why: "Günstigste Kombination inkl. mehrfacher Fracht", plan: r.bestSplit, savings: r.best === r.bestSplit ? r.savingsVsReference : null });
  }
  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center gap-2">
        <h3 className="text-sm font-semibold">{title}</h3>
        {r.evaluated > 0 && (
          <>
            <Badge tone={r.exact ? "ok" : "warn"}>{r.exact ? "exakt berechnet" : "Heuristik – keine Optimalitätsgarantie"}</Badge>
            <span className="text-xs text-muted">{r.method} · {r.evaluated} Kombinationen geprüft</span>
          </>
        )}
      </div>
      {plans.length === 0 ? (
        <Notice tone="warn">
          {r.uncoverable.length > 0
            ? `Keine ${scenario ? "" : "gesicherte "}Komplettlösung: für ${r.uncoverable.length} Position(en) fehlt ein ${scenario ? "technisch passendes, vollständig bepreistes" : "passendes Angebot mit bestätigter Menge, Fracht und Lieferung"}: ${lines.filter((l) => r.uncoverable.includes(l.id)).map(lineTitle).join(", ")}.`
            : `Keine ${scenario ? "" : "gesicherte "}Komplettlösung möglich (Fracht, Lieferung oder Mindestbestellwert unbestätigt).`}
        </Notice>
      ) : (
        <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
          {plans.map((p) => (
            <PlanCard key={p.key} title={p.title} why={p.why} plan={p.plan} lines={lines} names={names} savings={p.savings} scenario={scenario} />
          ))}
        </div>
      )}
      {r.excludedNotes.length > 0 && (
        <details className="text-xs text-muted">
          <summary className="cursor-pointer">{r.excludedNotes.length} Angebot(e) wegen unbestätigter Merkmale ausgeschlossen</summary>
          <ul className="mt-1 list-disc pl-4">{r.excludedNotes.map((n, i) => <li key={i}>{n}</li>)}</ul>
        </details>
      )}
    </div>
  );
}

function planKey(p: Plan | null): string {
  return p ? `${p.suppliers.join("+")}:${p.total.toFixed(2)}:${p.missing.length}` : "-";
}

/** Szenario-Sektion nur zeigen, wenn sie tatsächlich etwas anderes aussagt als die gesicherte Rangfolge. */
function sameResult(a: OptimizeResult, b: OptimizeResult): boolean {
  return a.best !== null && planKey(a.reference) === planKey(b.reference) && planKey(a.bestSingle) === planKey(b.bestSingle) && planKey(a.bestSplit) === planKey(b.bestSplit);
}

export function Variants({ confirmed, scenario, lines, suppliers }: { confirmed: OptimizeResult; scenario: OptimizeResult; lines: DemandLine[]; suppliers: Supplier[] }) {
  const names = new Map(suppliers.map((s) => [s.id, s.name]));
  return (
    <Card className="space-y-5 p-4" aria-label="Beschaffungsvarianten">
      <div>
        <h2 className="text-lg">Beschaffungsvarianten</h2>
        <p className="text-sm text-muted">
          Gesichert = technisch exakt passend, Menge bestätigt, alle Kosten inkl. Fracht bekannt, Lieferung bestätigt. Jede Position wird genau einem Händler zugeordnet. Einsparungen nur bei gleicher Bedarfserfüllung.
        </p>
      </div>
      <Section r={confirmed} lines={lines} names={names} title="Gesicherte Rangfolge" scenario={false} />
      {sameResult(confirmed, scenario) ? (
        <p className="text-xs text-muted">Szenarien mit unvollständigen Daten ergeben keine abweichende Variante – alle berücksichtigten Angebote sind gesichert.</p>
      ) : (
        <Section r={scenario} lines={lines} names={names} title="Szenarien (unvollständige Daten, nur zur Orientierung)" scenario />
      )}
    </Card>
  );
}
