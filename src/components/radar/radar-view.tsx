"use client";

import { useMemo, useState } from "react";
import { MapPin, Package, Truck } from "lucide-react";
import { bearingDeg, compassLabel, distanceKm, LOCATION_SOURCE_LABEL, radarPoint, radarRingRadius, radarScaleKm, RADAR_RINGS_KM, type GeoLocation } from "@/domain/geo";
import { deliveryOptions, type DeliveryOption } from "@/domain/delivery-options";
import { formatEur, formatNum } from "@/domain/money";
import type { SupplierQuote } from "@/domain/offer/types";
import type { SupplierTotal } from "@/domain/pricing/supplier";
import { countryLabel, effectiveLocation, SUPPLIER_TYPE_LABEL, type Supplier, type SupplierSite } from "@/domain/supplier";
import { safeExternalUrl } from "@/domain/links";
import { Badge, Button, Card, Notice, Select, cx } from "../ui";
import { LocationDialog } from "./location-dialog";

type Tier = "complete" | "partial" | "none";

interface Row {
  supplier: Supplier;
  total: SupplierTotal | null;
  options: DeliveryOption[];
  dKm: number | null;
  bearing: number | null;
  loc: (GeoLocation & { site?: SupplierSite }) | null;
  tier: Tier;
  best: { kind: "DELIVERY" | "PICKUP"; amount: number } | null;
}

const TIER_FILL: Record<Tier, string> = { complete: "var(--color-ok)", partial: "var(--color-warn)", none: "var(--color-muted)" };

