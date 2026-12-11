/**
 * Preis-Sammler (GitHub Actions, 2× täglich). Liest öffentlich ausgewiesene Preise von Produktseiten der Shops,
 * die in shops.mjs freigegeben sind – nur, wo robots.txt es bei DIESEM Lauf erlaubt.
 *
 * - 1 Abruf je ≥ 2 s je Shop (oder Crawl-delay des Shops, falls größer), eindeutiger User-Agent mit Kontakt-URL
 * - kein Login, keine Formulare, keine Parameter-Suche, kein Umgehen von Sperren; 401/403/429 → Shop für diesen Lauf beenden
 * - nur Preise, die der Shop strukturiert angibt (JSON-LD/Microdata/Meta). Keine Schätzung, kein Nullpreis.
 * - Ergebnis: public/prices/latest.json (Angebote mit Zeitstempel und Quell-URL; ältere Einträge bleiben max. 21 Tage)
 *
 * Aufruf: node scripts/prices/collect.mjs [ausgabe.json]   Umgebungsvariablen: SHOPS=a,b  MAX_PAGES=30
 */
import fs from "node:fs";
import path from "node:path";
import zlib from "node:zlib";
import crypto from "node:crypto";
import { SHOPS, UA } from "./shops.mjs";
import { parseRobots, robotsAllows, crawlDelay } from "./robots.mjs";
import { extractOffers, sitemapLocs, looksLikeMaterial, addressFromJsonLd, addressFromText, visibleText } from "./extract.mjs";

const OUT = path.resolve(process.argv[2] ?? "public/prices/latest.json");
const MAX_PAGES = Number(process.env.MAX_PAGES ?? 30); // Produktseiten je Shop und Lauf
const KEEP_DAYS = 21;
const only = process.env.SHOPS ? process.env.SHOPS.split(",").map((s) => s.trim()).filter(Boolean) : null;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const now = () => new Date().toISOString();
const hash = (s) => crypto.createHash("sha1").update(s).digest("hex").slice(0, 12);

async function get(url, { binary = false } = {}) {
  try {
    const res = await fetch(url, {
      headers: { "User-Agent": UA, "Accept-Language": "de-DE,de;q=0.9,en;q=0.5", Accept: "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.5" },
      redirect: "follow",
      signal: AbortSignal.timeout(25000),
    });
    const buf = Buffer.from(await res.arrayBuffer());
    let text;
    if (binary || (buf[0] === 0x1f && buf[1] === 0x8b)) {
      try {
        text = zlib.gunzipSync(buf).toString("utf8");
      } catch {
        text = buf.toString("utf8");
      }
    } else text = buf.toString("utf8");
    return { status: res.status, url: res.url, text };
  } catch (e) {
    return { status: 0, url, text: "", error: String(e).slice(0, 200) };
  }
}

function readPrevious() {
  try {
    return JSON.parse(fs.readFileSync(OUT, "utf8"));
  } catch {
    return { offers: [], shops: [] };
  }
}

/** Ein Shop-Lauf. Gibt Statuszeile und gefundene Angebote zurück. */
/**
 * Koordinate einer Anschrift über OpenStreetMap Nominatim (Nutzungsrichtlinie: eigener User-Agent, max. 1 Anfrage/s,
 * Ergebnis zwischenspeichern). Nur einmal je Shop und 30 Tage.
 */
async function geocode(addr, countryHint) {
  const qs = [addr.street ? `${addr.street}, ${addr.zip} ${addr.city}` : null, `${addr.zip} ${addr.city}`].filter(Boolean);
  for (const q of qs) {
    await sleep(1500);
    const cc = (addr.country && /^[A-Z]{2}$/i.test(addr.country) ? addr.country : countryHint)?.toLowerCase();
    const url = `https://nominatim.openstreetmap.org/search?format=jsonv2&limit=1&addressdetails=0&q=${encodeURIComponent(q)}${cc ? `&countrycodes=${cc}` : ""}`;
    const r = await get(url);
    try {
      const hit = JSON.parse(r.text)[0];
      if (hit) return { lat: Number(Number(hit.lat).toFixed(5)), lon: Number(Number(hit.lon).toFixed(5)), precision: q === qs[0] && addr.street ? "address" : "city" };
    } catch {
      /* kein Treffer */
    }
  }
  return null;
}

