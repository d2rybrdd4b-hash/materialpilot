"use client";

import { useState } from "react";
import { ChevronDown, ChevronRight, ExternalLink, Pencil, Plus, Truck } from "lucide-react";
import type { Supplier } from "@/domain/supplier";
import { countryLabel, ADAPTER_STATUS_LABEL } from "@/domain/supplier";
import type { SupplierTotal, PositionEntry } from "@/domain/pricing/supplier";
import { MATCH_LABEL, SOURCE_LABEL, STOCK_LABEL, URL_QUALITY_LABEL, FREIGHT_LABEL, type DataMode, type SupplierQuote } from "@/domain/offer/types";
import { safeExternalUrl } from "@/domain/links";
import { formatEur, formatNum, ZERO } from "@/domain/money";
import { calcPosition } from "@/domain/pricing/position";
import { lengthVariants } from "@/domain/pricing/variants";
import { RESULT_LABEL, type AdapterResult } from "@/server/adapters/types";
import { Badge, Button, Card, cx, type Tone } from "../ui";
import { fmtDateTime, gradeShort, lineTitle, qtyLabel } from "../format";
import { dimsLabel } from "@/domain/material/geometry";
import { SHAPE_LABEL } from "@/domain/material/types";

export interface CardProps {
  supplier: Supplier;
  total: SupplierTotal;
  quote: SupplierQuote | null;
  result: AdapterResult | null;
  mode: DataMode;
  isBest: boolean;
  staleAfterMinutes: number;
  now: number;
  onEditOffer?: (lineId: string) => void;
  onEditQuote?: () => void;
}

const STATUS_BADGE: Record<SupplierTotal["status"], { tone: Tone; label: string }> = {
  COMPLETE: { tone: "ok", label: "vollständig bepreist" },
  PARTIAL: { tone: "info", label: "Teilangebot" },
  INCOMPLETE: { tone: "warn", label: "Angaben fehlen" },
  NO_OFFERS: { tone: "neutral", label: "keine Angebote" },
};

function stockTone(s: string): Tone {
  return s === "QTY_CONFIRMED" ? "ok" : s === "UNAVAILABLE" ? "err" : s === "UNKNOWN" ? "neutral" : "warn";
}

function MaterialLink({ entry }: { entry: PositionEntry }) {
  const label = `${gradeShort(entry.offer?.offered.gradeId ?? entry.line.gradeId)} ${dimsLabel(entry.line.shape, entry.offer?.offered.dims ?? entry.line.dims)}`;
  const safe = safeExternalUrl(entry.offer?.url);
  if (!safe) return <span className="font-medium">{label}</span>;
  const q = entry.offer?.urlQuality ? URL_QUALITY_LABEL[entry.offer.urlQuality] : "Link";
  return (
    <a href={safe.href} target="_blank" rel="noopener noreferrer" className="font-medium text-petrol-dark underline decoration-petrol/40 underline-offset-2 hover:decoration-petrol" onClick={(e) => e.stopPropagation()}>
      {label}
      <span className="ml-1 inline-flex items-center gap-0.5 whitespace-nowrap text-xs font-normal text-muted">
        [{q} <ExternalLink size={11} aria-hidden />]
        <span className="sr-only"> öffnet {safe.host} in neuem Tab</span>
      </span>
    </a>
  );
}

