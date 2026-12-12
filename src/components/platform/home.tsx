"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import Image from "next/image";
import { useRouter } from "next/navigation";
import { Search, Radar, MessageSquareText, Tags, ArrowRight, Building2, MapPin, KeyRound, ShieldCheck, Sparkles, Send, Scale } from "lucide-react";
import { asset } from "../paths";
import { AssetIcon, cx } from "../ui";
import { useMarket, useSortedSuppliers } from "@/platform/market";
import { useOrigin } from "@/platform/store";
import { LocationPicker, Monogram, AccessIcons, TypeChip } from "./bits";

const EXAMPLES = ["Rundstahl Ø 40 S235", "Flachstahl 50x10", "Edelstahl Rohr 42,4x2", "Alu Blech 3 mm", "Vierkantrohr 40x40x3"];

const CATEGORIES = [
  { q: "Rundstahl", label: "Rundmaterial", icon: "round" },
  { q: "Flachstahl", label: "Flachmaterial", icon: "flat" },
  { q: "Vierkant", label: "Vierkant", icon: "square" },
  { q: "Rohr", label: "Rohre", icon: "pipe" },
  { q: "Sechskant", label: "Sechskant", icon: "hex" },
  { q: "Blech", label: "Bleche & Platten", icon: "plate" },
];
const GROUP_TILES = [
  { q: "Stahl", label: "Stahl", photo: "steel" },
  { q: "Edelstahl", label: "Edelstahl", photo: "stainless" },
  { q: "Aluminium", label: "Aluminium", photo: "aluminium" },
  { q: "Guss", label: "Guss", photo: "cast-iron" },
];

