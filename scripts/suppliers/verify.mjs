/**
 * Lieferantenverzeichnis prüfen (GitHub Actions, wöchentlich und manuell).
 * Je Kandidat (candidates.mjs) auf der EIGENEN Website: Startseite, Impressum, Kontakt, Standorte.
 * Übernommen werden nur öffentlich angegebene Firmendaten mit Quelle:
 *   - Anschriften (JSON-LD PostalAddress oder Text "Straße Nr, PLZ Ort") → Koordinate via OpenStreetMap Nominatim
 *   - Funktions-E-Mail-Adressen (info@, verkauf@, vertrieb@ …) – keine personenbezogenen Adressen
 *   - Telefonnummern aus tel:-Links, Links zu Shop und Kundenportal/Registrierung
 * robots.txt wird beachtet, ≥ 2 s zwischen Abrufen, kein Login. Ausgabe: public/suppliers/directory.json
 */
import fs from "node:fs";
import path from "node:path";
import { CANDIDATES } from "./candidates.mjs";
import { parseRobots, robotsAllows } from "../prices/robots.mjs";
import { addressFromJsonLd, addressesFromText, visibleText, roleEmails, phones } from "../prices/extract.mjs";
import { cleanStreet, cleanCity, cleanSupplier, isPortalLink } from "./clean.mjs";

const UA = "MaterialPilotBot/0.2 (+https://github.com/d2rybrdd4b-hash/materialpilot; Lieferantenverzeichnis, max. 1 Abruf/2 s)";
const OUT = path.resolve(process.argv[2] ?? "public/suppliers/directory.json");
const only = process.env.IDS ? process.env.IDS.split(",").map((s) => s.trim()) : null;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const now = () => new Date().toISOString();

async function get(url) {
  try {
    const res = await fetch(url, { headers: { "User-Agent": UA, "Accept-Language": "de-DE,de;q=0.9" }, redirect: "follow", signal: AbortSignal.timeout(25000) });
    return { status: res.status, url: res.url, text: res.ok ? await res.text() : "" };
  } catch (e) {
    return { status: 0, url, text: "", error: String(e).slice(0, 160) };
  }
}

function prev() {
  try {
    return JSON.parse(fs.readFileSync(OUT, "utf8"));
  } catch {
    return { suppliers: [] };
  }
}

const geoCache = new Map();
for (const s of prev().suppliers ?? []) for (const site of s.sites ?? []) if (site.lat !== null) geoCache.set(`${site.street}|${site.zip}|${site.city}`, { lat: site.lat, lon: site.lon, precision: site.precision });

function country(zip, host) {
  if (/^\d{3}\s\d{2}$/.test(zip)) return "cz";
  if (/^\d{5}$/.test(zip)) return "de";
  if (/\.ch$/.test(host)) return "ch";
  if (/\.at$/.test(host)) return "at";
  return "at,ch,de";
}

async function geocode(a, host) {
  const key = `${a.street}|${a.zip}|${a.city}`;
  if (geoCache.has(key)) return geoCache.get(key);
  const cc = country(a.zip, host);
  for (const [q, precision] of [[`${a.street}, ${a.zip} ${a.city}`, "address"], [`${a.zip} ${a.city}`, "city"]]) {
    if (!a.street && precision === "address") continue;
    await sleep(1500);
    const r = await get(`https://nominatim.openstreetmap.org/search?format=jsonv2&limit=1&countrycodes=${cc}&q=${encodeURIComponent(q)}`);
    try {
      const hit = JSON.parse(r.text)[0];
      if (hit) {
        const g = { lat: Number(Number(hit.lat).toFixed(5)), lon: Number(Number(hit.lon).toFixed(5)), precision };
        geoCache.set(key, g);
        return g;
      }
    } catch {
      /* kein Treffer */
    }
  }
  return null;
}

