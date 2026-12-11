"use client";

import { ExternalLink } from "lucide-react";
import type { DemandLine } from "@/domain/material/types";
import type { SupplierTotal } from "@/domain/pricing/supplier";
import type { Supplier } from "@/domain/supplier";
import { MATCH_LABEL, STOCK_LABEL } from "@/domain/offer/types";
import { safeExternalUrl } from "@/domain/links";
import { formatEur, formatNum } from "@/domain/money";
import { Badge, Card } from "../ui";
import { lineTitle, qtyLabel } from "../format";

export function PerPositionView({ lines, totals, suppliers }: { lines: DemandLine[]; totals: SupplierTotal[]; suppliers: Map<string, Supplier> }) {
  return (
    <div className="space-y-4">
      {lines.map((l, i) => {
        const rows = totals
          .map((t) => ({ t, p: t.positions.find((p) => p.line.id === l.id)! }))
          .filter((x) => x.p?.offer)
          .sort((a, b) => (a.p.calc?.total && b.p.calc?.total ? a.p.calc.total.cmp(b.p.calc.total) : a.p.calc?.total ? -1 : b.p.calc?.total ? 1 : 0));
        return (
          <Card key={l.id} aria-label={`Position ${i + 1}`} className="overflow-hidden">
            <header className="border-b border-line px-4 py-2.5">
              <h3 className="text-base">
                {i + 1}. {lineTitle(l)} <span className="font-normal text-muted">· {qtyLabel(l)}</span>
              </h3>
            </header>
            {rows.length === 0 ? (
              <p className="px-4 py-3 text-sm text-muted">Kein bepreistes Angebot.</p>
            ) : (
              <ul className="divide-y divide-line">
                {rows.map(({ t, p }) => {
                  const s = suppliers.get(t.supplierId);
                  const link = safeExternalUrl(p.offer?.url);
                  return (
                    <li key={t.supplierId} className="flex flex-wrap items-start justify-between gap-2 px-4 py-2.5 text-sm">
                      <div className="min-w-0">
                        <p className="font-medium">
                          {s?.name ?? t.supplierId}
                          {s?.isReference && <Badge tone="petrol" className="ml-1">Referenz</Badge>}
                          {s?.isDemo && <Badge tone="demo" className="ml-1">Demo</Badge>}
                        </p>
                        <p className="num text-xs text-muted">
                          {p.calc?.eurPerKg ? `${formatNum(p.calc.eurPerKg, 2)} €/kg` : "– €/kg"} · {p.calc?.eurPerM ? `${formatNum(p.calc.eurPerM, 2)} €/m` : "– €/m"} · {STOCK_LABEL[p.offer!.stockStatus]}
                          {p.match && p.match.status !== "EXACT" && ` · ${MATCH_LABEL[p.match.status]}`}
                        </p>
                        {link && (
                          <a href={link.href} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-xs text-petrol-dark underline">
                            {link.host} <ExternalLink size={11} aria-hidden />
                          </a>
                        )}
                      </div>
                      <span className="num font-semibold">{p.calc?.total ? formatEur(p.calc.total) : "unvollständig"}</span>
                    </li>
                  );
                })}
              </ul>
            )}
          </Card>
        );
      })}
    </div>
  );
}

export function TableView({ lines, totals, suppliers }: { lines: DemandLine[]; totals: SupplierTotal[]; suppliers: Map<string, Supplier> }) {
  return (
    <Card className="overflow-x-auto" aria-label="Vergleichstabelle">
      <table className="num w-full min-w-[640px] text-sm">
        <caption className="sr-only">Positionspreise je Lieferant (netto)</caption>
        <thead>
          <tr className="border-b border-line text-left text-xs uppercase tracking-wide text-muted">
            <th scope="col" className="px-3 py-2">Lieferant</th>
            {lines.map((l, i) => (
              <th key={l.id} scope="col" className="px-3 py-2 text-right" title={lineTitle(l)}>
                Pos. {i + 1}
              </th>
            ))}
            <th scope="col" className="px-3 py-2 text-right">Material</th>
            <th scope="col" className="px-3 py-2 text-right">Fracht</th>
            <th scope="col" className="px-3 py-2 text-right">Gesamt</th>
          </tr>
        </thead>
        <tbody>
          {totals.map((t) => (
            <tr key={t.supplierId} className="border-b border-line last:border-0">
              <th scope="row" className="px-3 py-2 text-left font-medium">
                {suppliers.get(t.supplierId)?.name ?? t.supplierId}
              </th>
              {t.positions.map((p) => (
                <td key={p.line.id} className="px-3 py-2 text-right">
                  {!p.offer ? "–" : p.match?.status === "MISMATCH" ? <span className="text-err">passt nicht</span> : p.calc?.total ? formatEur(p.calc.total) : <span className="text-warn">offen</span>}
                </td>
              ))}
              <td className="px-3 py-2 text-right">{t.offeredCount ? (t.materialComplete ? formatEur(t.materialSum) : "offen") : "–"}</td>
              <td className="px-3 py-2 text-right">{t.offeredCount ? (t.freight.status === "CONFIRMED" ? formatEur(t.freight.confirmed) : "unbekannt") : "–"}</td>
              <td className="px-3 py-2 text-right font-semibold">{t.total ? formatEur(t.total) : t.offeredCount ? "unvollst." : "–"}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </Card>
  );
}
