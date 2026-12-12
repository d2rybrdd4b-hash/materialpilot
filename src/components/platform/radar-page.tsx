"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Radar, List, Map as MapIcon, ArrowRight, Info } from "lucide-react";
import { cx } from "../ui";
import { MapRadar, type MapPoint } from "../radar/map-radar";
import { useMarket, useSortedSuppliers, SUPPLIER_TYPE_SHORT, type SupplierType } from "@/platform/market";
import { useOrigin } from "@/platform/store";
import { OFFER_GROUP_LABEL, type OfferGroup } from "@/domain/shop-prices";
import { LocationPicker, Monogram, AccessIcons, ContactButtons, TypeChip } from "./bits";

const RADII = [25, 50, 100, 200, 400];
const GROUPS: OfferGroup[] = ["STEEL", "STAINLESS", "ALUMINIUM", "CAST", "COPPER"];
const TYPES: SupplierType[] = ["DISTRIBUTOR", "PRODUCER", "SHOP"];

const chip = (on: boolean) =>
  cx("rounded-full px-3 py-1.5 text-sm font-medium ring-1 transition", on ? "bg-petrol text-white ring-petrol" : "bg-white text-graphite ring-line hover:ring-petrol");

export function RadarPage() {
  const router = useRouter();
  const market = useMarket();
  const [origin, setOrigin] = useOrigin();
  const sorted = useSortedSuppliers(market, origin);
  const [radius, setRadius] = useState<number | null>(200);
  const [groups, setGroups] = useState<OfferGroup[]>([]);
  const [types, setTypes] = useState<SupplierType[]>([]);
  const [withPrices, setWithPrices] = useState(false);
  const [selected, setSelected] = useState<string | null>(null);
  const [mobileView, setMobileView] = useState<"map" | "list">("map");

  const effRadius = origin ? radius : null;
  const visible = useMemo(
    () =>
      sorted.filter(({ s, km }) => {
        if (groups.length && !groups.some((g) => s.groups.includes(g))) return false;
        if (types.length && !types.includes(s.type)) return false;
        if (withPrices && s.priceCount === 0) return false;
        if (effRadius !== null && km !== null && km > effRadius) return false;
        return s.sites.length > 0;
      }),
    [sorted, groups, types, withPrices, effRadius],
  );

  const points: MapPoint[] = useMemo(() => {
    const out: MapPoint[] = [];
    for (const { s } of visible)
      for (const [i, site] of s.sites.entries())
        out.push({ id: `${s.id}#${i}`, lat: site.lat, lon: site.lon, name: `${s.name} – ${site.zip ? `${site.zip} ` : ""}${site.city}`, pill: null, tone: s.priceCount > 0 ? "ok" : "plain", demo: false, reference: s.reference, dim: false });
    return out;
  }, [visible]);

  const sel = visible.find((v) => v.s.id === selected) ?? null;
  const toggle = <T,>(list: T[], v: T) => (list.includes(v) ? list.filter((x) => x !== v) : [...list, v]);

  return (
    <div className="space-y-4">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="inline-flex items-center gap-1.5 text-sm font-semibold text-petrol"><Radar size={16} aria-hidden /> Lieferanten-Radar</p>
          <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">Lieferanten im Umkreis</h1>
          <p className="mt-1 text-sm text-muted">Lieferort wählen oder auf die Karte tippen. Grüne Punkte haben öffentliche Shop-Preise.</p>
        </div>
        <LocationPicker />
      </header>

      <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Filter">
        <span className="text-xs font-semibold uppercase tracking-wide text-muted">Umkreis</span>
        {RADII.map((r) => (
          <button key={r} type="button" className={chip(radius === r)} onClick={() => setRadius(r)} disabled={!origin} aria-pressed={radius === r} title={origin ? undefined : "Erst Lieferort wählen"}>
            {r} km
          </button>
        ))}
        <button type="button" className={chip(radius === null)} onClick={() => setRadius(null)} aria-pressed={radius === null}>alle</button>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-xs font-semibold uppercase tracking-wide text-muted">Material</span>
        {GROUPS.map((g) => (
          <button key={g} type="button" className={chip(groups.includes(g))} aria-pressed={groups.includes(g)} onClick={() => setGroups(toggle(groups, g))}>{OFFER_GROUP_LABEL[g]}</button>
        ))}
        <span className="ml-2 text-xs font-semibold uppercase tracking-wide text-muted">Typ</span>
        {TYPES.map((t) => (
          <button key={t} type="button" className={chip(types.includes(t))} aria-pressed={types.includes(t)} onClick={() => setTypes(toggle(types, t))}>{SUPPLIER_TYPE_SHORT[t]}</button>
        ))}
        <button type="button" className={chip(withPrices)} aria-pressed={withPrices} onClick={() => setWithPrices(!withPrices)}>mit Shop-Preisen</button>
      </div>

      <div className="flex gap-2 lg:hidden">
        <button type="button" className={chip(mobileView === "map")} onClick={() => setMobileView("map")}><MapIcon size={14} className="mr-1 inline" aria-hidden />Karte</button>
        <button type="button" className={chip(mobileView === "list")} onClick={() => setMobileView("list")}><List size={14} className="mr-1 inline" aria-hidden />Liste ({visible.length})</button>
      </div>

      <div className="grid gap-4 lg:grid-cols-[1.35fr_1fr]">
        <div className={cx("relative", mobileView === "list" && "hidden lg:block")}>
          <MapRadar
            origin={origin}
            points={points}
            rings={origin ? RADII.filter((r) => r <= (effRadius ?? 400)) : []}
            radius={effRadius}
            selected={sel ? points.find((p) => p.id.startsWith(`${sel.s.id}#`))?.id ?? null : null}
            onSelect={(id) => {
              setSelected(id.split("#")[0]!);
              setMobileView("map");
            }}
            onMapClick={(lat, lon) => setOrigin({ lat: Number(lat.toFixed(4)), lon: Number(lon.toFixed(4)), label: "Punkt auf der Karte" })}
            label="Lieferanten-Radar: Standorte auf OpenStreetMap"
            testId="supplier-radar-map"
          />
          {sel && (
            <div className="absolute inset-x-2 bottom-2 z-[1000] rounded-2xl bg-white p-4 shadow-2xl ring-1 ring-line" data-testid="radar-selected">
              <div className="flex items-start gap-3">
                <Monogram name={sel.s.name} reference={sel.s.reference} />
                <div className="min-w-0 flex-1">
                  <p className="font-bold">{sel.s.name}</p>
                  <p className="text-sm text-muted">{sel.site ? `${sel.site.street ? `${sel.site.street}, ` : ""}${sel.site.zip} ${sel.site.city}` : ""}{sel.km !== null ? ` · ${Math.round(sel.km)} km` : ""}</p>
                </div>
                <button type="button" className="text-sm text-muted hover:text-graphite" onClick={() => setSelected(null)} aria-label="Auswahl schließen">✕</button>
              </div>
              <div className="mt-2"><AccessIcons s={sel.s} /></div>
              <div className="mt-3 flex flex-wrap items-center gap-2">
                <ContactButtons s={sel.s} onRequest={() => router.push(`/anfragen?s=${encodeURIComponent(sel.s.id)}`)} />
                <Link href={`/lieferant?id=${encodeURIComponent(sel.s.id)}`} className="ml-auto inline-flex items-center gap-1 text-sm font-semibold text-petrol">Profil <ArrowRight size={14} aria-hidden /></Link>
              </div>
            </div>
          )}
        </div>

        <ol className={cx("max-h-[520px] space-y-2 overflow-y-auto pr-1", mobileView === "map" && "hidden lg:block")} aria-label="Lieferanten nach Entfernung" data-testid="radar-list">
          {market.loading && <li className="text-muted">Lade Lieferanten …</li>}
          {!market.loading && visible.length === 0 && (
            <li className="rounded-xl bg-paper p-4 text-sm text-muted">Keine Lieferanten mit diesen Filtern im Umkreis. Umkreis vergrößern oder Filter lösen.</li>
          )}
          {visible.map(({ s, km, site }) => (
            <li key={s.id}>
              <button
                type="button"
                onClick={() => {
                  setSelected(s.id);
                  setMobileView("map");
                }}
                className={cx("flex w-full items-center gap-3 rounded-xl bg-white p-3 text-left ring-1 hover:ring-petrol", selected === s.id ? "ring-2 ring-petrol" : "ring-line")}
              >
                <Monogram name={s.name} size={38} reference={s.reference} />
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-semibold">{s.name}</span>
                  <span className="mt-0.5 flex flex-wrap items-center gap-1.5 text-xs text-muted">
                    <TypeChip s={s} />
                    {site && <span className="truncate">{site.zip} {site.city}</span>}
                    {s.sites.length > 1 && <span>· {s.sites.length} Standorte</span>}
                  </span>
                  <span className="mt-1.5 block"><AccessIcons s={s} compact /></span>
                </span>
                <span className="shrink-0 text-right text-sm font-bold text-petrol">{km !== null ? `${Math.round(km)} km` : ""}</span>
              </button>
            </li>
          ))}
        </ol>
      </div>

      <p className="flex items-start gap-1.5 text-xs text-muted">
        <Info size={14} className="mt-0.5 shrink-0" aria-hidden />
        Standorte stammen aus Impressum und Standortseiten der Lieferanten (Quelle im Profil) und wurden mit OpenStreetMap Nominatim verortet. Luftlinie, keine Lieferzone. Ob ein Lieferant zu Ihnen liefert, bitte anfragen.
      </p>
    </div>
  );
}
