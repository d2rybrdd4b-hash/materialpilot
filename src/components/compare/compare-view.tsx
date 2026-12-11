"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { CircleStop, Download, FileUp, Loader2, Pencil, Play, Plus, Printer, RefreshCw, Tags, Trash2 } from "lucide-react";
import type { DemandRequest, Settings } from "@/domain/request";
import type { DataMode, Offer, SupplierQuote } from "@/domain/offer/types";
import { DATA_MODE_LABEL, MATCH_LABEL, STOCK_LABEL } from "@/domain/offer/types";
import { EHG_ID, countryLabel, type Supplier } from "@/domain/supplier";
import { calcSupplier, type SupplierTotal } from "@/domain/pricing/supplier";
import { optimize } from "@/domain/optimizer/optimize";
import { formatNum } from "@/domain/money";
import { toCsv } from "@/domain/csv";
import { RESULT_LABEL, type AdapterResult } from "@/server/adapters/types";
import type { RunRecord } from "@/server/repo";
import { Badge, Button, Card, Checkbox, Notice, Select, Tabs, cx } from "../ui";
import { downloadText, fmtDateTime, lineTitle, qtyLabel } from "../format";
import { SupplierCard } from "./supplier-card";
import { OfferDialog } from "./offer-dialog";
import { QuoteDialog } from "./quote-dialog";
import { Variants } from "./variants";
import { PerPositionView, TableView } from "./views";
import { AddSupplierDialog, CsvOfferDialog } from "./extra-dialogs";
import { RadarView } from "../radar/radar-view";
import type { GeoLocation } from "@/domain/geo";
import { compareHref } from "../paths";

interface RunState {
  runId: string | null;
  startedAt: string | null;
  finishedAt: string | null;
  status: "IDLE" | "RUNNING" | "DONE" | "ABORTED" | "ERROR";
  expected: string[];
  results: AdapterResult[];
  error?: string;
}

const idle: RunState = { runId: null, startedAt: null, finishedAt: null, status: "IDLE", expected: [], results: [] };
function fromRecord(r: RunRecord | null): RunState {
  if (!r) return idle;
  return { runId: r.id, startedAt: r.startedAt, finishedAt: r.finishedAt, status: r.status === "RUNNING" ? "ABORTED" : (r.status as RunState["status"]), expected: r.results.map((x) => x.supplierId), results: r.results };
}

type Sort = "total" | "material" | "lead";
type View = "cards" | "positions" | "table" | "radar";