const COUNTRY_OF = (base, zip) => /^\d{3}\s\d{2}$/.test(zip ?? "") ? "cz" :  (/\.at\b/.test(base) ? "at" : /\.cz\b/.test(base) ? "cz" : /\.sk\b/.test(base) ? "sk" : /\.de\b/.test(base) ? "de" : null);

async function runShop(shop, previous, prevStatus) {
  const status = { id: shop.id, name: shop.name, base: shop.base, auto: shop.auto, reason: shop.reason, checkedAt: now(), robots: null, pagesFetched: 0, productsWithPrice: 0, stoppedBy: null };
  if (!shop.auto) return { status: { ...status, state: "manual" }, offers: [] };

  const robots = await get(`${shop.base}/robots.txt`);
  status.robots = robots.status;
  let groups = [];
  if (robots.status === 200 && !/<html/i.test(robots.text.slice(0, 500))) groups = parseRobots(robots.text);
  else if (robots.status >= 400 && robots.status < 500) groups = []; // RFC 9309: 4xx → keine Einschränkung
  else return { status: { ...status, state: "skipped", stoppedBy: `robots.txt nicht abrufbar (${robots.status}) – wie Sperre behandelt` }, offers: [] };

  const delay = Math.max(2, crawlDelay(groups, UA) ?? 0) * 1000;
  const host = new URL(shop.base).host.replace(/^www\./, "");
  const allowed = (u) => {
    try {
      const x = new URL(u, shop.base);
      return x.host.replace(/^www\./, "") === host && robotsAllows(groups, UA, x.pathname + x.search);
    } catch {
      return false;
    }
  };
  if (!allowed(`${shop.base}/`) && !shop.samples.some(allowed)) return { status: { ...status, state: "skipped", stoppedBy: "robots.txt sperrt den Shop für MaterialPilotBot" }, offers: [] };

  let stop = null;
  const fetchPage = async (u, opts) => {
    if (stop || !allowed(u)) return null;
    await sleep(delay);
    const r = await get(new URL(u, shop.base).href, opts);
    status.pagesFetched++;
    if ([401, 403, 429].includes(r.status) || r.status >= 500) stop = `HTTP ${r.status} – Abruf für diesen Lauf beendet`;
    return r.status === 200 ? r : null;
  };

  // 0) Standort laut Impressum (für die Karte), höchstens alle 30 Tage neu
  const oldLoc = prevStatus?.location;
  if (oldLoc && oldLoc.lat !== null && Date.now() - Date.parse(oldLoc.checkedAt) < 30 * 86400000) status.location = oldLoc;
  else if (!stop) {
    const home = await fetchPage("/");
    let addr = home ? addressFromJsonLd(home.text) : null;
    let src = home?.url ?? null;
    if (!addr && home) {
      const imp = [...home.text.matchAll(/href=["']([^"'#]+)["']/gi)].map((m) => m[1]).find((h) => /impressum|imprint|kontakt/i.test(h));
      const r = imp ? await fetchPage(new URL(imp, home.url).href) : null;
      if (r) {
        addr = addressFromJsonLd(r.text) ?? addressFromText(visibleText(r.text));
        src = r.url;
      }
    }
    if (addr) {
      const geo = await geocode(addr, COUNTRY_OF(shop.base, addr.zip));
      status.location = { ...addr, ...(geo ?? { lat: null, lon: null, precision: null }), sourceUrl: src, geocoder: geo ? "OpenStreetMap Nominatim" : null, checkedAt: now() };
    } else status.location = oldLoc ?? null;
  }

  // 1) Produkt-URLs finden: Sitemaps aus robots.txt (oder Standardorte), sonst Links der Startseite/Kategorien
  const candidates = new Set();
  const sitemapQueue = robots.text.split(/\r?\n/).filter((l) => /^\s*sitemap\s*:/i.test(l)).map((l) => l.replace(/^\s*sitemap\s*:\s*/i, "").trim());
  if (!sitemapQueue.length) sitemapQueue.push(`${shop.base}/sitemap.xml`);
  const seenMaps = new Set();
  while (sitemapQueue.length && seenMaps.size < 12 && !stop) {
    const sm = sitemapQueue.shift().replace(/^http:/, "https:");
    if (seenMaps.has(sm)) continue;
    seenMaps.add(sm);
    const r = await fetchPage(sm, { binary: /\.gz$/i.test(sm) });
    if (!r) continue;
    const locs = sitemapLocs(r.text);
    if (/<sitemapindex/i.test(r.text)) {
      // Produkt-Sitemaps zuerst, Blog/Seiten/Bilder zuletzt
      const score = (u) => (/product|produkt|artikel|article|shop/i.test(u) ? 0 : /page|post|blog|categor|kategor|image|tag|author/i.test(u) ? 2 : 1);
      sitemapQueue.push(...locs.sort((a, b) => score(a) - score(b)));
    } else for (const l of locs) if (looksLikeMaterial(l) && allowed(l)) candidates.add(l.replace(/^http:/, "https:"));
    if (candidates.size > 4000) break;
  }
  const isCat = (l) => (shop.category ? new RegExp(shop.category).test(new URL(l).pathname) : looksLikeMaterial(l));
  const isProd = (l) => (shop.product ? new RegExp(shop.product).test(new URL(l).pathname) : looksLikeMaterial(l));
  if (candidates.size < 5 && !stop) {
    // Fallback: Links der Startseite → Kategorien (max. 8) → Artikel
    const linksOf = (r) => (r ? [...r.text.matchAll(/href=["']([^"'#]+)["']/gi)].map((m) => { try { return new URL(m[1], r.url).href; } catch { return null; } }).filter(Boolean) : []);
    const start = await fetchPage(shop.start?.[0] ?? "/");
    const cats = [...new Set(linksOf(start).filter((l) => allowed(l) && isCat(l) && !/\?/.test(l)))].slice(0, 8);
    for (const s of shop.samples) if (isCat(new URL(s, shop.base).href)) cats.push(new URL(s, shop.base).href);
    for (const c of cats) {
      const r = await fetchPage(c);
      for (const l of linksOf(r)) if (allowed(l) && isProd(l) && !/\?/.test(l)) candidates.add(l);
      if (candidates.size > 400) break;
    }
  }
  for (const s of shop.samples) candidates.add(new URL(s, shop.base).href);

  // 2) Auswahl: bekannte Produktseiten (älteste zuerst) + neue im Wechsel, damit die Abdeckung mit jedem Lauf wächst
  const known = previous.filter((o) => o.shopId === shop.id).sort((a, b) => a.fetchedAt.localeCompare(b.fetchedAt));
  const knownUrls = [...new Set(known.map((o) => o.url))].filter(allowed);
  const fresh = [...candidates].filter((u) => !knownUrls.includes(u)).sort((a, b) => hash(a + now().slice(0, 10)).localeCompare(hash(b + now().slice(0, 10))));
  const half = Math.ceil(MAX_PAGES / 2);
  const pick = [...knownUrls.slice(0, Math.max(half, MAX_PAGES - fresh.length)), ...fresh].slice(0, MAX_PAGES);
  status.candidates = candidates.size;

  // 3) Seiten lesen
  const offers = [];
  const checkedUrls = [];
  for (const u of pick) {
    const r = await fetchPage(u);
    if (stop) break;
    if (!r) continue;
    checkedUrls.push(u);
    const { offers: found, loginOrRequest } = extractOffers(r.text);
    if (loginOrRequest) status.loginOrRequest = (status.loginOrRequest ?? 0) + 1;
    if (!found.length) {
      // Diagnose (nur Log): woran es lag, damit sich die Auswertung gezielt verbessern lässt
      if (!status.diag) {
        const t = r.text;
        status.diag = { url: r.url, ldjson: (t.match(/application\/ld\+json/gi) ?? []).length, ldOffer: /"@type"\s*:\s*"(Offer|AggregateOffer)"/.test(t), itemprop: /itemprop=["']price/i.test(t), dataPrice: /data-price/i.test(t), euro: (t.match(/€|EUR/g) ?? []).length, zero: /0,00\s*€/.test(t), login: /(anmelden|login|einloggen)[^<]{0,60}preis/i.test(t), bytes: t.length };
      }
      continue;
    }
    status.productsWithPrice++;
    found.forEach((o, i) =>
      offers.push({
        id: hash(`${shop.id}|${r.url}|${i}|${o.name}`),
        shopId: shop.id,
        url: r.url,
        name: o.name,
        sku: o.sku,
        price: o.price,
        currency: o.currency,
        vat: o.vat,
        unit: o.unit,
        priceFrom: o.priceFrom,
        variants: o.variants,
        method: o.method,
        fetchedAt: now(),
      }),
    );
  }
  status.stoppedBy = stop;
  status.state = stop ? "stopped" : "ok";
  status.checkedUrls = checkedUrls;
  return { status, offers };
}

const prev = readPrevious();
const shopsOut = [];
let offersOut = [];
const touched = new Set();
for (const shop of SHOPS) {
  if (only && !only.includes(shop.id)) {
    const old = prev.shops?.find((s) => s.id === shop.id);
    if (old) shopsOut.push(old);
    continue;
  }
  const { status, offers } = await runShop(shop, prev.offers ?? [], prev.shops?.find((x) => x.id === shop.id));
  touched.add(shop.id);
  // Seiten, die in diesem Lauf geprüft wurden, ersetzen ihre alten Einträge (auch wenn der Preis verschwunden ist)
  const replaced = new Set(status.checkedUrls ?? []);
  offersOut.push(...(prev.offers ?? []).filter((o) => o.shopId === shop.id && !replaced.has(o.url) && status.state !== "skipped" && shop.auto));
  offersOut.push(...offers);
  delete status.checkedUrls;
  if (status.diag) console.log("   diag", JSON.stringify(status.diag));
  delete status.diag;
  shopsOut.push(status);
  console.log(JSON.stringify({ shop: shop.id, loc: status.location ? `${status.location.zip} ${status.location.city} (${status.location.precision ?? "ohne Koordinate"})` : null, state: status.state, robots: status.robots, candidates: status.candidates ?? 0, fetched: status.pagesFetched, withPrice: status.productsWithPrice, offers: offers.length, stop: status.stoppedBy, login: status.loginOrRequest ?? 0 }));
  for (const o of offers.slice(0, 3)) console.log(`   ${o.price} ${o.currency ?? "?"} ${o.vat}/${o.unit} ${o.method} · ${String(o.name).slice(0, 70)} · ${o.url}`);
}
for (const o of prev.offers ?? []) if (!touched.has(o.shopId)) offersOut.push(o);
const cutoff = new Date(Date.now() - KEEP_DAYS * 86400000).toISOString();
offersOut = offersOut.filter((o) => o.fetchedAt >= cutoff && SHOPS.find((s) => s.id === o.shopId)?.auto);

const result = {
  version: 1,
  generatedAt: now(),
  note: "Automatisch gelesene, öffentlich ausgewiesene Shop-Preise. Stand je Angebot siehe fetchedAt. Kein Live-Preis, keine Bestands- oder Lieferzeitangabe. Verbindlich ist nur der Shop des Händlers.",
  userAgent: UA,
  shops: shopsOut,
  offers: offersOut.sort((a, b) => a.shopId.localeCompare(b.shopId) || String(a.name).localeCompare(String(b.name))),
};
fs.mkdirSync(path.dirname(OUT), { recursive: true });
fs.writeFileSync(OUT, JSON.stringify(result, null, 1) + "\n");
console.log(`\n${offersOut.length} Angebote von ${new Set(offersOut.map((o) => o.shopId)).size} Shops → ${OUT}`);
