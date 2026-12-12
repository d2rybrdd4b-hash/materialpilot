"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Image from "next/image";
import {
  Search, Clock, ExternalLink, Map as MapIcon, LayoutGrid, LocateFixed, MapPin, CheckCircle2, Ban, Hand, Info, X,
  ArrowUpDown, Store, RefreshCw, SearchX, Trophy, Plus, KeyRound, MessageSquareText, ArrowRight,
} from "lucide-react";
import { asset } from "../paths";
import { AssetIcon, Badge, cx } from "../ui";
import { MapRadar, type MapPoint } from "../radar/map-radar";
import {
  parsePriceFile, classifyOffer, ageLabel, VAT_LABEL, UNIT_LABEL, OFFER_GROUP_LABEL, OFFER_SHAPE_LABEL,
  type PriceFile, type ClassifiedOffer, type OfferGroup, type OfferShape, type ShopOffer,
} from "@/domain/shop-prices";
import { parseLine } from "@/domain/material/parse";
import { REAL_SUPPLIERS } from "@/server/suppliers-registry";
import { distanceKm } from "@/domain/geo";
import { shortName } from "../radar/radar-view";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useOrigin, useCart, useCustomerPrices, uid } from "@/platform/store";
import { useMarket, useSortedSuppliers } from "@/platform/market";
import { Monogram, AccessIcons } from "../platform/bits";

const GROUPS: Array<{ id: OfferGroup; photo: string | null }> = [
  { id: "STEEL", photo: "steel" },
  { id: "STAINLESS", photo: "stainless" },
  { id: "ALUMINIUM", photo: "aluminium" },
  { id: "CAST", photo: "cast-iron" },
  { id: "COPPER", photo: null },
];
const SHAPES: Array<{ id: OfferShape; icon: string | null }> = [
  { id: "ROUND", icon: "round" },
  { id: "SQUARE", icon: "square" },
  { id: "FLAT", icon: "flat" },
  { id: "TUBE", icon: "pipe" },
  { id: "HEX", icon: "hex" },
  { id: "PLATE", icon: "plate" },
  { id: "PROFILE", icon: null },
];
const UNITS: Array<ShopOffer["unit"]> = ["kg", "m", "piece"];


function money(price: string, currency: string | null): string {
  const n = Number(price);
  if (currency && /^[A-Z]{3}$/.test(currency)) {
    return new Intl.NumberFormat("de-DE", { style: "currency", currency, maximumFractionDigits: n < 100 ? 2 : 0 }).format(n);
  }
  return `${new Intl.NumberFormat("de-DE", { maximumFractionDigits: 2 }).format(n)} ${currency ?? "Währung ?"}`;
}

/** Standort eines Shops: Impressum-Anschrift (Sammler) oder recherchierter Standort aus der Registry. */
function shopPlaces(file: PriceFile | null): Map<string, { lat: number; lon: number; label: string; source: string }> {
  const m = new Map<string, { lat: number; lon: number; label: string; source: string }>();
  for (const s of REAL_SUPPLIERS) {
    const site = s.sites[0];
    if (site) m.set(s.id, { lat: site.lat, lon: site.lon, label: site.name, source: "recherchiert" });
  }
  for (const s of file?.shops ?? []) {
    const l = s.location;
    if (l && l.lat !== null && l.lon !== null) m.set(s.id, { lat: l.lat, lon: l.lon, label: `${l.zip} ${l.city}`, source: l.precision === "address" ? "Impressum" : "Impressum (Ort)" });
  }
  return m;
}