async function verify(c) {
  const out = { id: c.id, name: c.name, type: c.type, groups: c.groups, website: c.url, status: "ok", checkedAt: now(), sites: [], emails: [], phones: [], shopUrl: c.shop ?? null, portalUrl: null, note: null };
  const origin = new URL(c.url).origin;
  const robots = await get(`${origin}/robots.txt`);
  const groups = robots.status === 200 && !/<html/i.test(robots.text.slice(0, 300)) ? parseRobots(robots.text) : [];
  if (robots.status === 0 || robots.status >= 500) return { ...out, status: "unreachable", note: `robots.txt nicht abrufbar (${robots.status || robots.error})` };
  const allowed = (u) => {
    try {
      const x = new URL(u);
      return robotsAllows(groups, UA, x.pathname + x.search);
    } catch {
      return false;
    }
  };
  const pages = [];
  const fetchPage = async (u, kind) => {
    if (!allowed(u) || pages.some((p) => p.url === u) || pages.length >= 7) return null;
    await sleep(2000);
    const r = await get(u);
    if (r.status !== 200 || !r.text) return null;
    pages.push({ url: r.url, kind, html: r.text });
    return r;
  };
  const home = await fetchPage(c.url, "home");
  if (!home) return { ...out, status: "unreachable", note: "Startseite nicht abrufbar oder durch robots.txt gesperrt" };
  out.website = home.url;
  const links = [...home.text.matchAll(/<a[^>]*href=["']([^"'#]+)["'][^>]*>([\s\S]*?)<\/a>/gi)].map((m) => {
    try {
      return { href: new URL(m[1], home.url).href, text: m[2].replace(/<[^>]*>/g, " ").replace(/\s+/g, " ").trim().toLowerCase() };
    } catch {
      return null;
    }
  }).filter(Boolean);
  const find = (re) => links.find((l) => re.test(l.href) || re.test(l.text))?.href;
  const imp = find(/impressum|imprint|legal-notice/i);
  const kontakt = find(/kontakt|contact/i);
  const standorte = find(/standort|niederlassung|filiale|locations|branches|werke/i);
  out.portalUrl = links.find((l) => isPortalLink(l.text, l.href))?.href ?? null;
  if (!out.shopUrl) out.shopUrl = links.find((l) => /(^|[/.])shop[./]|webshop|onlineshop|online-shop/i.test(l.href) || /webshop|online-?shop/i.test(l.text))?.href ?? null;
  if (imp) await fetchPage(imp, "impressum");
  if (kontakt) await fetchPage(kontakt, "kontakt");
  if (standorte) await fetchPage(standorte, "standorte");
  for (const p of c.locationsPath ?? []) await fetchPage(origin + p, "standorte");

  // Anschriften
  const addrs = [];
  for (const p of pages) {
    const ld = addressFromJsonLd(p.html);
    if (ld) addrs.push({ ...ld, sourceUrl: p.url, kind: p.kind });
    const max = p.kind === "standorte" ? 15 : 2;
    for (const a of addressesFromText(visibleText(p.html), max)) addrs.push({ ...a, sourceUrl: p.url, kind: p.kind });
  }
  const seen = new Set();
  const host = new URL(home.url).host;
  for (const raw of addrs) {
    const street = cleanStreet(raw.street);
    const city = cleanCity(raw.city);
    if (!city || (raw.street && !street)) continue;
    const a = { ...raw, street, city };
    const k = `${a.zip}|${(a.street ?? "").toLowerCase().replace(/stra(ß|ss)e|str\./g, "str").replace(/[\s.-]/g, "")}`;
    if (seen.has(k) || out.sites.length >= 12) continue;
    seen.add(k);
    const g = await geocode(a, host);
    out.sites.push({ label: a.city, street: a.street ?? null, zip: a.zip, city: a.city, lat: g?.lat ?? null, lon: g?.lon ?? null, precision: g?.precision ?? null, sourceUrl: a.sourceUrl, kind: a.kind });
  }
  // Kontakte
  const em = new Map();
  const ph = new Map();
  for (const p of pages) {
    for (const e of roleEmails(p.html)) if (!em.has(e)) em.set(e, p.url);
    for (const t of phones(p.html)) if (!ph.has(t)) ph.set(t, p.url);
  }
  const rank = (e) => (/verkauf|vertrieb|sales|anfrage|angebot|order|bestell/.test(e) ? 0 : /info|office|kontakt|contact|zentrale|service/.test(e) ? 1 : 2);
  out.emails = [...em.entries()].sort((a, b) => rank(a[0]) - rank(b[0])).slice(0, 5).map(([address, sourceUrl]) => ({ address, sourceUrl }));
  out.phones = [...ph.entries()].slice(0, 3).map(([number, sourceUrl]) => ({ number, sourceUrl }));
  return cleanSupplier(out);
}

const before = prev();
const result = [];
for (const c of CANDIDATES) {
  if (only && !only.includes(c.id)) {
    const old = before.suppliers?.find((s) => s.id === c.id);
    if (old) result.push(old);
    continue;
  }
  const v = await verify(c);
  result.push(v);
  console.log(`${v.status.padEnd(11)} ${c.id.padEnd(20)} sites=${v.sites.length} (${v.sites.filter((s) => s.lat !== null).length} geo) mails=${v.emails.map((e) => e.address).join(",") || "-"} tel=${v.phones.length} shop=${v.shopUrl ? "ja" : "-"} portal=${v.portalUrl ? "ja" : "-"} ${v.note ?? ""}`);
  for (const s of v.sites.slice(0, 4)) console.log(`      ${s.street ?? "?"}, ${s.zip} ${s.city} → ${s.lat ?? "-"},${s.lon ?? "-"} (${s.kind})`);
}
fs.mkdirSync(path.dirname(OUT), { recursive: true });
fs.writeFileSync(OUT, JSON.stringify({ version: 1, generatedAt: now(), note: "Öffentliche Firmenangaben von den Websites der Unternehmen (Impressum/Kontakt/Standorte), je Angabe mit Quelle. Koordinaten: © OpenStreetMap-Mitwirkende (Nominatim).", suppliers: result }, null, 1) + "\n");
console.log(`\n${result.filter((s) => s.status === "ok").length}/${result.length} bestätigt → ${OUT}`);