function PositionRow({ entry, mode, onEdit }: { entry: PositionEntry; mode: DataMode; onEdit?: () => void }) {
  const [open, setOpen] = useState(false);
  const { line, offer, calc, match } = entry;
  if (!offer || !calc) {
    return (
      <li className="flex items-center justify-between gap-3 px-4 py-2.5 text-sm" data-testid="position-missing">
        <span className="min-w-0">
          <span className="font-medium">{lineTitle(line)}</span>
          <span className="block text-xs text-muted">kein bepreistes Angebot</span>
        </span>
        {onEdit && (
          <Button size="sm" variant="ghost" onClick={onEdit} aria-label={`Angebot für ${lineTitle(line)} erfassen`}>
            <Plus size={14} aria-hidden /> Angebot
          </Button>
        )}
      </li>
    );
  }
  const variants = lengthVariants(line);
  const showMatch = match && match.status !== "EXACT";
  const safe = safeExternalUrl(offer.url);
  return (
    <li className="print-break" data-testid="position-row">
      <div className="flex items-start gap-2 px-4 py-2.5">
        <button
          type="button"
          onClick={() => setOpen(!open)}
          aria-expanded={open}
          aria-label={`Details zu ${lineTitle(line)}`}
          className="mt-0.5 rounded p-0.5 text-muted hover:bg-paper no-print"
        >
          {open ? <ChevronDown size={16} aria-hidden /> : <ChevronRight size={16} aria-hidden />}
        </button>
        <div className="min-w-0 flex-1">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0 text-sm">
              <MaterialLink entry={entry} />
              {offer.offered.condition && <span className="ml-1 text-xs text-muted">{offer.offered.condition}</span>}
            </div>
            <span className={cx("num shrink-0 text-right text-sm font-semibold", calc.total ? "text-graphite" : "text-warn")}>
              {calc.total ? formatEur(calc.total) : calc.feasible ? "unvollständig" : "nicht erfüllbar"}
            </span>
          </div>
          <p className="num mt-0.5 flex flex-wrap gap-x-2 gap-y-0.5 text-xs text-muted">
            <span>{qtyLabel(line)}</span>
            {calc.billableM && calc.overM && calc.overM.gt(0) && <span>· abgerechnet {formatNum(calc.billableM, 2)} m (+{formatNum(calc.overM, 2)} m Übermenge)</span>}
            {calc.eurPerKg && <span>· {formatNum(calc.eurPerKg, 2)} €/kg</span>}
            {calc.eurPerM && <span>· {formatNum(calc.eurPerM, 2)} €/m</span>}
            {calc.weightBasis === "BILLING" && <span>· Händlergewicht</span>}
          </p>
          <div className="mt-1 flex flex-wrap gap-1">
            {mode === "DEMO" && <Badge tone="demo">Demo</Badge>}
            <Badge tone={stockTone(offer.stockStatus)}>{STOCK_LABEL[offer.stockStatus]}</Badge>
            {offer.leadTimeDays !== null && <Badge tone="neutral">Lieferzeit {offer.leadTimeDays} Tage</Badge>}
            {offer.shipReadiness && offer.leadTimeDays === null && <Badge tone="neutral">{offer.shipReadiness}</Badge>}
            {showMatch && <Badge tone={match.status === "MISMATCH" ? "err" : "warn"}>{MATCH_LABEL[match.status]}</Badge>}
            {!calc.takeoffConfirmed && <Badge tone="warn">Abnahme unbestätigt</Badge>}
          </div>
        </div>
      </div>
      {open && (
        <div className="mx-4 mb-3 space-y-3 rounded-md border border-line bg-paper/60 p-3 text-xs">
          {showMatch && (
            <div>
              <p className="font-semibold">Technischer Abgleich: {MATCH_LABEL[match.status]}</p>
              <ul className="list-disc pl-4">
                {match.reasons.map((r, i) => (
                  <li key={i}>{r}</li>
                ))}
              </ul>
            </div>
          )}
          <div>
            <p className="font-semibold">Berechnungsweg</p>
            <ol className="num list-decimal space-y-0.5 pl-4">
              {calc.steps.map((s, i) => (
                <li key={i}>{s}</li>
              ))}
            </ol>
          </div>
          {calc.issues.length > 0 && (
            <ul className="space-y-0.5">
              {calc.issues.map((i, k) => (
                <li key={k} className={i.severity === "error" ? "text-err" : "text-warn"}>
                  {i.severity === "error" ? "Offen: " : "Hinweis: "}
                  {i.message}
                </li>
              ))}
            </ul>
          )}
          {variants.length > 0 && (
            <div>
              <p className="font-semibold">Varianten bei unbekannter Einzellänge (unbestätigt)</p>
              <ul className="space-y-0.5">
                {variants.map((v) => {
                  const c = calcPosition(v.line, offer);
                  return (
                    <li key={v.key} className="num">
                      {v.label}: {c.total ? formatEur(c.total) : c.feasible ? "nicht bestimmbar" : "nicht erfüllbar"}
                    </li>
                  );
                })}
              </ul>
            </div>
          )}
          <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-0.5">
            <dt className="text-muted">Quelle</dt>
            <dd>{SOURCE_LABEL[offer.source]}</dd>
            <dt className="text-muted">Erfasst/abgerufen</dt>
            <dd>{fmtDateTime(offer.fetchedAt)}</dd>
            {offer.validUntil && (
              <>
                <dt className="text-muted">Gültig bis</dt>
                <dd>{offer.validUntil}</dd>
              </>
            )}
            {offer.originalTitle && (
              <>
                <dt className="text-muted">Artikel</dt>
                <dd>{offer.originalTitle}</dd>
              </>
            )}
            {safe && (
              <>
                <dt className="text-muted">Zielhost</dt>
                <dd>{safe.host}</dd>
              </>
            )}
            {offer.evidence && (
              <>
                <dt className="text-muted">Beleg</dt>
                <dd className="whitespace-pre-wrap">{offer.evidence}</dd>
              </>
            )}
            {offer.notes && (
              <>
                <dt className="text-muted">Notiz</dt>
                <dd className="whitespace-pre-wrap">{offer.notes}</dd>
              </>
            )}
          </dl>
          {onEdit && (
            <Button size="sm" onClick={onEdit}>
              <Pencil size={13} aria-hidden /> Angebot bearbeiten
            </Button>
          )}
        </div>
      )}
    </li>
  );
}