export function PricesView() {
  const [file, setFile] = useState<PriceFile | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [q, setQ] = useState("");
  const [group, setGroup] = useState<OfferGroup | null>(null);
  const [shape, setShape] = useState<OfferShape | null>(null);
  const [unit, setUnit] = useState<ShopOffer["unit"] | null>(null);
  const [shop, setShop] = useState<string | null>(null);
  const [view, setView] = useState<"list" | "map">("list");
  const [sort, setSort] = useState<"price" | "distance">("price");
  const [origin, setStoredOrigin] = useOrigin();
  const [cart, setCart] = useCart();
  const [customerPrices] = useCustomerPrices();
  const market = useMarket();
  const nearSuppliers = useSortedSuppliers(market, origin);
  const router = useRouter();
  const [picking, setPicking] = useState(false);
  const [limit, setLimit] = useState(60);
  const [geoMsg, setGeoMsg] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const r = await fetch(asset("/prices/latest.json"), { cache: "no-cache" });
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      const f = parsePriceFile(await r.json());
      if (!f) throw new Error("Preisdatei unlesbar");
      setFile(f);
      setLoadError(null);
    } catch (e: unknown) {
      setLoadError(e instanceof Error ? e.message : String(e));
    }
  }, []);

  useEffect(() => {
    // Einmalig nach dem Mount: gespeicherten Lieferort lesen, Preisdatei laden
    void (async () => {
      // Direktaufruf mit Suchbegriff (?q=…) oder Karte (#karte)
      const sp = new URLSearchParams(window.location.search);
      if (sp.get("q")) setQ(sp.get("q")!.slice(0, 80));
      if (sp.get("shop")) setShop(sp.get("shop")!.slice(0, 60));
      if (window.location.hash === "#karte") setView("map");
      await load();
    })();
  }, [load]);

  const saveOrigin = (o: { lat: number; lon: number; label: string } | null) => {
    setStoredOrigin(o);
    if (o) setSort("distance");
  };
  const inCart = (text: string) => cart.some((c) => c.text === text);
  const addToCart = (text: string, refUrl: string | null) => {
    if (!inCart(text)) setCart((c) => [...c, { id: uid(), text, qty: "", unit: "Stk", note: "", refUrl }]);
  };

  const locate = () => {
    setGeoMsg(null);
    if (!("geolocation" in navigator)) return setGeoMsg("Standortfreigabe nicht verfügbar – tippe stattdessen auf die Karte.");
    navigator.geolocation.getCurrentPosition(
      (p) => saveOrigin({ lat: Number(p.coords.latitude.toFixed(4)), lon: Number(p.coords.longitude.toFixed(4)), label: "Mein Standort" }),
      () => {
        setGeoMsg("Standort nicht freigegeben – tippe stattdessen auf die Karte.");
        setView("map");
        setPicking(true);
      },
      { enableHighAccuracy: false, timeout: 10000, maximumAge: 600000 },
    );
  };

  const offers = useMemo<ClassifiedOffer[]>(() => (file?.offers ?? []).map(classifyOffer), [file]);
  const places = useMemo(() => shopPlaces(file), [file]);
  const shopName = useMemo(() => {
    const m = new Map<string, string>();
    for (const s of REAL_SUPPLIERS) m.set(s.id, s.name);
    for (const s of file?.shops ?? []) m.set(s.id, s.name);
    return m;
  }, [file]);
  const dist = useCallback((shopId: string) => {
    const p = places.get(shopId);
    return origin && p ? distanceKm(origin, p) : null;
  }, [origin, places]);

  // Suche: erkannte Form/Maß/Werkstoff (wie bei der Anfrage) – sonst einfache Wortsuche
  const words = q.toLowerCase().split(/[\s,]+/).filter(Boolean);
  const parsedQ = q.trim() ? parseLine(q, "q") : null;
  const qMain = parsedQ ? (parsedQ.dims.d ?? parsedQ.dims.a ?? parsedQ.dims.sw ?? parsedQ.dims.b ?? parsedQ.dims.t ?? null) : null;
  const smart = !!parsedQ && (!!parsedQ.shape || !!parsedQ.gradeId || qMain !== null);
  const wordHit = (o: ClassifiedOffer) => words.every((w) => `${o.name ?? ""} ${shopName.get(o.shopId) ?? ""} ${o.url}`.toLowerCase().includes(w));
  const smartHit = (o: ClassifiedOffer) =>
    (!parsedQ?.shape || o.shape === parsedQ.shape) && (qMain === null || o.mainMm === qMain) && (!parsedQ?.gradeId || o.gradeId === parsedQ.gradeId);
  const pre = offers.filter((o) => (!group || o.group === group) && (!shape || o.shape === shape) && (!shop || o.shopId === shop));
  let base = !q.trim() ? pre : smart ? pre.filter(smartHit) : pre.filter(wordHit);
  if (q.trim() && smart && base.length === 0) base = pre.filter(wordHit);
  const unitCounts = new Map<string, number>();
  for (const o of base) unitCounts.set(o.unit, (unitCounts.get(o.unit) ?? 0) + 1);
  const filtered = base.filter((o) => !unit || o.unit === unit);
  const sorted = [...filtered].sort((a, b) => {
    if (sort === "distance") {
      const da = dist(a.shopId) ?? Infinity;
      const db = dist(b.shopId) ?? Infinity;
      if (da !== db) return da - db;
    }
    // Preise nur innerhalb gleicher Einheit/Währung sinnvoll sortierbar – erst danach gruppieren
    const ka = `${a.unit}|${a.currency}`;
    const kb = `${b.unit}|${b.currency}`;
    if (ka !== kb) return ka.localeCompare(kb);
    return Number(a.price) - Number(b.price);
  });

  // Bestpreis: nur bei gleicher Form, gleichem Hauptmaß, bekannter gleicher Einheit, Währung und MwSt.-Basis und ≥ 2 Shops
  const best = new Set<string>();
  {
    const groups = new Map<string, ClassifiedOffer[]>();
    for (const o of filtered) {
      if (o.mainMm === null || o.unit === "unknown" || o.vat === "unknown" || o.shape === "OTHER" || o.priceFrom) continue;
      const k = `${o.shape}|${o.mainMm}|${o.unit}|${o.currency}|${o.vat}`;
      groups.set(k, [...(groups.get(k) ?? []), o]);
    }
    for (const g of groups.values()) {
      if (new Set(g.map((o) => o.shopId)).size < 2) continue;
      best.add(g.reduce((a, b) => (Number(b.price) < Number(a.price) ? b : a)).id);
    }
  }

  const shopsWithHits = new Map<string, number>();
  for (const o of base) shopsWithHits.set(o.shopId, (shopsWithHits.get(o.shopId) ?? 0) + 1);
  const mapPoints: MapPoint[] = [...places.entries()].map(([id, p]) => {
    const n = shopsWithHits.get(id) ?? 0;
    const status = file?.shops.find((s) => s.id === id);
    return {
      id,
      lat: p.lat,
      lon: p.lon,
      name: `${shopName.get(id) ?? id} – ${p.label} (${p.source})`,
      pill: n ? `${shortName(shopName.get(id) ?? id)} · ${n}` : null,
      tone: n ? "ok" : status?.auto === false ? "plain" : "none",
      demo: false,
      reference: id === "ehg",
      dim: !!shop && shop !== id,
    };
  });

  const activeFilters = [group, shape, unit, shop, q].filter(Boolean).length;
  const reset = () => {
    setGroup(null);
    setShape(null);
    setUnit(null);
    setShop(null);
    setQ("");
  };
  const okShops = (file?.shops ?? []).filter((s) => s.auto && s.state !== "skipped");
  const myPrices = customerPrices.filter((p) => !q.trim() || words.every((w) => `${p.text} ${p.supplierName}`.toLowerCase().includes(w)));
  const wantGroup: OfferGroup | null = group ?? (parsedQ?.group as OfferGroup | undefined) ?? null;
  const requestSuppliers = nearSuppliers.filter(({ s }) => s.priceCount === 0 && (s.emails.length > 0 || s.phones.length > 0 || !!s.website) && (!wantGroup || s.groups.includes(wantGroup))).slice(0, 6);

  return (
    <div className="space-y-4">
      {/* Kopf: Titel, Stand, Ansicht */}
      <div className="flex flex-wrap items-center gap-2">
        <h1 className="mr-auto flex items-center gap-2 text-2xl font-bold tracking-tight">
          <AssetIcon name="price" size={26} className="text-petrol" /> Preisvergleich
        </h1>
        {file?.generatedAt && (
          <span className="inline-flex items-center gap-1 rounded-full bg-white px-3 py-1 text-xs text-muted ring-1 ring-line" title={`Letzter Abruf: ${new Date(file.generatedAt).toLocaleString("de-DE")}`} data-testid="prices-stand">
            <Clock size={14} aria-hidden /> {ageLabel(file.generatedAt)}
          </span>
        )}
        <div role="group" aria-label="Ansicht" className="inline-flex rounded-full bg-white p-0.5 ring-1 ring-line">
          {([["list", LayoutGrid, "Liste"], ["map", MapIcon, "Karte"]] as const).map(([v, Icon, label]) => (
            <button key={v} type="button" onClick={() => setView(v)} aria-pressed={view === v} className={cx("inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-sm font-medium", view === v ? "bg-petrol text-white" : "text-graphite hover:bg-paper")}>
              <Icon size={16} aria-hidden /> {label}
            </button>
          ))}
        </div>
      </div>

      {/* Suche */}
      <label className="flex items-center gap-2 rounded-xl bg-white px-3 py-2.5 ring-1 ring-line focus-within:ring-2 focus-within:ring-petrol">
        <Search size={20} className="text-muted" aria-hidden />
        <span className="sr-only">Artikel suchen</span>
        <input value={q} onChange={(e) => { setQ(e.target.value); setLimit(60); }} placeholder="z. B. Rund 40, S235, Rohr 30x2, AW-6082 …" className="min-w-0 flex-1 bg-transparent text-base outline-none" data-testid="prices-search" />
        {q && <button type="button" onClick={() => setQ("")} aria-label="Suche leeren" className="rounded p-1 text-muted hover:bg-paper"><X size={18} aria-hidden /></button>}
      </label>

      {/* Werkstoff */}
      <div className="-mx-1 flex gap-2 overflow-x-auto px-1 pb-1" role="group" aria-label="Werkstoff">
        {GROUPS.map((g) => (
          <button key={g.id} type="button" aria-pressed={group === g.id} onClick={() => setGroup(group === g.id ? null : g.id)}
            className={cx("flex shrink-0 items-center gap-2 rounded-full py-1 pl-1 pr-3 text-sm font-medium ring-1", group === g.id ? "bg-petrol text-white ring-petrol" : "bg-white text-graphite ring-line hover:ring-petrol")}>
            {g.photo ? <Image src={asset(`/assets/photos/${g.photo}.webp`)} alt="" width={28} height={28} className="h-7 w-7 rounded-full object-cover" /> : <span className="grid h-7 w-7 place-items-center rounded-full bg-[#C8A165] text-[11px] font-bold text-white" aria-hidden>Cu</span>}
            {OFFER_GROUP_LABEL[g.id]}
          </button>
        ))}
      </div>

      {/* Form + Einheit */}
      <div className="flex flex-wrap items-center gap-2">
        <div className="-mx-1 flex max-w-full gap-1.5 overflow-x-auto px-1 pb-1" role="group" aria-label="Form">
          {SHAPES.map((s) => (
            <button key={s.id} type="button" aria-pressed={shape === s.id} onClick={() => setShape(shape === s.id ? null : s.id)} title={OFFER_SHAPE_LABEL[s.id]}
              className={cx("flex shrink-0 flex-col items-center gap-0.5 rounded-lg px-2.5 py-1.5 text-[11px] font-medium ring-1", shape === s.id ? "bg-petrol text-white ring-petrol" : "bg-white text-graphite ring-line hover:ring-petrol")}>
              {s.icon ? <AssetIcon name={s.icon} size={22} /> : <span className="grid h-[22px] w-[22px] place-items-center text-base font-black leading-none" aria-hidden>I</span>}
              {OFFER_SHAPE_LABEL[s.id].split("/")[0]}
            </button>
          ))}
        </div>
        <div className="flex gap-1.5" role="group" aria-label="Preiseinheit">
          {UNITS.map((u) => (
            <button key={u} type="button" aria-pressed={unit === u} onClick={() => setUnit(unit === u ? null : u)} disabled={!unitCounts.get(u) && unit !== u}
              className={cx("rounded-full px-3 py-1.5 text-sm font-semibold ring-1 disabled:opacity-40", unit === u ? "bg-night text-white ring-night" : "bg-white text-graphite ring-line hover:ring-petrol")}>
              €{UNIT_LABEL[u].replace(" ", "")}
              <span className="ml-1 text-xs font-normal opacity-70">{unitCounts.get(u) ?? 0}</span>
            </button>
          ))}
        </div>
      </div>

      {/* Statuszeile */}
      <div className="flex flex-wrap items-center gap-2 text-sm">
        <span className="font-semibold" data-testid="prices-count">{filtered.length} Preise</span>
        <span className="text-muted">· {new Set(filtered.map((o) => o.shopId)).size} Shops</span>
        {shop && (
          <button type="button" onClick={() => setShop(null)} className="inline-flex items-center gap-1 rounded-full bg-petrol/10 px-2.5 py-1 text-petrol">
            <Store size={14} aria-hidden /> {shopName.get(shop)} <X size={14} aria-label="Shop-Filter entfernen" />
          </button>
        )}
        {activeFilters > 0 && (
          <button type="button" onClick={reset} className="inline-flex items-center gap-1 rounded-full px-2 py-1 text-muted hover:bg-white">
            <X size={14} aria-hidden /> Filter
          </button>
        )}
        <span className="ml-auto flex items-center gap-1.5">
          <button type="button" onClick={locate} className={cx("inline-flex items-center gap-1 rounded-full px-3 py-1.5 ring-1", origin ? "bg-white text-petrol ring-petrol" : "bg-white text-graphite ring-line")} title={origin ? `Lieferort: ${origin.label}` : "Standort für Entfernungen"} data-testid="prices-locate">
            <LocateFixed size={16} aria-hidden /> {origin ? origin.label : "Standort"}
          </button>
          <button type="button" onClick={() => setSort(sort === "price" ? "distance" : "price")} disabled={!origin} className="inline-flex items-center gap-1 rounded-full bg-white px-3 py-1.5 ring-1 ring-line disabled:opacity-40" title="Sortierung">
            <ArrowUpDown size={16} aria-hidden /> {sort === "price" ? "Preis" : "Nähe"}
          </button>
        </span>
      </div>
      {geoMsg && <p className="text-sm text-warn">{geoMsg}</p>}

      {loadError && (
        <div className="flex items-center gap-3 rounded-lg bg-white p-4 ring-1 ring-line">
          <SearchX className="text-err" aria-hidden />
          <p className="flex-1 text-sm">Preisdatei nicht ladbar ({loadError}).</p>
          <button type="button" onClick={() => void load()} className="inline-flex items-center gap-1 rounded-full bg-petrol px-3 py-1.5 text-sm text-white"><RefreshCw size={14} aria-hidden /> Neu laden</button>
        </div>
      )}

      {view === "map" ? (
        <div className="space-y-2">
          <div className="relative">
            <MapRadar
              origin={origin}
              points={mapPoints}
              rings={origin ? [50, 100, 250] : []}
              radius={null}
              selected={shop}
              onSelect={(id) => { setShop(shop === id ? null : id); }}
              onMapClick={picking ? (lat, lon) => { saveOrigin({ lat: Number(lat.toFixed(4)), lon: Number(lon.toFixed(4)), label: "Lieferort (Karte)" }); setPicking(false); } : undefined}
              label="Karte: Shops mit Preisen"
              testId="prices-map"
            />
            <button type="button" onClick={() => setPicking(!picking)} className={cx("absolute right-3 top-3 z-[500] inline-flex items-center gap-1.5 rounded-full px-3 py-2 text-sm font-semibold shadow", picking ? "bg-petrol text-white" : "bg-white text-graphite")}>
              <MapPin size={16} aria-hidden /> {picking ? "Auf Karte tippen …" : "Lieferort setzen"}
            </button>
          </div>
          <p className="flex flex-wrap items-center gap-3 text-xs text-muted">
            <span className="inline-flex items-center gap-1"><span className="h-3 w-3 rounded-full bg-ok" /> mit Preisen (Anzahl)</span>
            <span className="inline-flex items-center gap-1"><span className="h-3 w-3 rounded-full bg-petrol" /> nur manuell</span>
            <span className="inline-flex items-center gap-1"><span className="h-3 w-3 rounded-full bg-muted" /> ohne Treffer</span>
            <span>Pin antippen = nur dieser Shop</span>
          </p>
        </div>
      ) : null}

      {/* Ergebnisse */}
      {file && sorted.length === 0 && (
        <div className="flex flex-col items-center gap-2 rounded-xl bg-white p-8 text-center ring-1 ring-line" data-testid="prices-empty">
          <SearchX size={36} className="text-muted" aria-hidden />
          <p className="font-semibold">{offers.length ? "Keine Treffer" : "Noch keine Shop-Preise"}</p>
          <p className="max-w-md text-sm text-muted">
            {offers.length ? "Filter lockern oder anders suchen." : "Der Preis-Sammler läuft 2× täglich. Sobald freigegebene Shops Preise öffentlich ausweisen, erscheinen sie hier."}
          </p>
          {activeFilters > 0 && <button type="button" onClick={reset} className="mt-1 rounded-full bg-petrol px-4 py-2 text-sm font-semibold text-white">Filter zurücksetzen</button>}
        </div>
      )}
      <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3" data-testid="prices-list">
        {sorted.slice(0, limit).map((o) => {
          const d = dist(o.shopId);
          return (
            <li key={o.id} className={cx("relative flex flex-col gap-2 rounded-xl bg-white p-4 shadow-sm ring-1", best.has(o.id) ? "ring-2 ring-ok" : "ring-line")} data-testid="price-card">
              {best.has(o.id) && <span className="absolute -top-2.5 left-3 inline-flex items-center gap-1 rounded-full bg-ok px-2 py-0.5 text-[11px] font-bold text-white" data-testid="price-best"><Trophy size={12} aria-hidden /> Günstigster</span>}
              <div className="flex items-center gap-2 text-xs">
                <button type="button" onClick={() => setShop(o.shopId)} className="inline-flex min-w-0 items-center gap-1 rounded-full bg-paper px-2 py-0.5 font-semibold text-graphite hover:bg-petrol/10" title="Nur diesen Shop">
                  <Store size={13} aria-hidden /> <span className="truncate">{shopName.get(o.shopId) ?? o.shopId}</span>
                </button>
                {d !== null && <span className="inline-flex items-center gap-0.5 text-muted"><MapPin size={12} aria-hidden />{Math.round(d)} km</span>}
                <span className="ml-auto inline-flex items-center gap-0.5 text-muted" title={`Gelesen: ${new Date(o.fetchedAt).toLocaleString("de-DE")}`}><Clock size={12} aria-hidden />{ageLabel(o.fetchedAt)}</span>
              </div>
              <p className="line-clamp-2 min-h-[2.5rem] text-sm font-medium leading-5" title={o.name ?? undefined}>
                {o.shape !== "OTHER" && SHAPES.find((s) => s.id === o.shape)?.icon && <AssetIcon name={SHAPES.find((s) => s.id === o.shape)!.icon!} size={16} className="mr-1 inline-block align-[-3px] text-petrol" />}
                {o.name ?? "Artikel ohne Namen"}
              </p>
              <div className="mt-auto flex items-end justify-between gap-2">
                <p className="leading-none">
                  {o.priceFrom && <span className="mr-1 text-xs text-muted">ab</span>}
                  <span className="text-2xl font-bold tabular-nums" data-testid="price-amount">{money(o.price, o.currency)}</span>
                  <span className={cx("ml-1 text-sm", o.unit === "unknown" ? "text-warn" : "text-muted")}>{UNIT_LABEL[o.unit]}</span>
                  <span className="mt-1 block">
                    <Badge tone={o.vat === "unknown" ? "warn" : "neutral"}>{VAT_LABEL[o.vat]}</Badge>
                    {o.currency && o.currency !== "EUR" && <Badge tone="warn" className="ml-1">{o.currency}</Badge>}
                    {o.variants && <Badge tone="info" className="ml-1" title="Mehrere Maße/Längen – Preis ist der niedrigste">{o.variants} Varianten</Badge>}
                  </span>
                </p>
                <span className="flex shrink-0 flex-col items-end gap-1.5">
                  <a href={o.url} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1.5 rounded-full bg-petrol px-4 py-2.5 text-sm font-semibold text-white hover:bg-petrol-dark" data-testid="price-order">
                    Bestellen <ExternalLink size={15} aria-hidden />
                  </a>
                  <button type="button" onClick={() => addToCart(o.name ?? o.url, o.url)} disabled={inCart(o.name ?? o.url)} className="inline-flex items-center gap-1 text-xs font-semibold text-petrol disabled:text-muted" data-testid="price-add-rfq">
                    {inCart(o.name ?? o.url) ? <><CheckCircle2 size={13} aria-hidden /> auf der Anfrageliste</> : <><Plus size={13} aria-hidden /> Zur Anfrage</>}
                  </button>
                </span>
              </div>
            </li>
          );
        })}
      </ul>
      {sorted.length > limit && (
        <div className="text-center">
          <button type="button" onClick={() => setLimit(limit + 60)} className="rounded-full bg-white px-5 py-2 text-sm font-semibold ring-1 ring-line hover:ring-petrol">Mehr anzeigen ({sorted.length - limit})</button>
        </div>
      )}

      {/* Ihre Kundenpreise (aus Angeboten/Kundenportal, nur lokal) */}
      {myPrices.length > 0 && (
        <section aria-labelledby="my-prices" className="rounded-2xl bg-petrol-soft/60 p-4 ring-1 ring-petrol/20" data-testid="prices-mine">
          <h2 id="my-prices" className="flex items-center gap-2 font-bold"><KeyRound size={18} className="text-petrol" aria-hidden /> Ihre Kundenpreise</h2>
          <p className="text-xs text-muted">Aus Ihren Angeboten und Kundenportalen. Nur in diesem Browser gespeichert, mit Datum.</p>
          <ul className="mt-2 divide-y divide-petrol/10">
            {myPrices.slice(0, 8).map((p) => (
              <li key={p.id} className="flex items-center gap-3 py-2 text-sm">
                <Link href={`/lieferant?id=${encodeURIComponent(p.supplierId)}`} className="w-40 shrink-0 truncate font-semibold hover:underline">{p.supplierName}</Link>
                <span className="min-w-0 flex-1 truncate">{p.text}</span>
                <span className="font-bold tabular-nums">{money(p.price, "EUR")} / {p.unit}</span>
                <span className="hidden text-xs text-muted sm:inline">{new Date(p.date).toLocaleDateString("de-DE")}</span>
              </li>
            ))}
          </ul>
        </section>
      )}

      {/* Preis auf Anfrage: Lieferanten ohne öffentliche Preise, die das Material führen */}
      {requestSuppliers.length > 0 && (
        <section aria-labelledby="on-request" className="rounded-2xl bg-white p-4 ring-1 ring-line sm:p-5" data-testid="prices-on-request">
          <div className="flex flex-wrap items-end justify-between gap-2">
            <div>
              <h2 id="on-request" className="flex items-center gap-2 font-bold"><MessageSquareText size={18} className="text-warn" aria-hidden /> Weitere Lieferanten – Preis auf Anfrage</h2>
              <p className="text-xs text-muted">Kein öffentlicher Preis. Ihren Preis bekommen Sie per Anfrage oder im Kundenkonto.{origin ? ` Sortiert nach Nähe zu ${origin.label}.` : ""}</p>
            </div>
            <Link href="/radar" className="inline-flex items-center gap-1 text-sm font-semibold text-petrol">Alle auf der Karte <ArrowRight size={14} aria-hidden /></Link>
          </div>
          <ul className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2 xl:grid-cols-3">
            {requestSuppliers.map(({ s, km }) => (
              <li key={s.id} className="flex min-w-0 items-center gap-3 rounded-xl bg-paper/60 p-3 ring-1 ring-line">
                <Monogram name={s.name} size={36} reference={s.reference} />
                <span className="min-w-0 flex-1">
                  <Link href={`/lieferant?id=${encodeURIComponent(s.id)}`} className="block truncate text-sm font-semibold hover:underline">{s.name}</Link>
                  <span className="mt-1 flex items-center gap-1.5 text-xs text-muted"><AccessIcons s={s} compact />{km !== null && <span>{Math.round(km)} km</span>}</span>
                </span>
                <button type="button" onClick={() => { if (q.trim()) addToCart(q.trim(), null); router.push(`/anfragen?s=${encodeURIComponent(s.id)}`); }} className="shrink-0 rounded-full bg-petrol px-3 py-1.5 text-xs font-semibold text-white" data-testid="request-supplier">Anfragen</button>
              </li>
            ))}
          </ul>
        </section>
      )}

      {/* Quellen */}
      <details className="rounded-xl bg-white p-4 ring-1 ring-line" data-testid="prices-sources">
        <summary className="flex cursor-pointer items-center gap-2 text-sm font-semibold">
          <Info size={16} aria-hidden className="text-petrol" /> Quellen & Regeln
          <span className="ml-auto inline-flex items-center gap-2 text-xs font-normal text-muted">
            <CheckCircle2 size={14} className="text-ok" aria-hidden /> {okShops.length}
            <Hand size={14} aria-hidden /> {(file?.shops ?? []).filter((s) => !s.auto).length}
            <Ban size={14} className="text-err" aria-hidden /> {(file?.shops ?? []).filter((s) => s.auto && s.state === "skipped").length}
          </span>
        </summary>
        <ul className="mt-3 grid gap-x-6 gap-y-1.5 text-sm sm:grid-cols-2">
          <li className="flex gap-2 sm:col-span-2 text-muted"><Info size={16} className="mt-0.5 shrink-0" aria-hidden /> Öffentlich ausgewiesene Preise, 2× täglich gelesen – nur wo robots.txt und AGB es zulassen. Kein Live-Preis, kein Bestand, keine Lieferzeit. Verbindlich ist nur der Shop.</li>
          {(file?.shops ?? []).map((s) => (
            <li key={s.id} className="flex items-start gap-2" title={s.stoppedBy ?? s.reason}>
              {!s.auto ? <Hand size={16} className="mt-0.5 shrink-0 text-muted" aria-label="nur manuell" /> : s.state === "skipped" ? <Ban size={16} className="mt-0.5 shrink-0 text-err" aria-label="gesperrt" /> : <CheckCircle2 size={16} className="mt-0.5 shrink-0 text-ok" aria-label="automatisch" />}
              <a href={s.base} target="_blank" rel="noopener noreferrer" className="font-medium hover:underline">{s.name}</a>
              <span className="ml-auto shrink-0 text-xs text-muted">{s.auto ? `${(file?.offers ?? []).filter((o) => o.shopId === s.id).length} Preise` : "manuell"}</span>
            </li>
          ))}
        </ul>
      </details>
    </div>
  );
}
