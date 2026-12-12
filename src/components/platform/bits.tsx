"use client";

import { useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { LocateFixed, MapPin, Search, Loader2, X, Globe, Mail, Phone, ShoppingCart, KeyRound, Tags, MessageSquareText } from "lucide-react";
import { cx } from "../ui";
import { useOrigin, useCart } from "@/platform/store";
import { priceAccess, SUPPLIER_TYPE_SHORT, type MarketSupplier } from "@/platform/market";

/** Monogramm statt Firmenlogo (keine Händlerlogos verwenden). */
export function Monogram({ name, size = 40, reference = false }: { name: string; size?: number; reference?: boolean }) {
  const letters = name.replace(/\(.*?\)/g, "").split(/[\s+–-]+/).filter((w) => /^[A-Za-zÄÖÜäöü]/.test(w)).slice(0, 2).map((w) => w[0]!.toUpperCase()).join("");
  let h = 0;
  for (const c of name) h = (h * 31 + c.charCodeAt(0)) % 360;
  return (
    <span
      aria-hidden
      className={cx("grid shrink-0 place-items-center rounded-xl font-bold text-white shadow-sm", reference && "ring-2 ring-[#9BCBC7] ring-offset-1")}
      style={{ width: size, height: size, fontSize: size * 0.38, background: `linear-gradient(135deg, hsl(${h} 38% 34%), hsl(${(h + 40) % 360} 42% 24%))` }}
    >
      {letters || "?"}
    </span>
  );
}

export function TypeChip({ s }: { s: MarketSupplier }) {
  return <span className="rounded-full bg-paper px-2 py-0.5 text-[11px] font-semibold text-muted ring-1 ring-line">{SUPPLIER_TYPE_SHORT[s.type]}</span>;
}

/** Drei Wege zum Preis – nur angezeigt, was belegt ist. */
export function AccessIcons({ s, compact = false }: { s: MarketSupplier; compact?: boolean }) {
  const a = priceAccess(s);
  const items = [
    { on: a.publicPrices, icon: Tags, label: `${s.priceCount} Shop-Preise`, short: String(s.priceCount), cls: "bg-ok-soft text-ok" },
    { on: a.account, icon: KeyRound, label: "Kundenpreise nach Registrierung", short: "Konto", cls: "bg-petrol-soft text-petrol" },
    { on: a.request, icon: MessageSquareText, label: "Preis auf Anfrage", short: "Anfrage", cls: "bg-warn-soft text-warn" },
  ].filter((x) => x.on);
  return (
    <span className="inline-flex flex-wrap gap-1">
      {items.map((x) => (
        <span key={x.label} title={x.label} className={cx("inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-semibold", x.cls)}>
          <x.icon size={12} aria-hidden /> {compact ? x.short : x.label}
        </span>
      ))}
    </span>
  );
}

export function ContactButtons({ s, onRequest }: { s: MarketSupplier; onRequest?: () => void }) {
  const mail = s.emails[0];
  const tel = s.phones[0];
  const btn = "inline-flex items-center gap-1.5 rounded-full px-3 py-2 text-sm font-semibold ring-1";
  return (
    <div className="flex flex-wrap gap-1.5">
      {onRequest && (
        <button type="button" onClick={onRequest} className={cx(btn, "bg-petrol text-white ring-petrol hover:bg-petrol-dark")} data-testid="supplier-request">
          <MessageSquareText size={15} aria-hidden /> Anfragen
        </button>
      )}
      {s.shopUrl && (
        <a href={s.shopUrl} target="_blank" rel="noopener noreferrer" className={cx(btn, "bg-white text-graphite ring-line hover:ring-petrol")}>
          <ShoppingCart size={15} aria-hidden /> Shop
        </a>
      )}
      {s.portalUrl && (
        <a href={s.portalUrl} target="_blank" rel="noopener noreferrer" className={cx(btn, "bg-white text-graphite ring-line hover:ring-petrol")} title="Registrieren/Anmelden beim Lieferanten – dort gelten Ihre Kundenpreise">
          <KeyRound size={15} aria-hidden /> Kundenkonto
        </a>
      )}
      {mail && (
        <a href={`mailto:${mail.address}`} className={cx(btn, "bg-white text-graphite ring-line hover:ring-petrol")} title={`${mail.address} (Quelle: ${mail.sourceUrl})`}>
          <Mail size={15} aria-hidden /> <span className="sr-only">E-Mail</span>
        </a>
      )}
      {tel && (
        <a href={`tel:${tel.number.replace(/[^\d+]/g, "")}`} className={cx(btn, "bg-white text-graphite ring-line hover:ring-petrol")} title={`${tel.number} (Quelle: ${tel.sourceUrl})`}>
          <Phone size={15} aria-hidden /> <span className="sr-only">Anrufen</span>
        </a>
      )}
      {s.website && (
        <a href={s.website} target="_blank" rel="noopener noreferrer" className={cx(btn, "bg-white text-graphite ring-line hover:ring-petrol")}>
          <Globe size={15} aria-hidden /> <span className="sr-only">Website</span>
        </a>
      )}
    </div>
  );
}

/**
 * Lieferort: PLZ/Ort-Suche (OpenStreetMap Nominatim, nur auf Knopfdruck), Gerätestandort oder Klick auf die Karte.
 */
export function LocationPicker({ className, dark = false }: { className?: string; dark?: boolean }) {
  const [origin, setOrigin] = useOrigin();
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);

  async function search(e: React.FormEvent) {
    e.preventDefault();
    if (!q.trim()) return;
    setBusy(true);
    setMsg(null);
    try {
      const r = await fetch(`https://nominatim.openstreetmap.org/search?format=jsonv2&limit=1&countrycodes=de,at,ch,li,it,fr,cz&q=${encodeURIComponent(q.trim())}`, { headers: { Accept: "application/json" } });
      const hit = ((await r.json()) as Array<{ lat: string; lon: string; display_name: string }>)[0];
      if (!hit) setMsg("Nicht gefunden – anders schreiben oder Standort nutzen.");
      else {
        setOrigin({ lat: Number(Number(hit.lat).toFixed(4)), lon: Number(Number(hit.lon).toFixed(4)), label: q.trim() });
        setOpen(false);
      }
    } catch {
      setMsg("Ortssuche nicht erreichbar – Standort nutzen oder auf die Karte tippen.");
    } finally {
      setBusy(false);
    }
  }
  function gps() {
    setMsg(null);
    if (!("geolocation" in navigator)) return setMsg("Standort im Browser nicht verfügbar.");
    setBusy(true);
    navigator.geolocation.getCurrentPosition(
      (p) => {
        setOrigin({ lat: Number(p.coords.latitude.toFixed(4)), lon: Number(p.coords.longitude.toFixed(4)), label: "Mein Standort" });
        setBusy(false);
        setOpen(false);
      },
      () => {
        setBusy(false);
        setMsg("Standort nicht freigegeben – PLZ eingeben.");
      },
      { timeout: 10000, maximumAge: 600000 },
    );
  }
  return (
    <div className={cx("relative", className)}>
      <button type="button" onClick={() => setOpen(!open)} className={cx("inline-flex items-center gap-1.5 rounded-full px-3 py-2 text-sm font-semibold ring-1", dark ? "bg-white/10 text-white ring-white/25 hover:bg-white/20" : "bg-white text-graphite ring-line hover:ring-petrol")} data-testid="location-chip" aria-expanded={open}>
        <MapPin size={16} aria-hidden className={dark ? "text-[#9BCBC7]" : "text-petrol"} />
        {origin ? origin.label : "Lieferort wählen"}
      </button>
      {open && (
        <div className="absolute left-0 top-full z-[1200] mt-2 w-[min(92vw,340px)] rounded-2xl bg-white p-3 text-graphite shadow-xl ring-1 ring-line">
          <form onSubmit={search} className="flex gap-2">
            <label className="sr-only" htmlFor="loc-q">PLZ oder Ort</label>
            <input id="loc-q" autoFocus value={q} onChange={(e) => setQ(e.target.value)} placeholder="PLZ oder Ort, z. B. 87663" className="min-w-0 flex-1 rounded-lg px-3 py-2 ring-1 ring-line focus:ring-2 focus:ring-petrol" data-testid="location-input" />
            <button type="submit" disabled={busy} className="inline-flex items-center rounded-lg bg-petrol px-3 text-white" aria-label="Ort suchen">
              {busy ? <Loader2 size={16} className="animate-spin" aria-hidden /> : <Search size={16} aria-hidden />}
            </button>
          </form>
          <div className="mt-2 flex items-center gap-2">
            <button type="button" onClick={gps} className="inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-sm font-medium ring-1 ring-line hover:ring-petrol"><LocateFixed size={15} aria-hidden /> Mein Standort</button>
            {origin && <button type="button" onClick={() => { setOrigin(null); setOpen(false); }} className="ml-auto inline-flex items-center gap-1 text-sm text-muted hover:text-err"><X size={14} aria-hidden /> entfernen</button>}
          </div>
          {msg && <p className="mt-2 text-xs text-warn">{msg}</p>}
          <p className="mt-2 text-[11px] text-muted">Ortssuche: OpenStreetMap Nominatim (nur beim Klick auf Suchen). Gespeichert nur in diesem Browser.</p>
        </div>
      )}
    </div>
  );
}

/** Schwebende Leiste: Positionen auf der Anfrageliste → zum Anfrage-Assistenten. */
export function CartBar() {
  const [cart] = useCart();
  const path = usePathname();
  if (!cart.length || path.startsWith("/anfragen")) return null;
  return (
    <Link href="/anfragen" className="no-print fixed bottom-[76px] left-1/2 z-40 inline-flex -translate-x-1/2 items-center gap-2 rounded-full bg-night px-5 py-3 text-sm font-semibold text-white shadow-2xl ring-1 ring-white/10 hover:bg-petrol-dark lg:bottom-6" data-testid="cart-bar">
      <span className="grid h-6 min-w-6 place-items-center rounded-full bg-[#9BCBC7] px-1.5 text-xs font-bold text-night">{cart.length}</span>
      {cart.length === 1 ? "Position" : "Positionen"} auf der Anfrageliste · Anfrage senden
    </Link>
  );
}
