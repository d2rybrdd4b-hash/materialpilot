"use client";

import { useEffect, useRef } from "react";
import "leaflet/dist/leaflet.css";
import type * as Leaflet from "leaflet";

export interface MapPoint {
  id: string;
  lat: number;
  lon: number;
  name: string;
  /** Kurztext im Pin, z. B. Preis „325 €“; leer = nur Punkt. */
  pill: string | null;
  tone: "ok" | "warn" | "none" | "plain";
  demo: boolean;
  reference: boolean;
  dim: boolean;
}

const TONE_BG: Record<MapPoint["tone"], string> = {
  ok: "var(--color-ok)",
  warn: "var(--color-warn)",
  none: "var(--color-muted)",
  plain: "var(--color-petrol)",
};

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

/**
 * Echte Karte (OpenStreetMap) als Lieferradar: Lieferort in der Mitte, Umkreisringe, Händler-Pins mit Preis.
 * Kacheln von tile.openstreetmap.org (Nutzungsrichtlinie: Quellenangabe, Referer, moderate Nutzung).
 */
export function MapRadar({
  origin,
  points,
  rings,
  radius,
  selected,
  onSelect,
  onMapClick,
  label = "Lieferradar-Karte: Händler nach Entfernung vom Lieferort",
  testId = "radar-map",
}: {
  origin: { lat: number; lon: number; label: string } | null;
  points: MapPoint[];
  rings: number[];
  radius: number | null;
  selected: string | null;
  onSelect: (id: string) => void;
  /** Klick auf die Karte (z. B. Lieferort setzen) */
  onMapClick?: (lat: number, lon: number) => void;
  label?: string;
  testId?: string;
}) {
  const el = useRef<HTMLDivElement>(null);
  const map = useRef<Leaflet.Map | null>(null);
  const layer = useRef<Leaflet.LayerGroup | null>(null);
  const L = useRef<typeof Leaflet | null>(null);
  const lastFit = useRef("");
  const onSelectRef = useRef(onSelect);
  const onMapClickRef = useRef(onMapClick);
  useEffect(() => {
    onSelectRef.current = onSelect;
    onMapClickRef.current = onMapClick;
  }, [onSelect, onMapClick]);

  // Karte einmalig anlegen
  useEffect(() => {
    let cancelled = false;
    void import("leaflet").then((mod) => {
      if (cancelled || !el.current || map.current) return;
      const lf = (mod as unknown as { default?: typeof Leaflet }).default ?? (mod as unknown as typeof Leaflet);
      L.current = lf;
      const m = lf.map(el.current, { zoomControl: true, attributionControl: true, scrollWheelZoom: false, worldCopyJump: false });
      m.attributionControl.setPrefix(false);
      lf.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
        maxZoom: 18,
        attribution: '© <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer">OpenStreetMap</a>-Mitwirkende',
        referrerPolicy: "strict-origin-when-cross-origin",
      }).addTo(m);
      // Mausrad-Zoom erst nach Klick in die Karte (sonst bleibt man beim Scrollen hängen)
      m.on("click", (e: Leaflet.LeafletMouseEvent) => {
        m.scrollWheelZoom.enable();
        onMapClickRef.current?.(e.latlng.lat, e.latlng.lng);
      });
      m.on("mouseout", () => m.scrollWheelZoom.disable());
      layer.current = lf.layerGroup().addTo(m);
      map.current = m;
      m.setView([origin?.lat ?? 48.5, origin?.lon ?? 10.5], 6);
      setTimeout(() => { if (map.current === m) m.invalidateSize({ animate: false }); }, 50);
      draw();
    });
    return () => {
      cancelled = true;
      const m = map.current;
      map.current = null;
      if (m) {
        m.stop(); // laufende Zoom-/Schwenk-Animation beenden, sonst Fehler beim Entfernen
        m.off();
        m.remove();
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function draw() {
    const lf = L.current;
    const m = map.current;
    const g = layer.current;
    if (!lf || !m || !g) return;
    g.clearLayers();
    const bounds: [number, number][] = [];
    if (origin) {
      for (const km of rings) {
        lf.circle([origin.lat, origin.lon], {
          radius: km * 1000,
          color: "#1f6f73",
          weight: radius === km ? 2.5 : 1,
          opacity: radius === km ? 0.9 : 0.45,
          dashArray: radius === km ? undefined : "4 6",
          fill: radius === km,
          fillOpacity: 0.06,
          interactive: false,
        })
          .bindTooltip(`${km} km`, { permanent: false })
          .addTo(g);
      }
      lf.marker([origin.lat, origin.lon], {
        icon: lf.divIcon({ className: "mp-pin-origin", html: '<span class="mp-pin-origin-dot"></span>', iconSize: [22, 22], iconAnchor: [11, 11] }),
        keyboard: false,
        title: `Lieferort: ${origin.label}`,
      }).addTo(g);
      bounds.push([origin.lat, origin.lon]);
    }
    for (const p of points) {
      const sel = p.id === selected;
      const html = p.pill
        ? `<span class="mp-pin-pill${sel ? " is-sel" : ""}" style="--pin:${TONE_BG[p.tone]}">${p.demo ? '<i class="mp-pin-demo">D</i>' : ""}${esc(p.pill)}</span>`
        : `<span class="mp-pin-dot${sel ? " is-sel" : ""}${p.reference ? " is-ref" : ""}" style="--pin:${TONE_BG[p.tone]}">${p.demo ? '<i class="mp-pin-demo">D</i>' : ""}</span>`;
      const mk = lf
        .marker([p.lat, p.lon], {
          icon: lf.divIcon({ className: "mp-pin", html, iconSize: undefined as unknown as [number, number], iconAnchor: p.pill ? [0, 14] : [9, 9] }),
          title: p.name,
          opacity: p.dim ? 0.4 : 1,
          zIndexOffset: sel ? 1000 : p.pill ? 500 : 0,
          riseOnHover: true,
        })
        .bindTooltip(esc(p.name), { direction: "top", offset: [0, -12] })
        .on("click", () => onSelectRef.current(p.id))
        .addTo(g);
      mk.on("keypress", () => onSelectRef.current(p.id));
      if (!p.dim) bounds.push([p.lat, p.lon]);
    }
    // Nur neu einpassen, wenn sich Lieferort, Umkreis oder die Menge der Händler ändert – nicht bei Auswahl.
    const fitKey = `${origin?.lat},${origin?.lon}|${radius}|${points.map((p) => p.id).join(",")}`;
    if (fitKey === lastFit.current) return;
    lastFit.current = fitKey;
    if (radius && origin) {
      const c = lf.circle([origin.lat, origin.lon], { radius: radius * 1000 });
      c.addTo(m);
      m.fitBounds(c.getBounds(), { padding: [12, 12], animate: false });
      c.remove();
    } else if (bounds.length > 1) {
      m.fitBounds(bounds, { padding: [36, 36], maxZoom: 10, animate: false });
    } else if (bounds.length === 1) {
      m.setView(bounds[0]!, 9, { animate: false });
    }
  }

  // Bei Datenänderung neu zeichnen
  useEffect(() => {
    draw();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [origin?.lat, origin?.lon, points, rings, radius, selected]);

  return (
    <div
      ref={el}
      role="region"
      aria-label={label}
      className="mp-map h-[420px] w-full overflow-hidden rounded-lg sm:h-[520px]"
      data-testid={testId}
    />
  );
}
