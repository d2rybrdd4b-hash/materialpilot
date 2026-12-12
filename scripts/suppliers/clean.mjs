/**
 * Bereinigung der automatisch gelesenen Lieferantendaten (Anschriften, E-Mails, Portal-Links).
 * Lieber weglassen als falsch anzeigen: was nicht sicher passt, fliegt raus.
 *
 * Aufruf zum Nachbearbeiten einer vorhandenen Datei:
 *   node scripts/suppliers/clean.mjs public/suppliers/directory.json
 */
import fs from "node:fs";

const SUFFIX = /(stra(ß|ss)e|str\.?|weg|gasse|platz|ring|allee|park|grube|damm|ufer|feld|mahd|hof|berg|zeile|steig|graben|markt|wall|chaussee|werk|garten|au|bühl|wies(e|en)?|acker|halde|tal|gewerbepark|industriestrasse|quai|rain|matt(e|en)?|boden)$/i;
const LOOSE = /^(stra(ß|ss)e|str\.|gasse|weg|allee|platz|ring)$/i;
const PREFIX = /^(am|an|im|in|auf|zum|zur|beim|unter|ober|hinter|vor|alte|alter|neue|neuer|obere|untere|große|kleine|via|rue|route|chemin)$/i;
const JUNK_STREET = /postfach|gebäude|halle\s|legierung|zone\b|helsana|riffelblech|p\.?\s?o\.?\s?box/i;

/** "Ihr Weg zu uns Mastel Metall GmbH Schindersgrube 8" → "Schindersgrube 8"; null wenn keine plausible Straße. */
export function cleanStreet(raw) {
  if (!raw) return null;
  const s = raw.replace(/\s+/g, " ").replace(/stra\uFFFDe/gi, "straße").trim();
  if (JUNK_STREET.test(s) || s.includes("\uFFFD")) return null;
  const m = s.match(/^(.*?)\s*(\d+\s*[a-zA-Z]?(?:\s*[-–/]\s*\d+\s*[a-zA-Z]?)?)$/);
  if (!m) return null;
  const words = m[1].split(" ").filter(Boolean);
  const num = m[2].replace(/\s*[-–]\s*/g, "-").replace(/\s+/g, "");
  if (!words.length) return null;
  let i = -1;
  for (let k = words.length - 1; k >= 0; k--) {
    if (SUFFIX.test(words[k].replace(/[,;]$/, ""))) {
      i = k;
      break;
    }
  }
  if (i === -1) i = words.length - 1; // Ortsadresse wie "Kirchham 33a"
  let start = i;
  if (LOOSE.test(words[i]) && i > 0) start = i - 1; // "Mariazeller Str."
  while (start > 0 && PREFIX.test(words[start - 1])) start--; // "Am Wasserwerk"
  // Mehrteilige Namen mit Bindestrich-/Großbuchstabenfolge wie "Peter Müller Straße" erhalten
  while (start > 0 && LOOSE.test(words[i]) && /^[A-ZÄÖÜ][a-zäöüß]+-?$/.test(words[start - 1]) && /-$/.test(words[start - 1])) start--;
  const name = words.slice(start, i + 1).join(" ");
  if (!/^[A-ZÄÖÜ]/.test(name) || name.length < 3) return null;
  // Doppelte Ortsnamen ("Kirchham Kirchham 33a") vermeiden
  return `${name} ${num}`;
}

const CITY_STOP = /^(in|kontakt|kontaktdaten|switzerland|schweiz|suisse|svizzera|österreich|austria|deutschland|germany|italia|italy|srbija|czech|česko|helsana|verantwortlich|anlieferzeiten|downloads|phone|tel\.?|fax|e-?mail|telefon|mobil|www|öffnungszeiten|geschäftsführer|ust|registergericht|handelsregister|gmbh|ag)$/i;
const CONNECT = /^(am|an|der|die|im|bei|ob|a\.|b\.|i\.|v\.d\.|in|unter|ob\.)$/i;

/** "Talheim am Neckar in" → "Talheim am Neckar", "Altstätten Switzerland" → "Altstätten". */
export function cleanCity(raw) {
  if (!raw) return null;
  const words = raw.replace(/\s+/g, " ").trim().split(" ");
  const out = [];
  for (let k = 0; k < words.length; k++) {
    const w = words[k];
    if (k > 0 && CITY_STOP.test(w) && !(CONNECT.test(w) && words[k + 1] && /^[A-ZÄÖÜ]/.test(words[k + 1]) && !CITY_STOP.test(words[k + 1]))) break;
    if (k > 0 && /^[a-zäöü]/.test(w) && !CONNECT.test(w)) break;
    if (k > 0 && CONNECT.test(w)) {
      // Verbindungswörter nur innerhalb des Namens ("Mülheim an der Ruhr", "Talheim am Neckar")
      let j = k;
      while (words[j] && CONNECT.test(words[j])) j++;
      if (!(words[j] && /^[A-ZÄÖÜ]/.test(words[j]) && !CITY_STOP.test(words[j]))) break;
    }
    out.push(w);
    if (out.length >= 4) break;
  }
  const c = out.join(" ").replace(/[,;:]$/, "");
  return c.length >= 2 ? c : null;
}

