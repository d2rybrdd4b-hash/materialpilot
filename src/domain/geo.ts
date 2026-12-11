import { z } from "zod";

/**
 * Standorte und Entfernungen für den Lieferradar.
 * Grundsätze: keine erfundenen Händlerstandorte; Entfernungen sind Luftlinie (Großkreis), keine Straßenkilometer.
 */
export const LOCATION_SOURCES = ["USER", "GEOLOCATION", "APPROX_DEFAULT", "DEMO_FICTIONAL", "RESEARCHED"] as const;
export type LocationSource = (typeof LOCATION_SOURCES)[number];
export const LOCATION_SOURCE_LABEL: Record<LocationSource, string> = {
  USER: "vom Nutzer eingetragen",
  GEOLOCATION: "Browser-Standort",
  APPROX_DEFAULT: "ungefähr (Ortsmitte)",
  DEMO_FICTIONAL: "fiktiver Demo-Standort",
  RESEARCHED: "recherchierte Adresse, Koordinate ≈ Ortsmitte",
};

export const GeoLocationSchema = z.object({
  lat: z.number().min(-90).max(90),
  lon: z.number().min(-180).max(180),
  label: z.string().trim().max(120).default(""),
  source: z.enum(LOCATION_SOURCES),
});
export type GeoLocation = z.infer<typeof GeoLocationSchema>;

const R_KM = 6371.0088; // mittlerer Erdradius (IUGG)
const rad = (d: number) => (d * Math.PI) / 180;

/** Großkreisentfernung (Haversine) in km. */
export function distanceKm(a: { lat: number; lon: number }, b: { lat: number; lon: number }): number {
  const dLat = rad(b.lat - a.lat);
  const dLon = rad(b.lon - a.lon);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLon / 2) ** 2;
  return 2 * R_KM * Math.asin(Math.min(1, Math.sqrt(h)));
}

/** Anfangskurs von a nach b in Grad (0 = Nord, 90 = Ost). */
export function bearingDeg(a: { lat: number; lon: number }, b: { lat: number; lon: number }): number {
  const y = Math.sin(rad(b.lon - a.lon)) * Math.cos(rad(b.lat));
  const x = Math.cos(rad(a.lat)) * Math.sin(rad(b.lat)) - Math.sin(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.cos(rad(b.lon - a.lon));
  return ((Math.atan2(y, x) * 180) / Math.PI + 360) % 360;
}

export function compassLabel(deg: number): string {
  const dirs = ["N", "NO", "O", "SO", "S", "SW", "W", "NW"];
  return dirs[Math.round(deg / 45) % 8]!;
}

const inRange = (lat: number, lon: number) => Number.isFinite(lat) && Number.isFinite(lon) && Math.abs(lat) <= 90 && Math.abs(lon) <= 180;

/**
 * Liest Koordinaten aus Text oder Kartenlinks:
 * "47.70, 10.60" · "47,70; 10,60" · "47,70 10,60" · "geo:47.7,10.6" · Google-Maps-Links mit "@47.7,10.6" ·
 * OpenStreetMap-Links mit "#map=z/47.7/10.6" oder "mlat=…&mlon=…". Gibt null zurück, wenn nichts Eindeutiges erkannt wird.
 */
export function parseCoordinates(input: string): { lat: number; lon: number } | null {
  const s = input.trim();
  if (!s) return null;
  const pick = (a: string, b: string) => {
    const lat = Number(a.replace(",", "."));
    const lon = Number(b.replace(",", "."));
    return inRange(lat, lon) ? { lat, lon } : null;
  };
  let m = s.match(/mlat=(-?\d+(?:\.\d+)?).*?mlon=(-?\d+(?:\.\d+)?)/);
  if (m) return pick(m[1]!, m[2]!);
  m = s.match(/#map=\d+(?:\.\d+)?\/(-?\d+(?:\.\d+)?)\/(-?\d+(?:\.\d+)?)/);
  if (m) return pick(m[1]!, m[2]!);
  m = s.match(/@(-?\d+(?:\.\d+)?),(-?\d+(?:\.\d+)?)/);
  if (m) return pick(m[1]!, m[2]!);
  m = s.match(/[?&](?:q|ll|query)=(-?\d+(?:\.\d+)?)(?:,|%2C)\s*(-?\d+(?:\.\d+)?)/i);
  if (m) return pick(m[1]!, m[2]!);
  const t = s.replace(/^geo:/i, "").replace(/[°NnEeOo]/g, " ").trim();
  // Punkt als Dezimaltrenner: "47.70, 10.60" / "47.70 10.60"
  m = t.match(/^(-?\d+(?:\.\d+)?)\s*[,;\s]\s*(-?\d+(?:\.\d+)?)$/);
  if (m) return pick(m[1]!, m[2]!);
  // Komma als Dezimaltrenner: "47,70; 10,60" / "47,70 10,60"
  m = t.match(/^(-?\d+(?:,\d+)?)\s*[;\s]\s*(-?\d+(?:,\d+)?)$/);
  if (m) return pick(m[1]!, m[2]!);
  return null;
}

export function formatCoords(p: { lat: number; lon: number }): string {
  return `${p.lat.toFixed(4)}, ${p.lon.toFixed(4)}`;
}

/** Feste Radarringe in km; der äußerste sichtbare Ring richtet sich nach dem entferntesten Händler. */
export const RADAR_RINGS_KM = [50, 100, 250, 500, 1000, 2000] as const;

export function radarScaleKm(distances: number[], selectedRadiusKm: number | null): number {
  const maxD = Math.max(0, ...distances);
  const target = selectedRadiusKm ?? maxD;
  return RADAR_RINGS_KM.find((r) => r >= target) ?? RADAR_RINGS_KM[RADAR_RINGS_KM.length - 1]!;
}

/**
 * Position im Radar (Einheitskreis, Mittelpunkt 0/0, y nach unten wie SVG).
 * Wurzel-Skalierung, damit nahe Händler nicht im Zentrum verschwinden; außerhalb des Maßstabs auf den Rand gesetzt.
 */
export function radarPoint(dKm: number, bearing: number, scaleKm: number): { x: number; y: number; outside: boolean } {
  const outside = dKm > scaleKm;
  const r = Math.sqrt(Math.min(dKm, scaleKm) / scaleKm);
  const a = rad(bearing);
  return { x: r * Math.sin(a), y: -r * Math.cos(a), outside };
}

/** Ringradius im Einheitskreis für eine Entfernung (gleiche Skalierung wie radarPoint). */
export function radarRingRadius(km: number, scaleKm: number): number {
  return Math.sqrt(Math.min(km, scaleKm) / scaleKm);
}
