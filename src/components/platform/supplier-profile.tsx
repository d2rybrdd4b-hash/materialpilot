"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { ArrowLeft, ExternalLink, MapPin, Mail, Phone, KeyRound, Tags, MessageSquareText, CheckCircle2, Trash2 } from "lucide-react";
import { Badge, cx } from "../ui";
import { MapRadar, type MapPoint } from "../radar/map-radar";
import { useMarket, nearest, SUPPLIER_TYPE_SHORT } from "@/platform/market";
import { useOrigin, useSender, useCustomerPrices, useCart, uid, UNITS, type CustomerPrice } from "@/platform/store";
import { OFFER_GROUP_LABEL, UNIT_LABEL, VAT_LABEL, ageLabel } from "@/domain/shop-prices";
import { Monogram, ContactButtons, TypeChip } from "./bits";

function host(u: string): string {
  try {
    return new URL(u).hostname.replace(/^www\./, "");
  } catch {
    return u;
  }
}
export const euro = (v: string, max = 2) => {
  const n = Number(v.replace(",", "."));
  return Number.isFinite(n) ? new Intl.NumberFormat("de-DE", { style: "currency", currency: "EUR", maximumFractionDigits: max }).format(n) : v;
};

export function SupplierProfile() {
  const params = useSearchParams();
  const id = params.get("id") ?? "";
  const router = useRouter();
  const market = useMarket();
  const [origin] = useOrigin();
  const [sender, setSender] = useSender();
  const [prices, setPrices] = useCustomerPrices();
  const [, setCart] = useCart();
  const [form, setForm] = useState({ text: "", price: "", unit: "kg" as CustomerPrice["unit"] });
  const s = market.suppliers.find((x) => x.id === id) ?? null;

  const offers = useMemo(() => market.offers.filter((o) => o.shopId === id).slice(0, 12), [market.offers, id]);
  const mine = prices.filter((p) => p.supplierId === id);
  const points: MapPoint[] = useMemo(
    () => (s?.sites ?? []).map((site, i) => ({ id: String(i), lat: site.lat, lon: site.lon, name: `${site.zip} ${site.city}`.trim(), pill: null, tone: "plain" as const, demo: false, reference: false, dim: false })),
    [s],
  );

  if (market.loading) return <p className="text-muted">Lade Lieferant …</p>;
  if (!s)
    return (
      <div className="space-y-3">
        <h1 className="text-2xl font-bold">Lieferant nicht gefunden</h1>
        <Link href="/radar" className="font-semibold text-petrol underline">Zum Lieferanten-Radar</Link>
      </div>
    );

  const near = nearest(s, origin);
  const kd = sender.customerNumbers[s.id] ?? "";
  const accountUrl = s.portalUrl ?? s.shopUrl;

  function savePrice(e: React.FormEvent) {
    e.preventDefault();
    if (!s || !form.text.trim() || !(Number(form.price.replace(",", ".")) > 0)) return;
    setPrices((old) => [{ id: uid(), supplierId: s.id, supplierName: s.name, text: form.text.trim(), price: form.price.replace(",", "."), unit: form.unit, source: "portal", date: new Date().toISOString(), rfqId: null }, ...old]);
    setForm({ ...form, text: "", price: "" });
  }

  return (
    <div className="space-y-6">
      <Link href="/radar" className="inline-flex items-center gap-1 text-sm text-muted hover:text-graphite"><ArrowLeft size={16} aria-hidden /> Radar</Link>

      <header className="flex flex-wrap items-start gap-4 rounded-3xl bg-white p-5 ring-1 ring-line sm:p-6">
        <Monogram name={s.name} size={64} reference={s.reference} />
        <div className="min-w-0 flex-1">
          <h1 className="text-2xl font-bold tracking-tight sm:text-3xl" data-testid="supplier-name">{s.name}</h1>
          <p className="mt-1 flex flex-wrap items-center gap-2 text-sm text-muted">
            <TypeChip s={s} />
            {s.country && <span>{s.country}</span>}
            {s.groups.map((g) => <span key={g} className="rounded-full bg-paper px-2 py-0.5 text-xs ring-1 ring-line">{OFFER_GROUP_LABEL[g]}</span>)}
          </p>
          {near.site && (
            <p className="mt-2 flex items-center gap-1.5 text-sm"><MapPin size={15} className="text-petrol" aria-hidden />{near.site.street ? `${near.site.street}, ` : ""}{near.site.zip} {near.site.city}{near.km !== null && <strong className="text-petrol"> · {Math.round(near.km)} km</strong>}</p>
          )}
          <div className="mt-4"><ContactButtons s={s} onRequest={() => router.push(`/anfragen?s=${encodeURIComponent(s.id)}`)} /></div>
        </div>
      </header>

      {/* Drei Preis-Wege */}
      <section aria-labelledby="pw" className="grid gap-3 md:grid-cols-3">
        <h2 id="pw" className="sr-only">Wie Sie an Preise kommen</h2>
        <div className={cx("rounded-2xl p-4 ring-1", s.priceCount ? "bg-ok-soft/60 ring-ok/30" : "bg-white ring-line")}>
          <p className="flex items-center gap-2 font-bold"><Tags size={18} className="text-ok" aria-hidden /> Öffentliche Preise</p>
          <p className="mt-1 text-sm text-muted">{s.priceCount ? `${s.priceCount} Preise aus dem Online-Shop, automatisch gelesen.` : "Keine öffentlich lesbaren Preise (Login, „auf Anfrage“ oder nicht erlaubt)."}</p>
          {s.priceCount > 0 && <Link href={`/preise?shop=${encodeURIComponent(s.id)}`} className="mt-2 inline-block text-sm font-semibold text-petrol underline">Alle Preise ansehen</Link>}
        </div>
        <div className={cx("rounded-2xl p-4 ring-1", s.portalUrl || s.shopUrl ? "bg-petrol-soft/60 ring-petrol/30" : "bg-white ring-line")}>
          <p className="flex items-center gap-2 font-bold"><KeyRound size={18} className="text-petrol" aria-hidden /> Ihr Kundenpreis</p>
          <p className="mt-1 text-sm text-muted">Nach Registrierung zeigt der Lieferant Ihre Konditionen. Eingetragene Preise bleiben nur in diesem Browser.</p>
          {accountUrl && (
            <a href={accountUrl} target="_blank" rel="noopener noreferrer" className="mt-2 inline-flex items-center gap-1 text-sm font-semibold text-petrol underline">Kundenkonto öffnen <ExternalLink size={13} aria-hidden /></a>
          )}
        </div>
        <div className="rounded-2xl bg-warn-soft/60 p-4 ring-1 ring-warn/30">
          <p className="flex items-center gap-2 font-bold"><MessageSquareText size={18} className="text-warn" aria-hidden /> Preis auf Anfrage</p>
          <p className="mt-1 text-sm text-muted">Anfrage mit Vorlage direkt an den Verkauf. Das Angebot tragen Sie danach ein.</p>
          <Link href={`/anfragen?s=${encodeURIComponent(s.id)}`} className="mt-2 inline-block text-sm font-semibold text-petrol underline">Anfrage vorbereiten</Link>
        </div>
      </section>

      <div className="grid gap-6 lg:grid-cols-[1.2fr_1fr]">
        <div className="space-y-6">
          {offers.length > 0 && (
            <section aria-labelledby="op" className="rounded-2xl bg-white p-4 ring-1 ring-line sm:p-5">
              <h2 id="op" className="font-bold">Aktuelle Shop-Preise</h2>
              <ul className="mt-3 divide-y divide-line">
                {offers.map((o) => (
                  <li key={o.url + o.name} className="flex items-center gap-3 py-2 text-sm">
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-medium">{o.name}</span>
                      <span className="text-xs text-muted">{UNIT_LABEL[o.unit]} · {VAT_LABEL[o.vat]} · {ageLabel(o.fetchedAt)}</span>
                    </span>
                    <span className="shrink-0 font-bold">{o.priceFrom ? "ab " : ""}{euro(o.price)}</span>
                    <button type="button" className="shrink-0 rounded-full px-2 py-1 text-xs font-semibold text-petrol ring-1 ring-line hover:ring-petrol" onClick={() => setCart((c) => [...c, { id: uid(), text: o.name ?? "Artikel laut Shop-Link", qty: "", unit: "Stk", note: "", refUrl: o.url }])} title="Auf die Anfrageliste">
                      + Liste
                    </button>
                  </li>
                ))}
              </ul>
            </section>
          )}

          <section aria-labelledby="cp" className="rounded-2xl bg-white p-4 ring-1 ring-line sm:p-5" data-testid="customer-prices">
            <h2 id="cp" className="font-bold">Meine Preise bei {s.name}</h2>
            <p className="text-sm text-muted">Aus Angeboten oder dem Kundenportal. Nur in diesem Browser gespeichert.</p>
            <form onSubmit={savePrice} className="mt-3 grid grid-cols-[1fr_88px_72px_auto] gap-2">
              <label className="sr-only" htmlFor="cp-t">Artikel</label>
              <input id="cp-t" value={form.text} onChange={(e) => setForm({ ...form, text: e.target.value })} placeholder="Artikel, z. B. Rund 40 S235" className="min-w-0 rounded-lg px-3 py-2 text-sm ring-1 ring-line" />
              <label className="sr-only" htmlFor="cp-p">Preis in Euro netto</label>
              <input id="cp-p" value={form.price} onChange={(e) => setForm({ ...form, price: e.target.value })} inputMode="decimal" placeholder="€ netto" className="min-w-0 rounded-lg px-3 py-2 text-sm ring-1 ring-line" />
              <label className="sr-only" htmlFor="cp-u">Einheit</label>
              <select id="cp-u" value={form.unit} onChange={(e) => setForm({ ...form, unit: e.target.value as CustomerPrice["unit"] })} className="rounded-lg px-2 py-2 text-sm ring-1 ring-line">
                {UNITS.map((u) => <option key={u}>{u}</option>)}
              </select>
              <button type="submit" className="rounded-lg bg-petrol px-3 text-sm font-semibold text-white">Speichern</button>
            </form>
            <ul className="mt-3 divide-y divide-line">
              {mine.length === 0 && <li className="py-2 text-sm text-muted">Noch keine eigenen Preise.</li>}
              {mine.map((p) => (
                <li key={p.id} className="flex items-center gap-3 py-2 text-sm">
                  <CheckCircle2 size={16} className="text-petrol" aria-hidden />
                  <span className="min-w-0 flex-1 truncate">{p.text}</span>
                  <Badge tone="petrol">{p.source === "offer" ? "Angebot" : p.source === "portal" ? "Kundenportal" : "manuell"}</Badge>
                  <span className="font-bold">{euro(p.price)} / {p.unit}</span>
                  <span className="hidden text-xs text-muted sm:inline">{new Date(p.date).toLocaleDateString("de-DE")}</span>
                  <button type="button" onClick={() => setPrices((old) => old.filter((x) => x.id !== p.id))} aria-label="Preis löschen" className="text-muted hover:text-err"><Trash2 size={15} aria-hidden /></button>
                </li>
              ))}
            </ul>
            <div className="mt-4 border-t border-line pt-3">
              <label htmlFor="kd" className="text-sm font-medium">Meine Kundennummer bei {s.name}</label>
              <input id="kd" value={kd} onChange={(e) => setSender({ ...sender, customerNumbers: { ...sender.customerNumbers, [s.id]: e.target.value } })} placeholder="wird in Anfragen eingesetzt" className="mt-1 w-full rounded-lg px-3 py-2 text-sm ring-1 ring-line sm:w-64" />
            </div>
          </section>
        </div>

        <div className="space-y-6">
          {points.length > 0 && (
            <section aria-labelledby="st">
              <h2 id="st" className="mb-2 font-bold">Standorte ({s.sites.length})</h2>
              <MapRadar origin={origin} points={points} rings={[]} radius={null} selected={null} onSelect={() => {}} label={`Standorte von ${s.name}`} testId="supplier-map" />
              <ul className="mt-3 space-y-1.5 text-sm">
                {s.sites.map((site, i) => (
                  <li key={i} className="flex items-start gap-2">
                    <MapPin size={15} className="mt-0.5 shrink-0 text-petrol" aria-hidden />
                    <span className="flex-1">{site.street ? `${site.street}, ` : ""}{site.zip} {site.city}{!site.exact && <span className="text-xs text-muted"> (ungefähr)</span>}</span>
                    {site.source && <a href={site.source} target="_blank" rel="noopener noreferrer" className="text-xs text-muted underline">Quelle</a>}
                  </li>
                ))}
              </ul>
            </section>
          )}
          <section aria-labelledby="kt" className="rounded-2xl bg-white p-4 ring-1 ring-line">
            <h2 id="kt" className="font-bold">Kontakt (öffentlich angegeben)</h2>
            <ul className="mt-2 space-y-1.5 text-sm">
              {s.emails.map((m) => (
                <li key={m.address} className="flex items-center gap-2"><Mail size={15} className="text-petrol" aria-hidden /><a href={`mailto:${m.address}`} className="flex-1 underline">{m.address}</a><a href={m.sourceUrl} target="_blank" rel="noopener noreferrer" className="text-xs text-muted underline">Quelle</a></li>
              ))}
              {s.phones.map((p) => (
                <li key={p.number} className="flex items-center gap-2"><Phone size={15} className="text-petrol" aria-hidden /><a href={`tel:${p.number.replace(/[^\d+]/g, "")}`} className="flex-1 underline">{p.number}</a><a href={p.sourceUrl} target="_blank" rel="noopener noreferrer" className="text-xs text-muted underline">Quelle</a></li>
              ))}
              {s.website && (
                <li className="flex items-center gap-2"><ExternalLink size={15} className="text-petrol" aria-hidden /><a href={s.website} target="_blank" rel="noopener noreferrer" className="underline">{host(s.website)}</a></li>
              )}
              {!s.emails.length && !s.phones.length && <li className="text-muted">Kontaktdaten bitte auf der Website des Lieferanten nachsehen.</li>}
            </ul>
            <p className="mt-3 text-xs text-muted">{s.verifiedAt ? `Zuletzt automatisch geprüft: ${new Date(s.verifiedAt).toLocaleDateString("de-DE")}.` : "Noch nicht automatisch geprüft."} Nur Firmen-Sammeladressen, keine Personen. {SUPPLIER_TYPE_SHORT[s.type]}.</p>
          </section>
        </div>
      </div>
    </div>
  );
}