/** Registrierbare Domain grob: letzte zwei Teile (co.uk & Co. kommen hier nicht vor). */
export function baseDomain(host) {
  const parts = host.toLowerCase().replace(/^www\./, "").split(".");
  return parts.slice(-2).join(".");
}

/**
 * Nur E-Mails der Firma selbst: gleiche Domain wie die Website oder Domain enthält den Firmennamen-Kern.
 * Fremde Adressen (Partner, Vertretungen, Agenturen, Kunden auf Referenzseiten) fallen raus.
 */
export function companyEmail(address, website, key) {
  const dom = address.split("@")[1]?.toLowerCase();
  if (!dom || !website) return false;
  let site;
  try {
    site = baseDomain(new URL(website).hostname);
  } catch {
    return false;
  }
  if (baseDomain(dom) === site) return true;
  const core = (key ?? "").toLowerCase().replace(/[^a-z]/g, "");
  const siteCore = site.split(".")[0].replace(/[^a-z]/g, "");
  const domCore = baseDomain(dom).split(".")[0].replace(/[^a-z]/g, "");
  const tld = dom.split(".").pop();
  if (!["de", "at", "ch", "li", "com", "eu", "net"].includes(tld)) return false;
  return (core.length >= 5 && domCore.includes(core)) || (siteCore.length >= 6 && domCore.includes(siteCore));
}

/** Echter Kunden-Login/Registrierungs-Link, kein Newsletter, Blog oder Nachhaltigkeitsseite. */
export function isPortalLink(text, href) {
  const t = `${text} ${href}`.toLowerCase();
  if (/newsletter|blog|nachhaltig|sustainab|responsib|karriere|career|job|logout|admin|presse|news\b/.test(t)) return false;
  return /\b(login|log-in|anmelden|anmeldung|registrier\w*|register|kundenportal|kundenkonto|kunden-login|mein[- ]konto|my-?account|account\/login|e-?procurement|oci|profiklub|b2b)\b/.test(t);
}

const normStreet = (s) => (s ?? "").toLowerCase().replace(/stra(ß|ss)e|str\./g, "str").replace(/[\s.-]/g, "");

/** Anschriften säubern und doppelte Einträge (Str./Straße, Leerzeichen) zusammenführen. */
export function cleanSites(sites) {
  const out = [];
  for (const s of sites) {
    const street = cleanStreet(s.street);
    const city = cleanCity(s.city);
    if (!city || !/^\d{4,5}$|^\d{3} \d{2}$/.test(s.zip ?? "")) continue;
    if (s.street && !street) continue; // Straße vorhanden, aber unbrauchbar → ganz weglassen
    // "Zürich 80" bei Ort Zürich ohne genaue Verortung: meist Postfach/Textrest, keine Anschrift
    if (street && s.precision !== "address" && street.split(" ")[0] === city.split(" ")[0]) continue;
    const k = `${s.zip}|${normStreet(street)}`;
    const dup = out.find((o) => `${o.zip}|${normStreet(o.street)}` === k);
    if (dup) {
      if (dup.lat === null && s.lat !== null) Object.assign(dup, { lat: s.lat, lon: s.lon, precision: s.precision });
      continue;
    }
    out.push({ ...s, street, city, label: city });
  }
  return out;
}

export function cleanSupplier(v) {
  const sites = cleanSites(v.sites ?? []);
  const emails = (v.emails ?? []).filter((e) => companyEmail(e.address, v.website, v.id)).slice(0, 4);
  const portalUrl = v.portalUrl && isPortalLink("", v.portalUrl) ? v.portalUrl : null;
  const status = v.status === "unreachable" ? "unreachable" : sites.length || emails.length || (v.phones ?? []).length ? "ok" : "partial";
  return { ...v, sites, emails, portalUrl, status };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const file = process.argv[2] ?? "public/suppliers/directory.json";
  const d = JSON.parse(fs.readFileSync(file, "utf8"));
  d.suppliers = d.suppliers.map(cleanSupplier);
  fs.writeFileSync(file, JSON.stringify(d, null, 1) + "\n");
  for (const s of d.suppliers) console.log(s.status.padEnd(11), s.id.padEnd(20), s.sites.map((x) => `${x.street ?? "-"}, ${x.zip} ${x.city}`).join(" | "), "·", s.emails.map((e) => e.address).join(","), s.portalUrl ? "· portal" : "");
}