export function CompareView(props: {
  request: DemandRequest;
  manualOffers: Offer[];
  quotes: SupplierQuote[];
  suppliers: Supplier[];
  runs: { DEMO: RunRecord | null; RESEARCH: RunRecord | null };
  settings: Settings;
  autoStart: boolean;
}) {
  const { request, settings } = props;
  const router = useRouter();
  const [mode, setMode] = useState<DataMode>(request.dataMode);
  const [suppliers, setSuppliers] = useState(props.suppliers);
  const [offers, setOffers] = useState(props.manualOffers);
  const [quotes, setQuotes] = useState(props.quotes);
  const [runs, setRuns] = useState<{ DEMO: RunState; RESEARCH: RunState }>({ DEMO: fromRecord(props.runs.DEMO), RESEARCH: fromRecord(props.runs.RESEARCH) });
  const [extra, setExtra] = useState<string[]>([]);
  const [view, setView] = useState<View>("cards");
  const [sort, setSort] = useState<Sort>("total");
  const [filters, setFilters] = useState({ exact: false, qty: false, delivery: false, complete: false, country: "" });
  const [offerDlg, setOfferDlg] = useState<{ supplierId: string; lineId: string } | null>(null);
  const [quoteDlg, setQuoteDlg] = useState<string | null>(null);
  const [addDlg, setAddDlg] = useState(false);
  const [csvDlg, setCsvDlg] = useState(false);
  const abortRef = useRef<AbortController | null>(null);
  const [now, setNow] = useState(() => Date.now());
  const started = useRef(false);
  const lines = request.lines;
  const supplierMap = useMemo(() => new Map(suppliers.map((s) => [s.id, s])), [suppliers]);

  const startRun = useCallback(
    async (m: "DEMO" | "RESEARCH") => {
      abortRef.current?.abort();
      const ac = new AbortController();
      abortRef.current = ac;
      setRuns((r) => ({ ...r, [m]: { ...idle, status: "RUNNING" } }));
      try {
        const res = await fetch(`/api/requests/${request.id}/runs`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ mode: m }), signal: ac.signal });
        if (!res.ok || !res.body) {
          const b = await res.json().catch(() => ({}));
          throw new Error(b.error ?? `Suchlauf fehlgeschlagen (HTTP ${res.status})`);
        }
        const reader = res.body.getReader();
        const dec = new TextDecoder();
        let buf = "";
        for (;;) {
          const { value, done } = await reader.read();
          if (done) break;
          buf += dec.decode(value, { stream: true });
          let nl: number;
          while ((nl = buf.indexOf("\n")) >= 0) {
            const lineStr = buf.slice(0, nl).trim();
            buf = buf.slice(nl + 1);
            if (!lineStr) continue;
            const ev = JSON.parse(lineStr);
            setRuns((r) => {
              const cur = r[m];
              if (ev.type === "start") return { ...r, [m]: { ...cur, runId: ev.runId, startedAt: ev.startedAt, expected: ev.suppliers } };
              if (ev.type === "result") return { ...r, [m]: { ...cur, results: [...cur.results.filter((x) => x.supplierId !== ev.result.supplierId), ev.result] } };
              if (ev.type === "done") return { ...r, [m]: { ...cur, status: ev.status === "ABORTED" ? "ABORTED" : "DONE", finishedAt: ev.finishedAt } };
              return r;
            });
          }
        }
      } catch (e) {
        if (ac.signal.aborted) setRuns((r) => ({ ...r, [m]: { ...r[m], status: "ABORTED", finishedAt: new Date().toISOString() } }));
        else setRuns((r) => ({ ...r, [m]: { ...r[m], status: "ERROR", error: e instanceof Error ? e.message : "Fehler" } }));
      }
    },
    [request.id],
  );

  useEffect(() => {
    if (props.autoStart && !started.current && mode === "DEMO" && !props.runs.DEMO) {
      started.current = true;
      startRun("DEMO");
      router.replace(compareHref(request.id), { scroll: false });
    }
  }, [props.autoStart, props.runs.DEMO, mode, startRun, router, request.id]);

  useEffect(() => () => abortRef.current?.abort(), []);
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 60_000);
    return () => clearInterval(t);
  }, []);

  function switchMode(m: DataMode) {
    setMode(m);
    fetch(`/api/requests/${request.id}`, { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ dataMode: m }) }).catch(() => undefined);
    if (m !== "MANUAL" && runs[m].status === "IDLE") startRun(m);
  }

  async function reloadOffers() {
    const res = await fetch(`/api/requests/${request.id}`);
    if (res.ok) {
      const b = await res.json();
      setOffers(b.manualOffers);
      setQuotes(b.quotes);
      setSuppliers(b.suppliers);
    }
  }

  // ---------- Daten je Modus ----------
  const run = mode === "MANUAL" ? null : runs[mode];
  const activeOffers: Offer[] = useMemo(() => (mode === "MANUAL" ? offers : (run?.results.flatMap((r) => r.offers) ?? [])), [mode, offers, run]);
  const quoteMap = useMemo(() => {
    const m = new Map<string, SupplierQuote>();
    if (mode === "MANUAL") quotes.forEach((q) => m.set(q.supplierId, q));
    else run?.results.forEach((r) => r.quote && m.set(r.supplierId, r.quote));
    return m;
  }, [mode, quotes, run]);
  const resultMap = useMemo(() => new Map((run?.results ?? []).map((r) => [r.supplierId, r])), [run]);

  const cardIds = useMemo(() => {
    const ids = [EHG_ID];
    const add = (id: string) => !ids.includes(id) && supplierMap.has(id) && ids.push(id);
    if (mode === "MANUAL") {
      offers.forEach((o) => add(o.supplierId));
      quotes.forEach((q) => add(q.supplierId));
      extra.forEach(add);
    } else run?.results.filter((r) => r.offers.length > 0).forEach((r) => add(r.supplierId));
    return ids;
  }, [mode, offers, quotes, extra, run, supplierMap]);

  const totals = useMemo(() => cardIds.map((id) => calcSupplier(id, lines, activeOffers, quoteMap.get(id) ?? null)), [cardIds, lines, activeOffers, quoteMap]);
  const confirmed = useMemo(() => optimize(lines, totals, quoteMap, { mode: "CONFIRMED", referenceId: EHG_ID }), [lines, totals, quoteMap]);

  // ---------- Lieferradar ----------
  const [deliveryLoc, setDeliveryLoc] = useState<GeoLocation | null>(
    request.delivery.location ??
      (settings.delivery.postcode === request.delivery.postcode && settings.delivery.country === request.delivery.country ? settings.delivery.location : null),
  );
  const totalMap = useMemo(() => new Map(totals.map((t) => [t.supplierId, t])), [totals]);
  const radarSuppliers = useMemo(() => {
    const ids = new Set(cardIds);
    run?.results.forEach((r) => ids.add(r.supplierId));
    run?.expected.forEach((id) => ids.add(id));
    return suppliers.filter((s) => (ids.has(s.id) || (!s.isDemo && (s.location?.source === "USER" || s.sites.length > 0))) && (mode === "DEMO" || !s.isDemo));
  }, [cardIds, run, suppliers, mode]);

  async function saveOrigin(loc: GeoLocation) {
    const res = await fetch(`/api/requests/${request.id}`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ delivery: { ...request.delivery, location: loc } }),
    });
    if (res.ok) setDeliveryLoc(loc);
  }

  async function saveSupplierLocation(id: string, loc: { lat: number; lon: number; label: string } | null) {
    const res = await fetch(`/api/suppliers/${id}/location`, {
      method: loc ? "PUT" : "DELETE",
      headers: { "Content-Type": "application/json" },
      body: loc ? JSON.stringify(loc) : undefined,
    });
    if (res.ok) {
      const updated = (await res.json()) as Supplier;
      setSuppliers((prev) => prev.map((s) => (s.id === id ? updated : s)));
    }
  }
  const scenario = useMemo(() => optimize(lines, totals, quoteMap, { mode: "SCENARIO", referenceId: EHG_ID }), [lines, totals, quoteMap]);
  const bestId = confirmed.best && confirmed.best.suppliers.length === 1 ? confirmed.best.suppliers[0] : null;

  const leadOf = (t: SupplierTotal) => {
    const v = t.positions.map((p) => p.offer?.leadTimeDays ?? null);
    return v.some((x) => x === null) || v.length === 0 ? Infinity : Math.max(...(v as number[]));
  };
  const visible = totals
    .filter((t) => {
      const s = supplierMap.get(t.supplierId);
      if (s?.isReference) return true; // Referenz immer sichtbar
      if (filters.exact && !t.positions.some((p) => p.match?.status === "EXACT")) return false;
      if (filters.qty && !t.positions.filter((p) => p.offer).every((p) => p.calc?.stockConfirmed)) return false;
      if (filters.delivery && quoteMap.get(t.supplierId)?.deliversToDestination !== "CONFIRMED") return false;
      if (filters.complete && !t.total) return false;
      if (filters.country && s?.country !== filters.country) return false;
      return true;
    })
    .sort((a, b) => {
      const ra = supplierMap.get(a.supplierId)?.isReference ? -1 : 0;
      const rb = supplierMap.get(b.supplierId)?.isReference ? -1 : 0;
      if (ra !== rb) return ra - rb;
      if (sort === "lead") return leadOf(a) - leadOf(b);
      if (sort === "material") {
        const va = a.materialComplete && a.offeredCount ? a.materialSum.toNumber() : Infinity;
        const vb = b.materialComplete && b.offeredCount ? b.materialSum.toNumber() : Infinity;
        return va - vb || b.offeredCount - a.offeredCount;
      }
      const va = a.total ? a.total.toNumber() : Infinity;
      const vb = b.total ? b.total.toNumber() : Infinity;
      return va - vb || b.offeredCount - a.offeredCount;
    });
  const hidden = totals.length - visible.length;
  const countries = [...new Set(totals.map((t) => supplierMap.get(t.supplierId)?.country).filter(Boolean))] as string[];
  const statusOnly = (run?.results ?? []).filter((r) => r.offers.length === 0 && r.supplierId !== EHG_ID);

  function exportCsv() {
    const rows: Array<Array<string | number | null>> = [["Modus", "Lieferant", "Land", "Pos.", "Material", "Menge", "Positionspreis netto EUR", "EUR/kg", "EUR/m", "Bestand", "Technik", "Link", "Quelle", "Zeitpunkt"]];
    for (const t of totals) {
      const s = supplierMap.get(t.supplierId);
      t.positions.forEach((p, i) => {
        rows.push([
          mode === "DEMO" ? "DEMO – synthetisch" : DATA_MODE_LABEL[mode], s?.name ?? t.supplierId, s ? countryLabel(s.country) : "", i + 1, lineTitle(p.line), qtyLabel(p.line),
          p.calc?.total ? p.calc.total.toFixed(2).replace(".", ",") : p.offer ? "unbekannt" : "kein Angebot",
          p.calc?.eurPerKg ? formatNum(p.calc.eurPerKg, 2) : "", p.calc?.eurPerM ? formatNum(p.calc.eurPerM, 2) : "",
          p.offer ? STOCK_LABEL[p.offer.stockStatus] : "", p.match ? MATCH_LABEL[p.match.status] : "", p.offer?.url ?? "", p.offer?.source ?? "", p.offer?.fetchedAt ?? "",
        ]);
      });
      rows.push([null, s?.name ?? t.supplierId, null, null, "Fracht", null, t.freight.status === "CONFIRMED" ? t.freight.confirmed!.toFixed(2).replace(".", ",") : "unbekannt"]);
      rows.push([null, s?.name ?? t.supplierId, null, null, "Gesamt netto", null, t.total ? t.total.toFixed(2).replace(".", ",") : "nicht vollständig"]);
    }
    downloadText(`materialpilot-vergleich-${request.id.slice(0, 8)}.csv`, toCsv(rows));
  }

  async function deleteRequest() {
    if (!window.confirm("Diese Anfrage mit allen erfassten Angeboten löschen?")) return;
    await fetch(`/api/requests/${request.id}`, { method: "DELETE" });
    router.push("/vergleiche");
  }

  const dlgLine = offerDlg ? lines.find((l) => l.id === offerDlg.lineId) : null;
  const dlgSupplier = offerDlg ? supplierMap.get(offerDlg.supplierId) : null;
  const quoteSupplier = quoteDlg ? supplierMap.get(quoteDlg) : null;
  const delivery = `${request.delivery.postcode} ${request.delivery.city}, ${countryLabel(request.delivery.country)}`;

  return (
    <div className="space-y-5">
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h1 className="text-2xl">{request.name}</h1>
          <p className="text-sm text-muted">
            {lines.length} Position(en) · Lieferort {delivery} · angelegt {fmtDateTime(request.createdAt)}
          </p>
        </div>
        <div className="no-print flex flex-wrap gap-2">
          <Link href={`/sammelbestellung?id=${request.id}`} className="inline-flex min-h-10 items-center gap-2 rounded-md border border-line bg-white px-3.5 text-sm font-medium hover:border-petrol">
            <Pencil size={15} aria-hidden /> Positionen bearbeiten
          </Link>
          <Button onClick={exportCsv}><Download size={15} aria-hidden /> CSV</Button>
          <Button onClick={() => window.print()}><Printer size={15} aria-hidden /> Drucken</Button>
          <Button variant="danger" onClick={deleteRequest} aria-label="Anfrage löschen"><Trash2 size={15} aria-hidden /></Button>
        </div>
      </header>

      <ol className="flex flex-wrap gap-2 text-sm" aria-label="Positionen">
        {lines.map((l, i) => (
          <li key={l.id} className="flex items-center gap-1.5 rounded-md border border-line bg-white py-1 pl-2.5 pr-1">
            <span><span className="text-muted">{i + 1}.</span> {lineTitle(l)} <span className="text-muted">· {qtyLabel(l)}</span></span>
            <Link href={`/preise?q=${encodeURIComponent(lineTitle(l).replace(/Werkstoff \?/, "").trim())}`} className="no-print inline-flex items-center gap-1 rounded-full bg-petrol-soft px-2 py-0.5 text-xs font-semibold text-petrol hover:bg-petrol hover:text-white" title="Öffentliche Shop-Preise zu dieser Position">
              <Tags size={13} aria-hidden /> Shop-Preise
            </Link>
          </li>
        ))}
      </ol>

      <div className="no-print flex flex-wrap items-center gap-3">
        <Tabs
          label="Datenmodus"
          value={mode}
          onChange={switchMode}
          items={[
            { value: "DEMO", label: "Demo" },
            { value: "MANUAL", label: "Eigene Angebote" },
            { value: "RESEARCH", label: "Recherche" },
          ]}
        />
      </div>

      {mode === "DEMO" && (
        <Notice tone="demo" title="DEMO-MODUS – synthetische Werte" className="border-2">
          Alle Preise, Bestände, Lieferzeiten und Frachtkosten in diesem Modus sind <strong>erfunden</strong> und gehören zu <strong>fiktiven Händlern</strong>. Es sind keine Händlerpreise. Für echte Vergleiche: „Eigene Angebote“.
        </Notice>
      )}
      {mode === "MANUAL" && (
        <Notice tone="info" title="Eigene Angebote (privat, lokal gespeichert)">
          Erfassen Sie Preise aus Händlerangeboten, Warenkörben oder Preislisten je Position. Fehlende Angaben bleiben „unbekannt“ und werden nie als 0 gerechnet. Bestellung immer direkt beim Händler.
        </Notice>
      )}
      {mode === "RESEARCH" && (
        <Notice tone="warn" title="Recherche: derzeit kein Händleradapter freigegeben">
          Es werden keine Preise abgerufen oder simuliert. Unten sehen Sie den ehrlichen Integrationsstatus je Händler. Details: docs/SUPPLIERS.md.
        </Notice>
      )}

      {run && (
        <Card className="no-print p-4" aria-label="Suchlauf" data-testid="run-panel">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="text-sm">
              <p className="font-semibold">
                Suchlauf {run.runId ?? ""}{" "}
                <Badge tone={run.status === "RUNNING" ? "info" : run.status === "DONE" ? "ok" : run.status === "IDLE" ? "neutral" : "warn"}>
                  {run.status === "RUNNING" ? "läuft" : run.status === "DONE" ? "abgeschlossen" : run.status === "ABORTED" ? "abgebrochen" : run.status === "ERROR" ? "Fehler" : "noch nicht gestartet"}
                </Badge>
              </p>
              {run.startedAt && <p className="text-xs text-muted">Start {fmtDateTime(run.startedAt)}{run.finishedAt ? ` · Ende ${fmtDateTime(run.finishedAt)}` : ""}{mode === "DEMO" ? " · kein Netzwerkzugriff" : ""}</p>}
              {run.error && <p className="text-xs text-err">{run.error}</p>}
            </div>
            {run.status === "RUNNING" ? (
              <Button variant="danger" onClick={() => abortRef.current?.abort()}><CircleStop size={15} aria-hidden /> Abbrechen</Button>
            ) : (
              <Button variant="primary" onClick={() => startRun(mode as "DEMO" | "RESEARCH")}>
                {run.status === "IDLE" ? <><Play size={15} aria-hidden /> Suchlauf starten</> : <><RefreshCw size={15} aria-hidden /> Erneut suchen</>}
              </Button>
            )}
          </div>
          {run.expected.length > 0 && (
            <ul className="mt-3 grid gap-1.5 text-xs sm:grid-cols-2 lg:grid-cols-3" aria-live="polite">
              {run.expected.map((sid) => {
                const r = resultMap.get(sid);
                return (
                  <li key={sid} className="flex items-center justify-between gap-2 rounded border border-line px-2 py-1.5">
                    <span className="truncate">{supplierMap.get(sid)?.name ?? sid}</span>
                    {r ? (
                      <span className={cx("shrink-0", r.status === "OK" ? "text-ok" : r.status === "NO_MATCH" ? "text-muted" : "text-warn")}>
                        {RESULT_LABEL[r.status]} {r.durationMs > 0 && <span className="text-muted">({(r.durationMs / 1000).toFixed(1)} s)</span>}
                      </span>
                    ) : run.status === "RUNNING" ? (
                      <span className="flex shrink-0 items-center gap-1 text-muted"><Loader2 size={12} className="animate-spin" aria-hidden /> wartet</span>
                    ) : (
                      <span className="shrink-0 text-muted">kein Ergebnis</span>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
        </Card>
      )}

      <div className="no-print flex flex-wrap items-center justify-between gap-3">
        <Tabs label="Ansicht" value={view} onChange={setView} items={[{ value: "cards", label: "Lieferanten" }, { value: "positions", label: "Pro Position" }, { value: "table", label: "Tabelle" }, { value: "radar", label: "Radar" }]} />
        {mode === "MANUAL" && (
          <div className="flex flex-wrap gap-2">
            <Button onClick={() => setAddDlg(true)}><Plus size={15} aria-hidden /> Lieferant hinzufügen</Button>
            <Button onClick={() => setCsvDlg(true)}><FileUp size={15} aria-hidden /> Angebote CSV</Button>
          </div>
        )}
      </div>

      {view === "cards" && (
        <details className="no-print rounded-md border border-line bg-white px-3 py-2" open>
          <summary className="cursor-pointer text-sm font-medium">Filter &amp; Sortierung {hidden > 0 && <Badge tone="info">{hidden} ausgeblendet</Badge>}</summary>
          <div className="mt-3 flex flex-wrap items-end gap-x-5 gap-y-3">
            <Checkbox checked={filters.exact} onChange={(v) => setFilters({ ...filters, exact: v })} label="nur technisch passend" />
            <Checkbox checked={filters.qty} onChange={(v) => setFilters({ ...filters, qty: v })} label="nur Menge bestätigt" />
            <Checkbox checked={filters.delivery} onChange={(v) => setFilters({ ...filters, delivery: v })} label={`Lieferung nach ${request.delivery.country} bestätigt`} />
            <Checkbox checked={filters.complete} onChange={(v) => setFilters({ ...filters, complete: v })} label="nur vollständiger Gesamtpreis" />
            <label className="flex items-center gap-2 text-sm">
              Lieferland
              <Select value={filters.country} onChange={(e) => setFilters({ ...filters, country: e.target.value })} className="w-40">
                <option value="">alle</option>
                {countries.map((c) => <option key={c} value={c}>{countryLabel(c)}</option>)}
              </Select>
            </label>
            <label className="flex items-center gap-2 text-sm">
              Sortierung
              <Select value={sort} onChange={(e) => setSort(e.target.value as Sort)} className="w-56">
                <option value="total">bestätigter Gesamtpreis</option>
                <option value="material">Materialpreis</option>
                <option value="lead">Lieferzeit</option>
              </Select>
            </label>
          </div>
          <p className="mt-2 text-xs text-muted">Die EHG-Referenz wird immer angezeigt und steht als Referenz oben – sie wird in den Varianten nicht bevorzugt.</p>
        </details>
      )}

      {view === "cards" && (
        <div className="grid gap-4 md:grid-cols-2 2xl:grid-cols-3" data-testid="cards">
          {visible.map((t) => {
            const s = supplierMap.get(t.supplierId)!;
            return (
              <SupplierCard
                key={t.supplierId}
                supplier={s}
                total={t}
                quote={quoteMap.get(t.supplierId) ?? null}
                result={resultMap.get(t.supplierId) ?? null}
                mode={mode}
                isBest={bestId === t.supplierId}
                staleAfterMinutes={settings.staleAfterMinutes}
                now={now}
                onEditOffer={mode === "MANUAL" ? (lineId) => setOfferDlg({ supplierId: t.supplierId, lineId }) : undefined}
                onEditQuote={mode === "MANUAL" ? () => setQuoteDlg(t.supplierId) : undefined}
              />
            );
          })}
        </div>
      )}
      {view === "positions" && <PerPositionView lines={lines} totals={totals} suppliers={supplierMap} />}
      {view === "table" && <TableView lines={lines} totals={totals} suppliers={supplierMap} />}
      {view === "radar" && (
        <RadarView
          origin={deliveryLoc}
          originLabel={`${request.delivery.postcode} ${request.delivery.city}`}
          suppliers={radarSuppliers}
          totals={totalMap}
          quotes={quoteMap}
          onSaveOrigin={saveOrigin}
          onSaveSupplierLocation={(id, l) => saveSupplierLocation(id, l)}
          onRemoveSupplierLocation={(id) => saveSupplierLocation(id, null)}
        />
      )}

      {statusOnly.length > 0 && (
        <Card className="p-4" aria-label="Lieferanten ohne Angebot">
          <h2 className="mb-2 text-base">Weitere abgefragte Lieferanten ohne Angebot</h2>
          <ul className="grid gap-1.5 text-sm sm:grid-cols-2">
            {statusOnly.map((r) => (
              <li key={r.supplierId} className="flex flex-wrap justify-between gap-2 rounded border border-line px-2.5 py-1.5">
                <span>{supplierMap.get(r.supplierId)?.name ?? r.supplierId}</span>
                <span className="text-muted" title={r.message}>{RESULT_LABEL[r.status]}</span>
              </li>
            ))}
          </ul>
          <p className="mt-2 text-xs text-muted">„nicht integriert“, „Login erforderlich“ oder „Zeitüberschreitung“ bedeutet nicht, dass der Händler das Material nicht führt.</p>
        </Card>
      )}

      <Variants confirmed={confirmed} scenario={scenario} lines={lines} suppliers={suppliers} />

      <p className="text-xs text-muted">Alle Beträge netto in EUR. MaterialPilot vermittelt keine Bestellungen und wickelt keine Zahlungen ab – Kauf ausschließlich beim Originalhändler.</p>

      {offerDlg && dlgLine && dlgSupplier && (
        <OfferDialog
          key={`${offerDlg.supplierId}-${offerDlg.lineId}`}
          open
          onClose={() => setOfferDlg(null)}
          line={dlgLine}
          supplier={dlgSupplier}
          offer={offers.find((o) => o.supplierId === offerDlg.supplierId && o.demandLineId === offerDlg.lineId) ?? null}
          requestId={request.id}
          onSaved={(o) => setOffers((prev) => [...prev.filter((x) => !(x.supplierId === o.supplierId && x.demandLineId === o.demandLineId)), o])}
          onDeleted={(id) => setOffers((prev) => prev.filter((x) => x.id !== id))}
        />
      )}
      {quoteDlg && quoteSupplier && (
        <QuoteDialog
          key={quoteDlg}
          open
          onClose={() => setQuoteDlg(null)}
          supplier={quoteSupplier}
          quote={quotes.find((q) => q.supplierId === quoteDlg) ?? null}
          requestId={request.id}
          delivery={delivery}
          onSaved={(q) => setQuotes((prev) => [...prev.filter((x) => x.supplierId !== q.supplierId), q])}
        />
      )}
      {addDlg && (
        <AddSupplierDialog
          open
          onClose={() => setAddDlg(false)}
          suppliers={suppliers}
          shown={new Set(cardIds)}
          onPick={(id) => setExtra((e) => [...e, id])}
          onCreated={(s) => {
            setSuppliers((p) => [...p, s]);
            setExtra((e) => [...e, s.id]);
          }}
        />
      )}
      {csvDlg && <CsvOfferDialog open onClose={() => setCsvDlg(false)} requestId={request.id} onImported={reloadOffers} />}
    </div>
  );
}