/** Kurzname für Radar-Beschriftungen: ohne Klammerzusätze/Untertitel, höchstens 16 Zeichen. */
export function shortName(name: string): string {
  const n = name.replace(/^Demo-(Händler )?/, "").split(/ \(| – | \/ /)[0]!.trim();
  return n.length > 16 ? `${n.slice(0, 15).trimEnd()}…` : n;
}

type Box = { x0: number; x1: number; y0: number; y1: number };
const overlaps = (a: Box, b: Box) => a.x0 < b.x1 && b.x0 < a.x1 && a.y0 < b.y1 && b.y0 < a.y1;

/**
 * Beschriftungen ohne Überlappung: wichtigste Punkte zuerst (Auswahl, Referenz, mit Preis, nah),
 * jeweils rechts oder links vom Punkt; passt keine Position, bleibt der Punkt unbeschriftet (Name per Tooltip/Liste).
 */
function placeLabels(points: { id: string; x: number; y: number; text: string; prio: number }[], size: number) {
  // Punkte (und Lieferort in der Mitte) sind Hindernisse, damit kein Text auf einem fremden Punkt liegt.
  const dots: (Box & { id: string })[] = points.map((p) => ({ id: p.id, x0: p.x - 8, x1: p.x + 8, y0: p.y - 8, y1: p.y + 8 }));
  dots.push({ id: "", x0: size / 2 - 13, x1: size / 2 + 13, y0: size / 2 - 13, y1: size / 2 + 13 });
  const placed: Box[] = [];
  const out = new Map<string, { x: number; anchor: "start" | "end" }>();
  for (const pt of [...points].sort((a, b) => a.prio - b.prio)) {
    const w = pt.text.length * 6.6 + 4;
    const y0 = pt.y - 9;
    const y1 = pt.y + 7;
    const options: [number, "start" | "end", Box][] = [
      [pt.x + 11, "start", { x0: pt.x + 9, x1: pt.x + 11 + w, y0, y1 }],
      [pt.x - 11, "end", { x0: pt.x - 11 - w, x1: pt.x - 9, y0, y1 }],
    ];
    for (const [x, anchor, box] of options) {
      if (box.x0 < 2 || box.x1 > size - 2) continue;
      if (placed.some((b) => overlaps(b, box))) continue;
      if (dots.some((d) => d.id !== pt.id && overlaps(d, box))) continue;
      placed.push(box);
      out.set(pt.id, { x, anchor });
      break;
    }
  }
  return out;
}

function SiteLine({ site, more }: { site: SupplierSite; more: number }) {
  const u = safeExternalUrl(site.sourceUrl);
  return (
    <p className="text-xs text-muted">
      {site.address ?? "Adresse nicht recherchiert"}{site.note ? ` – ${site.note}` : ""}
      {u && <> · <a href={u.href} target="_blank" rel="noopener noreferrer" className="text-petrol-dark underline" onClick={(e) => e.stopPropagation()}>Quelle</a> ({u.host}, {site.checkedAt.split("-").reverse().join(".")})</>}
      {more > 0 && <> · nächster von {more + 1} Standorten</>}
    </p>
  );
}

function optionText(o: DeliveryOption): string {
  if (o.amount) return formatEur(o.amount);
  if (o.knownMin) return `≥ ${formatEur(o.knownMin)}`;
  return o.status === "UNAVAILABLE" ? "nicht möglich" : o.status === "UNCONFIRMED" ? "unbestätigt" : o.status === "NO_OFFERS" ? "–" : "unvollständig";
}

function OptionLine({ o }: { o: DeliveryOption }) {
  const Icon = o.kind === "DELIVERY" ? Truck : Package;
  const tone = o.status === "COMPLETE" ? "text-ok" : o.status === "PARTIAL" ? "text-warn" : "text-muted";
  return (
    <div className="flex items-start justify-between gap-2 text-sm">
      <span className="flex items-center gap-1.5 text-muted">
        <Icon size={14} aria-hidden /> {o.kind === "DELIVERY" ? "Lieferung" : "Abholung"}
      </span>
      <span className="text-right">
        <span className={cx("num font-semibold", tone)}>{optionText(o)}</span>
        <span className="block text-xs text-muted">{o.note}</span>
      </span>
    </div>
  );
}

export function RadarView({
  origin, originLabel, suppliers, totals, quotes, onSaveOrigin, onSaveSupplierLocation, onRemoveSupplierLocation, showPrices = true,
}: {
  /** false = reines Standortverzeichnis ohne Preisbewertung (Lieferantenseite). */
  showPrices?: boolean;
  origin: GeoLocation | null;
  originLabel: string;
  suppliers: Supplier[];
  totals: Map<string, SupplierTotal>;
  quotes: Map<string, SupplierQuote>;
  onSaveOrigin: (loc: GeoLocation) => Promise<void>;
  onSaveSupplierLocation: (id: string, loc: { lat: number; lon: number; label: string }) => Promise<void>;
  onRemoveSupplierLocation: (id: string) => Promise<void>;
}) {
  const [radius, setRadius] = useState<number | null>(null);
  const [selected, setSelected] = useState<string | null>(null);
  const [originDlg, setOriginDlg] = useState(false);
  const [supplierDlg, setSupplierDlg] = useState<Supplier | null>(null);

  const rows: Row[] = useMemo(() => suppliers.map((s) => {
    const total = totals.get(s.id) ?? null;
    const options = total ? deliveryOptions(total, quotes.get(s.id) ?? null) : [];
    const complete = options.filter((o) => o.amount).map((o) => ({ kind: o.kind, amount: o.amount!.toNumber() })).sort((a, b) => a.amount - b.amount);
    const tier: Tier = complete.length ? "complete" : total && total.offeredCount > 0 ? "partial" : "none";
    const loc = effectiveLocation(s, origin);
    return {
      supplier: s, total, options, tier, best: complete[0] ?? null, loc,
      dKm: origin && loc ? distanceKm(origin, loc) : null,
      bearing: origin && loc ? bearingDeg(origin, loc) : null,
    };
  }), [suppliers, totals, quotes, origin]);

  const located = rows.filter((r) => r.dKm !== null).sort((a, b) => a.dKm! - b.dKm!);
  const unlocated = rows.filter((r) => r.dKm === null);
  const inRadius = located.filter((r) => radius === null || r.dKm! <= radius);
  const scale = radarScaleKm(located.map((r) => r.dKm!), radius);
  const rings = RADAR_RINGS_KM.filter((r) => r <= scale);

  const bestOf = (kind: "DELIVERY" | "PICKUP") => {
    let best: { row: Row; amount: number } | null = null;
    for (const r of inRadius) {
      const o = r.options.find((x) => x.kind === kind && x.amount);
      if (o && (!best || o.amount!.toNumber() < best.amount)) best = { row: r, amount: o.amount!.toNumber() };
    }
    return best;
  };
  const bestDelivery = bestOf("DELIVERY");
  const bestPickup = bestOf("PICKUP");

  const size = 520;
  const R = size / 2 - 34;
  const c = size / 2;

  const TIER_PRIO: Record<Tier, number> = { complete: 0, partial: 1, none: 2 };
  const labels = placeLabels(
    located.map((r) => {
      const p = radarPoint(r.dKm!, r.bearing!, scale);
      // Reihenfolge: Auswahl → mit vollständigem Preis → unvollständig → Referenz (EHG) → übrige; innerhalb nach Entfernung.
      const tier = showPrices ? TIER_PRIO[r.tier] * 100 : 200;
      const prio = (selected === r.supplier.id ? -1000 : r.supplier.isReference ? Math.min(tier, 150) : tier) + Math.min(r.dKm!, 99_999) / 1000;
      return { id: r.supplier.id, x: c + p.x * R, y: c + p.y * R, text: shortName(r.supplier.name), prio };
    }),
    size,
  );

  // Im Vergleich: Händler ohne Angebot nur kompakt (sonst wird die Liste am Handy sehr lang).
  const detailed = showPrices ? located.filter((r) => r.options.length > 0) : located;
  const compact = showPrices ? located.filter((r) => r.options.length === 0) : [];

  return (
    <div className="space-y-4" data-testid="radar">
      <Card className="flex flex-wrap items-center justify-between gap-3 p-4">
        <div className="min-w-0">
          <p className="flex items-center gap-1.5 text-sm font-semibold"><MapPin size={16} aria-hidden className="text-petrol" /> Lieferort: {originLabel}</p>
          <p className="text-xs text-muted">
            {origin ? `${origin.label || "Koordinaten"} · ${LOCATION_SOURCE_LABEL[origin.source]}` : "Kein Standort hinterlegt – Radar benötigt Koordinaten."}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <label className="flex items-center gap-2 text-sm">
            Umkreis
            <Select aria-label="Umkreis" value={radius ?? ""} onChange={(e) => setRadius(e.target.value ? Number(e.target.value) : null)} className="min-h-9 w-36">
              <option value="">alle</option>
              {RADAR_RINGS_KM.map((r) => <option key={r} value={r}>bis {formatNum(r, 0)} km</option>)}
            </Select>
          </label>
          <Button onClick={() => setOriginDlg(true)}>{origin ? "Lieferort-Standort ändern" : "Lieferort-Standort festlegen"}</Button>
        </div>
      </Card>

      {!origin ? (
        <Notice tone="warn">Bitte zuerst den Standort des Lieferorts festlegen.</Notice>
      ) : (
        <>
          {showPrices && <div className="grid gap-3 sm:grid-cols-2">
            <Card className="p-4">
              <p className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-muted"><Truck size={14} aria-hidden /> Günstigste vollständige Lieferung{radius ? ` (≤ ${radius} km)` : ""}</p>
              {bestDelivery ? (
                <p className="mt-1"><span className="num text-xl font-semibold">{formatEur(bestDelivery.row.options.find((o) => o.kind === "DELIVERY")!.amount!)}</span> <span className="text-sm text-muted">· {bestDelivery.row.supplier.name} · {formatNum(bestDelivery.row.dKm!, 0)} km</span></p>
              ) : <p className="mt-1 text-sm text-muted">keine vollständig bepreiste Lieferung im Umkreis</p>}
            </Card>
            <Card className="p-4">
              <p className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-muted"><Package size={14} aria-hidden /> Günstigste bestätigte Abholung{radius ? ` (≤ ${radius} km)` : ""}</p>
              {bestPickup ? (
                <p className="mt-1"><span className="num text-xl font-semibold">{formatEur(bestPickup.row.options.find((o) => o.kind === "PICKUP")!.amount!)}</span> <span className="text-sm text-muted">· {bestPickup.row.supplier.name} · {formatNum(bestPickup.row.dKm!, 0)} km Luftlinie, Fahrtkosten nicht enthalten</span></p>
              ) : <p className="mt-1 text-sm text-muted">keine bestätigte, vollständig bepreiste Abholung im Umkreis</p>}
            </Card>
          </div>}

          <div className="grid gap-4 lg:grid-cols-[minmax(0,560px)_1fr]">
            <Card className="self-start p-3 lg:sticky lg:top-4">
              <svg viewBox={`0 0 ${size} ${size}`} role="img" aria-labelledby="radar-title" className="h-auto w-full select-none">
                <title id="radar-title">Lieferradar: Händler nach Entfernung und Richtung vom Lieferort</title>
                <defs>
                  <radialGradient id="radar-bg" cx="50%" cy="50%" r="50%">
                    <stop offset="0%" stopColor="var(--color-petrol)" stopOpacity="0.10" />
                    <stop offset="100%" stopColor="var(--color-petrol)" stopOpacity="0.02" />
                  </radialGradient>
                  <linearGradient id="radar-sweep" x1="0" y1="0" x2="1" y2="0">
                    <stop offset="0%" stopColor="var(--color-petrol)" stopOpacity="0" />
                    <stop offset="100%" stopColor="var(--color-petrol)" stopOpacity="0.22" />
                  </linearGradient>
                </defs>
                <circle cx={c} cy={c} r={R} fill="url(#radar-bg)" stroke="var(--color-line)" />
                {rings.map((km, i) => {
                  const rr = radarRingRadius(km, scale) * R;
                  const next = rings[i + 1];
                  // Beschriftung nur, wenn genug Abstand zum nächsten Ring bleibt (keine Überlappung im Zentrum)
                  const labelled = next === undefined || radarRingRadius(next, scale) * R - rr >= 28;
                  return (
                    <g key={km}>
                      <circle cx={c} cy={c} r={rr} fill="none" stroke="var(--color-line)" strokeDasharray={radius === km ? undefined : "3 4"} strokeWidth={radius === km ? 2 : 1} className={radius === km ? "stroke-petrol" : undefined} />
                      {labelled && <text x={c + rr * Math.SQRT1_2 + 3} y={c + rr * Math.SQRT1_2 + 12} className="fill-muted" fontSize="10">{formatNum(km, 0)} km</text>}
                    </g>
                  );
                })}
                <line x1={c} y1={c - R} x2={c} y2={c + R} stroke="var(--color-line)" />
                <line x1={c - R} y1={c} x2={c + R} y2={c} stroke="var(--color-line)" />
                {(["N", "O", "S", "W"] as const).map((d, i) => {
                  const a = (i * Math.PI) / 2;
                  return <text key={d} x={c + Math.sin(a) * (R + 16)} y={c - Math.cos(a) * (R + 16) + 4} textAnchor="middle" fontSize="12" fontWeight="600" className="fill-graphite">{d}</text>;
                })}
                <g className="radar-sweep" style={{ transformOrigin: `${c}px ${c}px` }} aria-hidden>
                  <path d={`M ${c} ${c} L ${c + R} ${c} A ${R} ${R} 0 0 0 ${c + R * Math.cos(Math.PI / 6)} ${c - R * Math.sin(Math.PI / 6)} Z`} fill="url(#radar-sweep)" />
                </g>
                <circle cx={c} cy={c} r={7} className="fill-petrol" />
                <circle cx={c} cy={c} r={12} fill="none" className="stroke-petrol" strokeOpacity="0.4" />
                {located.map((r) => {
                  const p = radarPoint(r.dKm!, r.bearing!, scale);
                  const x = c + p.x * R;
                  const y = c + p.y * R;
                  const dim = radius !== null && r.dKm! > radius;
                  const sel = selected === r.supplier.id;
                  const lab = labels.get(r.supplier.id);
                  return (
                    <g
                      key={r.supplier.id}
                      role="button"
                      tabIndex={0}
                      aria-label={`${r.supplier.name}, ${formatNum(r.dKm!, 0)} km ${compassLabel(r.bearing!)}`}
                      onClick={() => setSelected(r.supplier.id)}
                      onKeyDown={(e) => (e.key === "Enter" || e.key === " ") && setSelected(r.supplier.id)}
                      className="cursor-pointer focus:outline-none"
                      opacity={dim ? 0.3 : 1}
                    >
                      {sel && <circle cx={x} cy={y} r={14} fill="none" className="stroke-petrol" strokeWidth={2} />}
                      <circle cx={x} cy={y} r={r.supplier.isReference ? 9 : 7} fill={showPrices ? TIER_FILL[r.tier] : "var(--color-petrol)"} stroke="white" strokeWidth={2} strokeDasharray={p.outside ? "2 2" : undefined} />
                      {r.supplier.isDemo && <circle cx={x} cy={y} r={3} fill="white" />}
                      <title>{r.supplier.name}</title>
                      {lab && <text x={lab.x} y={y + 4} textAnchor={lab.anchor} fontSize="12" className="fill-graphite" fontWeight={sel ? 700 : 500} paintOrder="stroke" stroke="white" strokeWidth={3}>{shortName(r.supplier.name)}</text>}
                    </g>
                  );
                })}
              </svg>
              <div className="flex flex-wrap gap-x-4 gap-y-1 px-2 pb-1 text-xs text-muted">
                {showPrices && <>
                  <span className="flex items-center gap-1"><span className="inline-block h-2.5 w-2.5 rounded-full bg-ok" /> vollständiger Preis</span>
                  <span className="flex items-center gap-1"><span className="inline-block h-2.5 w-2.5 rounded-full bg-warn" /> Angebot unvollständig</span>
                  <span className="flex items-center gap-1"><span className="inline-block h-2.5 w-2.5 rounded-full bg-muted" /> kein Angebot</span>
                </>}
                <span>Weißer Punkt = Demo · Abstand wurzelskaliert · Luftlinie</span>
              </div>
            </Card>

            <div className="space-y-2" aria-label="Händler nach Entfernung">
              {located.length === 0 && <Notice tone="info">Noch kein Händler mit Standort. Standorte unten eintragen.</Notice>}
              {detailed.map((r) => {
                const dim = radius !== null && r.dKm! > radius;
                return (
                  <Card
                    key={r.supplier.id}
                    data-testid={`radar-row-${r.supplier.id}`}
                    className={cx("p-3 transition-colors", selected === r.supplier.id && "border-petrol ring-1 ring-petrol", dim && "opacity-50")}
                    onClick={() => setSelected(r.supplier.id)}
                  >
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="font-semibold">{r.supplier.name} <span className="font-normal text-muted">· {countryLabel(r.supplier.country)}</span></p>
                        <p className="text-xs text-muted">
                          <span className="num">{formatNum(r.dKm!, 0)} km</span> {compassLabel(r.bearing!)} (Luftlinie) · {r.loc?.label || "Standort"} · {LOCATION_SOURCE_LABEL[r.loc!.source]}
                          {r.supplier.type === "PRODUCER" && <> · {SUPPLIER_TYPE_LABEL.PRODUCER}</>}
                        </p>
                        {r.loc?.site && <SiteLine site={r.loc.site} more={r.supplier.sites.length - 1} />}
                      </div>
                      <div className="flex flex-wrap gap-1">
                        {r.supplier.isReference && <Badge tone="petrol">Referenz</Badge>}
                        {r.supplier.isDemo && <Badge tone="demo">Demo – fiktiv</Badge>}
                        {dim && <Badge tone="neutral">außerhalb Umkreis</Badge>}
                      </div>
                    </div>
                    {!showPrices ? null : r.options.length > 0 ? (
                      <div className="mt-2 space-y-1.5 border-t border-line pt-2">{r.options.map((o) => <OptionLine key={o.kind} o={o} />)}</div>
                    ) : (
                      <p className="mt-2 border-t border-line pt-2 text-sm text-muted">kein Angebot in diesem Vergleich</p>
                    )}
                    <div className="mt-2 text-right">
                      <Button size="sm" variant="ghost" onClick={(e) => { e.stopPropagation(); setSupplierDlg(r.supplier); }}>Standort ändern</Button>
                    </div>
                  </Card>
                );
              })}
              {compact.length > 0 && (
                <Card className="p-3">
                  <details>
                    <summary className="cursor-pointer text-sm font-semibold">
                      Weitere Händler mit Standort, ohne Angebot in diesem Vergleich ({compact.length})
                    </summary>
                    <ul className="mt-2 divide-y divide-line">
                      {compact.map((r) => (
                        <li key={r.supplier.id} data-testid={`radar-row-${r.supplier.id}`} className={cx("py-2", radius !== null && r.dKm! > radius && "opacity-50")}>
                          <div className="flex items-start justify-between gap-2">
                            <div className="min-w-0 text-sm">
                              <button type="button" className="text-left font-medium hover:underline" onClick={() => setSelected(r.supplier.id)}>{r.supplier.name}</button>
                              <p className="text-xs text-muted">
                                <span className="num">{formatNum(r.dKm!, 0)} km</span> {compassLabel(r.bearing!)} · {r.loc?.label || "Standort"}
                                {r.supplier.type === "PRODUCER" && <> · {SUPPLIER_TYPE_LABEL.PRODUCER}</>}
                              </p>
                              {r.loc?.site && <SiteLine site={r.loc.site} more={r.supplier.sites.length - 1} />}
                            </div>
                            <Button size="sm" variant="ghost" onClick={() => setSupplierDlg(r.supplier)}>Standort</Button>
                          </div>
                        </li>
                      ))}
                    </ul>
                    <p className="mt-1 text-xs text-muted">Preise dieser Händler über „Eigene Angebote“ erfassen (Angebot/Shop des Händlers).</p>
                  </details>
                </Card>
              )}
            </div>
          </div>
        </>
      )}

      {unlocated.length > 0 && (
        <Card className="p-4">
          <h3 className="text-base">Ohne Standort ({unlocated.length})</h3>
          <p className="text-sm text-muted">Für diese Händler ist kein Standort mit Quelle recherchiert. Tragen Sie den Standort (z. B. Lager/Abholadresse) aus dem Angebot ein.</p>
          <ul className="mt-3 divide-y divide-line">
            {unlocated.map((r) => (
              <li key={r.supplier.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
                <span className="text-sm">
                  <span className="font-medium">{r.supplier.name}</span> <span className="text-muted">· {countryLabel(r.supplier.country)}</span>
                  {r.best && <span className="ml-2 text-muted">bester vollständiger Preis {formatEur(r.options.find((o) => o.amount && o.kind === r.best!.kind)!.amount!)}</span>}
                </span>
                <Button size="sm" onClick={() => setSupplierDlg(r.supplier)}>Standort eintragen</Button>
              </li>
            ))}
          </ul>
        </Card>
      )}

      {showPrices && <p className="text-xs text-muted">
        Liefermöglichkeiten werden aus Angeboten und Konditionen berechnet: Lieferung nur mit bestätigter Fracht, Abholung nur wenn ausdrücklich bestätigt
        (Fahrtkosten nicht enthalten). Unbekanntes bleibt unbekannt.
      </p>}

      {originDlg && (
        <LocationDialog
          open
          onClose={() => setOriginDlg(false)}
          title="Standort des Lieferorts"
          initial={origin}
          defaultLabel={originLabel}
          allowGeolocation
          onSave={(l) => onSaveOrigin(l)}
        />
      )}
      {supplierDlg && (
        <LocationDialog
          open
          onClose={() => setSupplierDlg(null)}
          title={`Standort: ${supplierDlg.name}`}
          initial={supplierDlg.location?.source === "USER" ? supplierDlg.location : null}
          defaultLabel={supplierDlg.name}
          allowGeolocation={false}
          onSave={(l) => onSaveSupplierLocation(supplierDlg.id, l)}
          onRemove={() => onRemoveSupplierLocation(supplierDlg.id)}
        />
      )}
    </div>
  );
}