export function SupplierCard({ supplier, total, quote, result, mode, isBest, staleAfterMinutes, now, onEditOffer, onEditQuote }: CardProps) {
  const st = STATUS_BADGE[total.status];
  const cutting = total.positions.reduce((s, p) => (p.calc?.cuttingCost ? s.plus(p.calc.cuttingCost) : s), ZERO);
  const extras = total.positions.reduce((s, p) => (p.calc ? s.plus(p.calc.extraCosts) : s), ZERO).plus(total.surcharges).plus(total.packaging ?? ZERO).plus(total.minOrderSurcharge ?? ZERO);
  const shop = safeExternalUrl(supplier.url);
  const fetchedAt = result?.fetchedAt ?? quote?.updatedAt ?? null;
  const ageMin = fetchedAt ? Math.floor((now - new Date(fetchedAt).getTime()) / 60000) : null;
  const stale = mode !== "MANUAL" && ageMin !== null && ageMin >= staleAfterMinutes;

  return (
    <Card as="article" className={cx("flex flex-col overflow-hidden print-break", supplier.isReference && "border-petrol/60", isBest && "ring-2 ring-ok/40")} aria-label={`Angebot ${supplier.name}`} data-testid={`card-${supplier.id}`}>
      <header className="flex flex-wrap items-start justify-between gap-2 border-b border-line px-4 py-3">
        <div className="min-w-0">
          <h3 className="text-base">
            {supplier.name} <span className="font-normal text-muted">· {countryLabel(supplier.country)}</span>
          </h3>
          <div className="mt-1 flex flex-wrap gap-1">
            {supplier.isReference && <Badge tone="petrol">Referenz</Badge>}
            {supplier.isDemo && <Badge tone="demo">Demo – fiktiver Händler</Badge>}
            <Badge tone={st.tone}>{st.label}</Badge>
            {isBest && <Badge tone="ok">günstigste gesicherte Komplettlösung</Badge>}
          </div>
        </div>
        <span className="num rounded bg-paper px-2 py-1 text-sm font-medium" aria-label={`${total.offeredCount} von ${total.totalCount} Positionen angeboten`}>
          {total.offeredCount}/{total.totalCount} Pos.
        </span>
      </header>

      {result && result.status !== "OK" && result.status !== "MANUAL" && (
        <p className="border-b border-line bg-paper px-4 py-2 text-xs text-muted">
          Abruf: <strong className="text-graphite">{RESULT_LABEL[result.status]}</strong> – {result.message}
        </p>
      )}
      {supplier.isReference && total.offeredCount === 0 && (
        <p className="border-b border-line bg-petrol-soft px-4 py-2 text-xs text-petrol-dark">
          {mode === "MANUAL"
            ? "Referenzlieferant: Preise aus Ihrem EHG-Angebot oder Warenkorb je Position erfassen."
            : mode === "DEMO"
              ? "Referenzlieferant. Im Demo-Modus werden für reale Händler keine Preise erzeugt – EHG-Preise im Modus „Eigene Angebote“ erfassen."
              : "Referenzlieferant ohne öffentliche Preis-API. Preise bitte im Modus „Eigene Angebote“ erfassen."}
        </p>
      )}

      <ul className="flex-1 divide-y divide-line">
        {total.positions.map((p) => (
          <PositionRow key={p.line.id} entry={p} mode={mode} onEdit={onEditOffer ? () => onEditOffer(p.line.id) : undefined} />
        ))}
      </ul>

      <dl className="num space-y-1 border-t border-line bg-paper/50 px-4 py-3 text-sm">
        <div className="flex justify-between gap-3">
          <dt>{total.offeredCount < total.totalCount ? "Material-Teilsumme" : "Materialsumme"}</dt>
          <dd>{total.offeredCount === 0 ? "–" : total.materialComplete ? formatEur(total.materialSum) : total.materialSum.isZero() ? "unbekannt" : `≥ ${formatEur(total.materialSum)} (unvollständig)`}</dd>
        </div>
        {cutting.gt(0) && (
          <div className="flex justify-between gap-3 text-muted">
            <dt>davon Zuschnitt</dt>
            <dd>{formatEur(cutting)}</dd>
          </div>
        )}
        {extras.gt(0) && (
          <div className="flex justify-between gap-3">
            <dt>Zuschläge/Verpackung</dt>
            <dd>{formatEur(extras)}</dd>
          </div>
        )}
        <div className="flex justify-between gap-3">
          <dt className="flex items-center gap-1">
            <Truck size={14} aria-hidden /> Fracht
          </dt>
          <dd className={total.freight.status === "CONFIRMED" ? "" : "text-warn"}>
            {total.offeredCount === 0
              ? "–"
              : total.freight.status === "CONFIRMED"
                ? formatEur(total.freight.confirmed)
                : total.freight.status === "SCENARIO"
                  ? `unbekannt (Schätzung ${formatEur(total.freight.scenario)})`
                  : "unbekannt"}
          </dd>
        </div>
        {total.minOrderIssue && <p className="text-xs text-warn">{total.minOrderIssue}</p>}
        <div className="flex justify-between gap-3 border-t border-line pt-1.5 text-base font-semibold">
          <dt>Gesamt netto</dt>
          <dd data-testid="supplier-total" className={total.total ? "" : "text-warn"}>
            {total.total ? formatEur(total.total) : total.offeredCount === 0 ? "–" : "nicht vollständig"}
          </dd>
        </div>
        {!total.total && total.offeredCount > 0 && <p className="text-xs text-muted">{total.knownSum.isZero() ? "Offen" : `Bekannte Kosten: ${formatEur(total.knownSum)} – offen`}: {[...new Set(total.missing)].slice(0, 3).join("; ")}</p>}
      </dl>

      <footer className="flex flex-wrap items-center justify-between gap-2 border-t border-line px-4 py-2.5 text-xs text-muted">
        <span>
          {mode === "DEMO" ? "Demo-Fixture" : mode === "MANUAL" ? "Eigene Eingaben" : (result ? SOURCE_LABEL.PUBLIC_PAGE : "–")}
          {fetchedAt && ` · ${fmtDateTime(fetchedAt)}`}
          {stale && <Badge tone="warn" className="ml-1">veraltet</Badge>}
          {result?.fromCache && <Badge tone="neutral" className="ml-1">aus Cache</Badge>}
          {supplier.isReference || supplier.isDemo ? null : <span className="block">{ADAPTER_STATUS_LABEL[supplier.adapterStatus]}</span>}
          {quote && quote.freight.length > 0 && mode === "MANUAL" && (
            <span className="block">Fracht: {quote.freight.map((f) => `${f.label} ${FREIGHT_LABEL[f.status]}`).join(", ")}</span>
          )}
        </span>
        <span className="no-print flex shrink-0 flex-wrap gap-2 whitespace-nowrap">
          {onEditQuote && (
            <Button size="sm" variant="ghost" onClick={onEditQuote}>
              <Truck size={14} aria-hidden /> Fracht &amp; Konditionen
            </Button>
          )}
          {shop && (
            <a href={shop.href} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-8 items-center gap-1 rounded-md border border-line bg-white px-2.5 text-sm font-medium text-graphite hover:border-petrol">
              Zum Händler <ExternalLink size={13} aria-hidden />
              <span className="sr-only">({shop.host}, neuer Tab)</span>
            </a>
          )}
        </span>
      </footer>
    </Card>
  );
}

export function shapeAndDims(l: PositionEntry["line"]) {
  return l.shape ? `${SHAPE_LABEL[l.shape]} ${dimsLabel(l.shape, l.dims)}` : "";
}