/** Zählt sanft hoch, sobald die echte Zahl feststeht (keine erfundenen Werte). */
function Counter({ value, loading }: { value: number; loading: boolean }) {
  const [shown, setShown] = useState(0);
  const from = useRef(0);
  useEffect(() => {
    if (loading) return;
    const reduce = typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    const start = performance.now();
    const a = from.current;
    let raf = 0;
    const tick = (t: number) => {
      const p = reduce ? 1 : Math.min(1, (t - start) / 900);
      const v = Math.round(a + (value - a) * (1 - Math.pow(1 - p, 3)));
      setShown(v);
      if (p < 1) raf = requestAnimationFrame(tick);
      else from.current = value;
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [value, loading]);
  return <span className="tabular-nums">{loading ? "–" : shown.toLocaleString("de-DE")}</span>;
}

export function PlatformHome() {
  const router = useRouter();
  const market = useMarket();
  const [origin] = useOrigin();
  const sorted = useSortedSuppliers(market, origin);
  const [q, setQ] = useState("");

  const stats = useMemo(() => {
    const sites = market.suppliers.reduce((n, s) => n + s.sites.length, 0);
    const shops = market.suppliers.filter((s) => s.priceCount > 0).length;
    return { suppliers: market.suppliers.length, sites, offers: market.offers.length, shops };
  }, [market]);

  function go(e: React.FormEvent) {
    e.preventDefault();
    router.push(`/preise${q.trim() ? `?q=${encodeURIComponent(q.trim())}` : ""}`);
  }

  const near = sorted.slice(0, 6);

  return (
    <div className="-mx-4 -mt-5 sm:-mx-6 lg:-mx-8 lg:-mt-8">
      {/* HERO */}
      <section className="relative isolate overflow-hidden bg-night text-white">
        <Image src={asset("/assets/photos/hero-warehouse.webp")} alt="" fill priority sizes="100vw" className="-z-20 object-cover opacity-35" />
        <div className="absolute inset-0 -z-10 bg-gradient-to-br from-night via-night/85 to-petrol/60" />
        <div aria-hidden className="mp-hero-radar pointer-events-none absolute -right-32 -top-32 -z-10 hidden h-[560px] w-[560px] md:block" />
        <div className="mx-auto max-w-[1180px] px-4 pb-14 pt-10 sm:px-6 sm:pt-14 lg:px-8 lg:pb-20 lg:pt-20">
          <p className="inline-flex items-center gap-2 rounded-full bg-white/10 px-3 py-1 text-xs font-semibold text-[#9BCBC7] ring-1 ring-white/15">
            <Sparkles size={14} aria-hidden /> Materialeinkauf für Süddeutschland, Österreich & Schweiz
          </p>
          <h1 className="mt-4 max-w-3xl text-white text-[2rem] font-bold leading-[1.1] tracking-tight sm:text-5xl lg:text-6xl">
            Ein Suchfeld. <span className="text-[#9BCBC7]">Alle Lieferanten.</span> Der beste Preis.
          </h1>
          <p className="mt-4 max-w-2xl text-base text-white/80 sm:text-lg">
            Öffentliche Shop-Preise vergleichen, Lieferanten im Umkreis auf der Karte finden und Anfragen mit fertigen Vorlagen direkt an den Verkauf senden. Bestellt wird immer beim Lieferanten selbst.
          </p>

          <form onSubmit={go} role="search" className="mt-7 max-w-3xl">
            <div className="flex items-center gap-2 rounded-2xl bg-white p-2 shadow-2xl ring-1 ring-black/5">
              <Search size={22} aria-hidden className="ml-2 shrink-0 text-muted" />
              <label htmlFor="home-q" className="sr-only">Material suchen</label>
              <input
                id="home-q"
                value={q}
                onChange={(e) => setQ(e.target.value)}
                placeholder="z. B. Rundstahl Ø 40 S235"
                className="min-w-0 flex-1 bg-transparent py-2.5 text-base text-graphite outline-none placeholder:text-muted sm:text-lg"
                data-testid="home-search"
                autoComplete="off"
              />
              <button type="submit" className="inline-flex shrink-0 items-center gap-2 rounded-xl bg-petrol px-4 py-3 font-semibold text-white hover:bg-petrol-dark sm:px-6">
                <span className="hidden sm:inline">Preise vergleichen</span>
                <ArrowRight size={18} aria-hidden />
              </button>
            </div>
          </form>
          <div className="mt-3 flex flex-wrap items-center gap-2">
            <LocationPicker dark />
            {EXAMPLES.map((ex) => (
              <Link key={ex} href={`/preise?q=${encodeURIComponent(ex)}`} className="hidden rounded-full bg-white/10 px-3 py-1.5 text-sm text-white/85 ring-1 ring-white/15 hover:bg-white/20 sm:inline-block">
                {ex}
              </Link>
            ))}
          </div>

          {/* Echte Zahlen aus den Datendateien */}
          <dl className="mt-10 grid max-w-3xl grid-cols-3 gap-3" data-testid="home-stats">
            {[
              { label: "Lieferanten", v: stats.suppliers, icon: Building2 },
              { label: "Standorte auf der Karte", v: stats.sites, icon: MapPin },
              { label: "öffentliche Shop-Preise", v: stats.offers, icon: Tags },
            ].map((x) => (
              <div key={x.label} className="rounded-2xl bg-white/[0.07] p-3 ring-1 ring-white/10 backdrop-blur sm:p-4">
                <dt className="flex items-center gap-1.5 text-[11px] font-medium text-white/65 sm:text-xs"><x.icon size={14} aria-hidden /> {x.label}</dt>
                <dd className="mt-1 text-2xl font-bold sm:text-4xl"><Counter value={x.v} loading={market.loading} /></dd>
              </div>
            ))}
          </dl>
        </div>
      </section>

      <div className="mx-auto max-w-[1180px] space-y-14 px-4 py-10 sm:px-6 lg:px-8 lg:py-14">
        {/* DREI WEGE */}
        <section aria-labelledby="ways">
          <h2 id="ways" className="text-2xl font-bold tracking-tight sm:text-3xl">So kommen Sie zum Material</h2>
          <p className="mt-1 text-muted">Drei Wege zum Preis, alle an einem Ort. Wir zeigen nur, was belegt ist.</p>
          <div className="mt-6 grid gap-4 md:grid-cols-3">
            {[
              { href: "/preise", icon: Tags, tone: "bg-ok-soft text-ok", title: "1 · Öffentliche Preise vergleichen", text: "Listenpreise aus den Online-Shops der Händler, mit Datum, Einheit und MwSt.-Hinweis. Der günstigste vergleichbare Preis ist markiert.", cta: "Zum Preisvergleich" },
              { href: "/lieferanten", icon: KeyRound, tone: "bg-petrol-soft text-petrol", title: "2 · Kundenpreise freischalten", text: "Viele Händler zeigen Ihre echten Konditionen erst nach Registrierung. Wir verlinken das Kundenkonto und merken uns Ihre Angebotspreise.", cta: "Lieferanten ansehen" },
              { href: "/anfragen", icon: MessageSquareText, tone: "bg-warn-soft text-warn", title: "3 · Anfrage an mehrere senden", text: "Material auf die Liste, Lieferanten wählen, Vorlage aussuchen. Die Anfrage geht per E-Mail direkt an den Verkauf. Angebote tragen Sie ein und vergleichen sie.", cta: "Anfrage starten" },
            ].map((w) => (
              <Link key={w.href} href={w.href} className="group flex flex-col rounded-2xl bg-white p-5 shadow-sm ring-1 ring-line transition hover:-translate-y-0.5 hover:shadow-lg hover:ring-petrol">
                <span className={cx("grid h-11 w-11 place-items-center rounded-xl", w.tone)}><w.icon size={22} aria-hidden /></span>
                <h3 className="mt-4 text-lg font-bold">{w.title}</h3>
                <p className="mt-1.5 flex-1 text-sm text-muted">{w.text}</p>
                <span className="mt-4 inline-flex items-center gap-1 text-sm font-semibold text-petrol">{w.cta} <ArrowRight size={16} className="transition group-hover:translate-x-1" aria-hidden /></span>
              </Link>
            ))}
          </div>
        </section>

        {/* KATEGORIEN */}
        <section aria-labelledby="cats">
          <div className="flex items-end justify-between gap-3">
            <div>
              <h2 id="cats" className="text-2xl font-bold tracking-tight sm:text-3xl">Material finden</h2>
              <p className="mt-1 text-muted">Werkstoff oder Form antippen, dann direkt vergleichen.</p>
            </div>
          </div>
          <div className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-4">
            {GROUP_TILES.map((g) => (
              <Link key={g.q} href={`/preise?q=${encodeURIComponent(g.q)}`} className="group relative block aspect-[4/3] overflow-hidden rounded-2xl ring-1 ring-line">
                <Image src={asset(`/assets/photos/${g.photo}.webp`)} alt="" fill sizes="(min-width: 640px) 25vw, 50vw" className="object-cover transition duration-500 group-hover:scale-105" />
                <span className="absolute inset-0 bg-gradient-to-t from-night/85 via-night/20 to-transparent" />
                <span className="absolute bottom-3 left-3 text-lg font-bold text-white">{g.label}</span>
              </Link>
            ))}
          </div>
          <div className="mt-3 grid grid-cols-3 gap-2 sm:grid-cols-6">
            {CATEGORIES.map((c) => (
              <Link key={c.q} href={`/preise?q=${encodeURIComponent(c.q)}`} className="flex flex-col items-center gap-2 rounded-xl bg-white p-3 text-center text-sm font-medium ring-1 ring-line hover:ring-petrol">
                <AssetIcon name={c.icon} size={30} />
                {c.label}
              </Link>
            ))}
          </div>
        </section>

        {/* RADAR-TEASER */}
        <section aria-labelledby="near" className="overflow-hidden rounded-3xl bg-night text-white ring-1 ring-night">
          <div className="grid gap-0 lg:grid-cols-[1fr_1.1fr]">
            <div className="p-6 sm:p-8">
              <p className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#9BCBC7]"><Radar size={16} aria-hidden /> Lieferanten-Radar</p>
              <h2 id="near" className="mt-2 text-white text-2xl font-bold sm:text-3xl">Wer liefert in Ihrer Nähe?</h2>
              <p className="mt-2 text-white/75">Echte Karte (OpenStreetMap) mit allen bekannten Standorten. Umkreis wählen, Lieferant antippen, direkt anrufen, mailen oder anfragen.</p>
              <div className="mt-4 flex flex-wrap gap-2">
                <LocationPicker dark />
                <Link href="/radar" className="inline-flex items-center gap-1.5 rounded-full bg-petrol px-4 py-2 text-sm font-semibold text-white hover:bg-petrol-dark" data-testid="home-radar-link">
                  Radar öffnen <ArrowRight size={16} aria-hidden />
                </Link>
              </div>
            </div>
            <ul className="divide-y divide-white/10 bg-white/[0.04]" aria-label="Lieferanten in der Nähe">
              {market.loading && <li className="p-5 text-white/60">Lade Lieferanten …</li>}
              {near.map(({ s, km, site }) => (
                <li key={s.id}>
                  <Link href={`/lieferant?id=${encodeURIComponent(s.id)}`} className="flex items-center gap-3 px-5 py-3 hover:bg-white/[0.06]">
                    <Monogram name={s.name} size={36} reference={s.reference} />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-semibold">{s.name}</span>
                      <span className="block truncate text-xs text-white/60">{site ? `${site.zip ? `${site.zip} ` : ""}${site.city}` : "Standort unbekannt"}</span>
                    </span>
                    <span className="shrink-0 text-right text-sm font-semibold text-[#9BCBC7]">{km !== null ? `${Math.round(km)} km` : ""}</span>
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        </section>

        {/* LIEFERANTEN */}
        <section aria-labelledby="sup">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div>
              <h2 id="sup" className="text-2xl font-bold tracking-tight sm:text-3xl">Lieferanten auf der Plattform</h2>
              <p className="mt-1 text-muted">Händler, Hersteller und Online-Shops. Angaben mit Quelle, ohne Logos.</p>
            </div>
            <Link href="/lieferanten" className="inline-flex items-center gap-1 text-sm font-semibold text-petrol">Alle ansehen <ArrowRight size={16} aria-hidden /></Link>
          </div>
          <div className="mt-6 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {sorted.slice(0, 9).map(({ s, km }) => (
              <Link key={s.id} href={`/lieferant?id=${encodeURIComponent(s.id)}`} className="flex min-w-0 gap-3 rounded-2xl bg-white p-4 ring-1 ring-line hover:shadow-md hover:ring-petrol">
                <Monogram name={s.name} reference={s.reference} />
                <span className="min-w-0 flex-1">
                  <span className="flex items-center gap-2"><span className="truncate font-semibold">{s.name}</span></span>
                  <span className="mt-0.5 flex flex-wrap items-center gap-1.5 text-xs text-muted"><TypeChip s={s} />{s.country && <span>{s.country}</span>}{km !== null && <span>· {Math.round(km)} km</span>}</span>
                  <span className="mt-2 block"><AccessIcons s={s} compact /></span>
                </span>
              </Link>
            ))}
          </div>
        </section>

        {/* VERTRAUEN */}
        <section aria-labelledby="trust" className="grid gap-4 rounded-3xl bg-paper p-6 ring-1 ring-line sm:p-8 md:grid-cols-3">
          <h2 id="trust" className="sr-only">Grundsätze</h2>
          {[
            { icon: ShieldCheck, t: "Keine erfundenen Preise", d: "Nur öffentlich angezeigte Shop-Preise oder Angebote, die Sie selbst eintragen. Fehlt ein Preis, steht dort „auf Anfrage“." },
            { icon: Send, t: "Direkt beim Lieferanten", d: "Anfragen und Bestellungen gehen von Ihrem E-Mail-Programm direkt an den Lieferanten. Kein Zwischenhändler." },
            { icon: Scale, t: "Fair vergleichen", d: "Einheit, MwSt. und Stand sind immer sichtbar. Verglichen wird nur, was wirklich vergleichbar ist." },
          ].map((x) => (
            <div key={x.t} className="flex gap-3">
              <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-white text-petrol ring-1 ring-line"><x.icon size={20} aria-hidden /></span>
              <div>
                <h3 className="font-bold">{x.t}</h3>
                <p className="mt-0.5 text-sm text-muted">{x.d}</p>
              </div>
            </div>
          ))}
        </section>

        <p className="text-center text-sm text-muted">
          Eigene Stückliste mit Demo-Angeboten durchrechnen? <Link href="/projekt" className="font-semibold text-petrol underline">Zum Projekt-Rechner</Link>
        </p>
      </div>
    </div>
  );
}
