/**
 * Reine Funktionen (ohne Netz) zum Lesen öffentlich ausgewiesener Preise aus einer Produktseite.
 * Es wird nur gelesen, was der Shop selbst strukturiert angibt (JSON-LD, Microdata, Meta-Tags).
 * Nichts wird geschätzt: fehlt etwas (MwSt., Einheit), bleibt es "unknown".
 */

const decode = (s) =>
  String(s ?? "")
    .replace(/&quot;/g, '"')
    .replace(/&#0?39;|&apos;/g, "'")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&nbsp;|&#160;/g, " ")
    .replace(/&#(\d+);/g, (_, n) => String.fromCharCode(Number(n)))
    .replace(/\s+/g, " ")
    .trim();

/** "1.234,56" / "1234.56" / 12.5 → "1234.56" (String, damit keine Gleitkomma-Rundung entsteht) oder null. */
export function normalizePrice(v) {
  if (v === null || v === undefined || v === "") return null;
  let s = String(v).trim().replace(/[^\d.,-]/g, "");
  if (!s) return null;
  if (s.includes(",") && s.includes(".")) {
    s = s.lastIndexOf(",") > s.lastIndexOf(".") ? s.replace(/\./g, "").replace(",", ".") : s.replace(/,/g, "");
  } else if (s.includes(",")) {
    s = s.replace(",", ".");
  }
  if (!/^-?\d+(\.\d+)?$/.test(s)) return null;
  const n = Number(s);
  if (!Number.isFinite(n) || n <= 0) return null; // 0,00 € = Preis nicht öffentlich, nicht "kostenlos"
  return s.replace(/^(-?\d+)\.(\d*?)0*$/, (_, a, b) => (b ? `${a}.${b}` : a));
}

const UNIT_CODES = { KGM: "kg", MTR: "m", C62: "piece", H87: "piece", EA: "piece", TNE: "t", MTK: "m2", CMT: "cm" };

function asArray(x) {
  return x === undefined || x === null ? [] : Array.isArray(x) ? x : [x];
}

function typeIs(node, t) {
  return asArray(node?.["@type"]).some((x) => String(x).toLowerCase() === t.toLowerCase());
}

function walk(node, out) {
  if (!node || typeof node !== "object") return;
  if (Array.isArray(node)) return node.forEach((n) => walk(n, out));
  if (typeIs(node, "Product") || typeIs(node, "ProductGroup")) out.push(node);
  for (const [k, v] of Object.entries(node)) if (k !== "offers" && typeof v === "object") walk(v, out);
}

function vatFromSpec(spec) {
  for (const s of asArray(spec)) {
    if (s && typeof s === "object" && typeof s.valueAddedTaxIncluded === "boolean") return s.valueAddedTaxIncluded ? "gross" : "net";
    if (s && typeof s === "object" && typeof s.valueAddedTaxIncluded === "string") {
      if (/^true$/i.test(s.valueAddedTaxIncluded)) return "gross";
      if (/^false$/i.test(s.valueAddedTaxIncluded)) return "net";
    }
  }
  return null;
}

function unitFromSpec(spec) {
  for (const s of asArray(spec)) {
    const code = s?.unitCode ?? s?.referenceQuantity?.unitCode;
    if (code && UNIT_CODES[String(code).toUpperCase()]) return UNIT_CODES[String(code).toUpperCase()];
  }
  return null;
}

function offersOf(product) {
  const res = [];
  const visit = (o) => {
    for (const off of asArray(o)) {
      if (!off || typeof off !== "object") continue;
      if (off.offers) visit(off.offers);
      const spec = off.priceSpecification;
      const price = normalizePrice(off.price ?? off.lowPrice ?? asArray(spec).find((s) => s?.price !== undefined)?.price);
      if (!price) continue;
      const own = off.name ?? off.itemOffered?.name ?? null;
      res.push({
        ownName: own ? decode(own) : null,
        price,
        currency: String(off.priceCurrency ?? asArray(spec).find((s) => s?.priceCurrency)?.priceCurrency ?? "").toUpperCase() || null,
        vat: vatFromSpec(spec) ?? vatFromSpec(off),
        unit: unitFromSpec(spec),
        priceFrom: off.price === undefined && off.lowPrice !== undefined,
      });
    }
  };
  visit(product.offers);
  if (typeIs(product, "ProductGroup")) for (const v of asArray(product.hasVariant)) visit(v.offers);
  return res;
}

export function extractJsonLd(html) {
  const products = [];
  for (const m of html.matchAll(/<script[^>]*type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi)) {
    try {
      walk(JSON.parse(m[1].trim()), products);
    } catch {
      /* fehlerhaftes JSON-LD ignorieren */
    }
  }
  const out = [];
  for (const p of products) {
    const name = decode(p.name);
    for (const o of offersOf(p)) {
      const { ownName, ...rest } = o;
      out.push({ name: ownName && ownName !== name ? `${name} – ${ownName}` : name, sku: p.sku ? decode(p.sku) : null, ...rest, method: "json-ld" });
    }
  }
  return out;
}

function attr(tag, name) {
  const m = new RegExp(`${name}\\s*=\\s*["']([^"']*)["']`, "i").exec(tag);
  return m ? m[1] : null;
}

export function extractMicrodata(html) {
  const priceTag = /<[^>]*itemprop=["']price["'][^>]*>/i.exec(html);
  if (!priceTag) return [];
  const price = normalizePrice(attr(priceTag[0], "content") ?? html.slice(priceTag.index + priceTag[0].length, priceTag.index + priceTag[0].length + 40).replace(/<[^>]*>/g, ""));
  if (!price) return [];
  const curTag = /<[^>]*itemprop=["']priceCurrency["'][^>]*>/i.exec(html);
  return [{ name: pageTitle(html), sku: null, price, currency: curTag ? (attr(curTag[0], "content") ?? "").toUpperCase() || null : null, vat: null, unit: null, priceFrom: false, method: "microdata" }];
}

export function extractMeta(html) {
  const meta = (p) => {
    const m = new RegExp(`<meta[^>]*(?:property|name)=["']${p}["'][^>]*>`, "i").exec(html);
    return m ? attr(m[0], "content") : null;
  };
  const price = normalizePrice(meta("product:price:amount") ?? meta("og:price:amount"));
  if (!price) return [];
  return [{ name: decode(meta("og:title")), sku: null, price, currency: (meta("product:price:currency") ?? meta("og:price:currency") ?? "").toUpperCase() || null, vat: null, unit: null, priceFrom: false, method: "meta" }];
}

/** Magento: data-price-amount am Endpreis (strukturiertes Attribut der Shop-Software). */
export function extractMagento(html) {
  const m = /data-price-amount=["']([\d.]+)["'][^>]*data-price-type=["']finalPrice["']|data-price-type=["']finalPrice["'][^>]*data-price-amount=["']([\d.]+)["']/i.exec(html);
  const price = m ? normalizePrice(m[1] ?? m[2]) : null;
  if (!price) return [];
  return [{ name: pageTitle(html), sku: null, price, currency: null, vat: null, unit: null, priceFrom: false, method: "magento" }];
}

/** Artikelname der Seite: og:title, H1 oder <title> – bevorzugt der erste mit Ziffern (Maße), sonst der erste vorhandene. */
export function pageTitle(html) {
  const og = /<meta[^>]*property=["']og:title["'][^>]*>/i.exec(html);
  const h1 = /<h1[^>]*>([\s\S]*?)<\/h1>/i.exec(html);
  const t = /<title[^>]*>([\s\S]*?)<\/title>/i.exec(html);
  const cands = [og ? attr(og[0], "content") : null, h1 ? h1[1].replace(/<[^>]*>/g, " ") : null, t ? t[1] : null]
    .map((x) => (x ? decode(x).replace(/\s+[|–]\s+[^|–]*$/, (m) => (/\d/.test(m) ? m : "")).trim() : null))
    .filter((x) => x && x.length > 2);
  return cands.find((x) => /\d/.test(x)) ?? cands[0] ?? null;
}

/** Sichtbarer Text (grob), für MwSt.- und Einheitenhinweise. */
export function visibleText(html) {
  return decode(html.replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>|<noscript[\s\S]*?<\/noscript>/gi, " ").replace(/<[^>]+>/g, " "));
}

/** MwSt.-Hinweis aus dem Seitentext – nur wenn eindeutig (nur netto- ODER nur brutto-Formulierungen). */
export function vatHint(text) {
  const net = /(zzgl\.?|zuzügl\.?|exkl\.?|excl\.?|ohne)\s*(\d+\s*%\s*)?(gesetzl\.?\s*)?(MwSt|USt|Mehrwertsteuer|VAT|DPH)|\bnetto\b|\bnet price\b|bez DPH/i.test(text);
  const gross = /(inkl\.?|incl\.?|einschl\.?|including)\s*(\d+\s*%\s*)?(gesetzl\.?\s*)?(MwSt|USt|Mehrwertsteuer|VAT|DPH)|\bbrutto\b|s DPH/i.test(text);
  if (net && !gross) return "net";
  if (gross && !net) return "gross";
  return null;
}

/** Einheit aus dem Text direkt nach dem Preis, z. B. "2,35 € / kg" oder "12,40 € pro Meter". */
export function unitNear(text, price) {
  const [a, b = ""] = price.split(".");
  const de = `${Number(a).toLocaleString("de-DE")}${b ? "," + b.padEnd(2, "0") : ""}`;
  for (const p of [de, de.replace(/\./g, ""), price]) {
    const i = text.indexOf(p);
    if (i < 0) continue;
    const tail = text.slice(i + p.length, i + p.length + 28).toLowerCase();
    if (/^\s*(€|eur|kč|czk)?\s*(\/|pro|je|per|za)\s*(kg|kilo)/.test(tail)) return "kg";
    if (/^\s*(€|eur|kč|czk)?\s*(\/|pro|je|per|za)\s*(lfm|lfd|m\b|meter|metr)/.test(tail)) return "m";
    if (/^\s*(€|eur|kč|czk)?\s*(\/|pro|je|per|za)\s*(stk|stück|st\.|ks|piece)/.test(tail)) return "piece";
    if (/^\s*(€|eur|kč|czk)?\s*(\/|pro|je|per|za)\s*(cm)\b/.test(tail)) return "cm";
    if (/^\s*(€|eur|kč|czk)?\s*(\/|pro|je|per|za)\s*(t|tonne)\b/.test(tail)) return "t";
  }
  return null;
}

const LOGIN_HINT = /(preise?\s+(nur\s+)?(nach|bei)\s+(dem\s+)?(login|anmeldung)|login\s+für\s+preise|melden sie sich an,? um preise|preis auf anfrage|price on request)/i;

/**
 * Liest Angebote einer Produktseite. Ergebnis: Liste {name, price, currency, vat, unit, method, ...}.
 * Leere Liste = kein öffentlich ausgewiesener Preis (kein Fehler, kein Nullpreis).
 */
export function extractOffers(html) {
  let offers = extractJsonLd(html);
  if (!offers.length) offers = extractMicrodata(html);
  if (!offers.length) offers = extractMeta(html);
  if (!offers.length) offers = extractMagento(html);
  if (!offers.length) return { offers: [], loginOrRequest: LOGIN_HINT.test(html) };
  const text = visibleText(html);
  const vat = vatHint(text);
  const title = pageTitle(html);
  // Namen säubern ("Artikel | Shopname" → "Artikel"), gleiche Angaben zusammenfassen
  const clean = (n) => (n ? n.replace(/\s+[|–-]\s+[^|–-]*\b(GmbH|KG|AG|Shop|Onlineshop|Metallmarkt|s\.r\.o\.)(\b|$)[^|]*$/, "").trim() : n);
  const seen = new Set();
  const list = [];
  for (const o of offers) {
    const name = clean(o.name) || title;
    const k = `${name}|${o.price}|${o.currency}`;
    if (seen.has(k)) continue;
    seen.add(k);
    list.push({ ...o, name });
  }
  // Varianten ohne unterscheidbaren Namen → ein "ab"-Preis (niedrigster), statt vieler gleich benannter Karten
  const byName = new Map();
  for (const o of list) byName.set(o.name, [...(byName.get(o.name) ?? []), o]);
  const res = [];
  for (const [, group] of byName) {
    const pick = group.length > 1 ? { ...group.reduce((a, b) => (Number(b.price) < Number(a.price) ? b : a)), priceFrom: true, variants: group.length } : group[0];
    const currency = pick.currency ?? currencyNear(text, pick.price);
    res.push({ ...pick, vat: pick.vat ?? vat ?? "unknown", unit: pick.unit ?? unitNear(text, pick.price) ?? "unknown", currency });
  }
  return { offers: res.slice(0, 25), loginOrRequest: false };
}

function deFormat(price) {
  const [a, b = ""] = price.split(".");
  return `${Number(a).toLocaleString("de-DE")}${b ? "," + b.padEnd(2, "0") : ""}`;
}

/** Währung nur, wenn direkt am Preis ein Währungszeichen steht. */
export function currencyNear(text, price) {
  for (const p of [deFormat(price), deFormat(price).replace(/\./g, ""), price]) {
    const re = new RegExp(`${p.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\s*(€|EUR|Kč|CZK)|(€|EUR)\\s*${p.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}`, "i");
    const m = re.exec(text);
    if (m) return /kč|czk/i.test(m[0]) ? "CZK" : "EUR";
  }
  return null;
}

/** <loc>-Einträge einer Sitemap (oder eines Sitemap-Index). */
export function sitemapLocs(xml) {
  return [...xml.matchAll(/<loc>\s*(?:<!\[CDATA\[)?\s*([^<\]\s]+)\s*(?:\]\]>)?\s*<\/loc>/gi)].map((m) => decode(m[1]));
}

export const MATERIAL_WORDS =
  /(rund|flach|vierkant|sechskant|quadrat|rechteck|rohr|blech|platte|winkel|profil|träger|traeger|stange|stab|ronde|band|draht|u-stahl|t-stahl|i-trä|heb|hea|ipe|unp|stahl|edelstahl|niro|inox|alu|messing|kupfer|bronze|guss|gusseisen|s235|s355|c45|42crmo4|16mncr5|1\.4301|1\.4571|1\.4404|aw-?\d{4}|round|flat|bar|tube|sheet|plate|tyc|plech|trubk|ocel)/i;

/** Grobe Vorauswahl: sieht die URL nach einem Materialartikel aus? (Kategorien und Inhalte werden später ohnehin verworfen, wenn kein Preis steht.) */
export function looksLikeMaterial(url) {
  let p;
  try {
    p = decodeURIComponent(new URL(url).pathname).toLowerCase();
  } catch {
    return false;
  }
  if (/\.(jpe?g|png|gif|webp|pdf|svg|css|js|xml)$/i.test(p)) return false;
  if (/(blog|news|aktuelles|karriere|jobs|impressum|datenschutz|agb|kontakt|login|account|warenkorb|cart|checkout|tag\/|author\/)/.test(p)) return false;
  return MATERIAL_WORDS.test(p);
}

/** Postanschrift aus JSON-LD (PostalAddress) – bevorzugt, weil vom Shop selbst strukturiert angegeben. */
export function addressFromJsonLd(html) {
  for (const m of html.matchAll(/<script[^>]*type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi)) {
    let data;
    try {
      data = JSON.parse(m[1].trim());
    } catch {
      continue;
    }
    const stack = [data];
    while (stack.length) {
      const n = stack.pop();
      if (!n || typeof n !== "object") continue;
      if (Array.isArray(n)) {
        stack.push(...n);
        continue;
      }
      if (typeIs(n, "PostalAddress") && n.postalCode && n.addressLocality) {
        return { street: n.streetAddress ? decode(n.streetAddress) : null, zip: decode(n.postalCode), city: decode(n.addressLocality), country: n.addressCountry ? decode(typeof n.addressCountry === "object" ? n.addressCountry.name : n.addressCountry) : null };
      }
      stack.push(...Object.values(n).filter((v) => typeof v === "object"));
    }
  }
  return null;
}

const STREET = "([A-ZÄÖÜ](?:[a-zäöüß]{3,30}|[A-Za-zÄÖÜäöüß.\\- ]{1,40}?(?:[Ss]traße|[Ss]trasse|[Ss]tr\\.|[Ww]eg|[Gg]asse|[Pp]latz|[Aa]llee|[Rr]ing|[Dd]amm|ufer|feld|park|zeile|hof|chaussee|steig|berg|markt|[A-ZÄÖÜ][a-zäöüß]+))\\s*\\d{1,4}(?!\\d)(?:\\s?[a-zA-Z]\\b)?(?:\\s*[-/]\\s*\\d{1,4}[a-zA-Z]?)?)";
const ZIPCITY = "(?:(?:D|A|AT|DE|CZ|SK|CH)\\s*[- ]\\s*)?(?<!\\d)(\\d{5}|\\d{4}|\\d{3}\\s\\d{2})(?!\\d)\\s+([A-ZÄÖÜ][A-Za-zÄÖÜäöüß.\\-]+(?:\\s(?:am|an|im|bei|ob|in|der|(?!Tel|Fax|E-?Mail|Telefon|Mobil|www|Germany|Deutschland|Österreich|Schweiz)[A-ZÄÖÜ][A-Za-zäöüß.\\-]+)){0,3})";

function trimStreet(st) {
  const m = /^(.*?)(\d+.*)$/.exec(st);
  if (!m) return st;
  const words = m[1].trim().split(/\s+/);
  let i = words.findLastIndex((w) => /(straße|strasse|str\.|weg|gasse|platz|allee|ring|damm|ufer|chaussee|zeile)$/i.test(w));
  if (i < 0) i = Math.max(0, words.length - 2);
  else if (i > 0 && /^(str\.|straße|strasse|weg|gasse|platz|allee|ring|damm)$/i.test(words[i])) i--; // "Kölner Str. 12"
  while (i > 0 && /^(am|an|im|in|auf|der|dem|den|zum|zur|unter|ober|obere|untere|alte|neue|große|kleine)$/i.test(words[i - 1])) i--;
  return `${words.slice(i).join(" ")} ${m[2]}`.trim();
}

/** Erste Anschrift "Straße Nr, PLZ Ort" im Impressumstext. */
export function addressFromText(text) {
  const m = new RegExp(`${STREET}\\s*[,|·]?\\s*${ZIPCITY}`).exec(text);
  if (!m) return null;
  return { street: trimStreet(m[1].trim()), zip: m[2].replace(/\s/g, " "), city: m[3].replace(/\s+(Telefon|Tel|Fax|E-Mail|Email|Deutschland|Österreich|Germany|Austria|Česk\w*|Geschäftsführer|GF|Registergericht|Postadresse|Postfach|Inhaber|Vertreten|USt\w*|Amtsgericht|Handelsregister|Sitz).*$/i, "").trim(), country: null };
}

/** Alle Anschriften "Straße Nr, PLZ Ort" eines Textes (z. B. Standortseite), ohne Dubletten. */
export function addressesFromText(text, max = 20) {
  const re = new RegExp(`${STREET}\\s*[,|·]?\\s*${ZIPCITY}`, "g");
  const out = [];
  const seen = new Set();
  for (const m of text.matchAll(re)) {
    const a = addressFromText(m[0]);
    if (!a) continue;
    const k = `${a.zip}|${a.street}`;
    if (seen.has(k)) continue;
    seen.add(k);
    out.push(a);
    if (out.length >= max) break;
  }
  return out;
}

/** Öffentliche Funktions-E-Mail-Adressen (keine Personennamen) aus HTML. */
const ROLE = /^(info|office|verkauf|vertrieb|sales|anfrage|anfragen|angebot|kontakt|contact|mail|service|order|orders|bestellung|bestellungen|einkauf|purchasing|stahl|edelstahl|aluminium|alu|metall|technik|zentrale|post|shop|webshop|kundenservice|innendienst|dispo|disposition|logistik|vertrieb\.[a-z]+|verkauf\.[a-z]+|[a-z]{2,12}\.(info|verkauf|vertrieb|office))$/i;
export function roleEmails(html) {
  const found = new Set();
  const text = html.replace(/&#64;|&#x40;|\[at\]|\(at\)| at /gi, "@").replace(/&#46;|\[dot\]|\(dot\)/gi, ".");
  for (const m of text.matchAll(/(?:mailto:)?([A-Za-z0-9._%+-]{2,40})@([A-Za-z0-9.-]+\.[A-Za-z]{2,6})/g)) {
    const local = m[1].toLowerCase();
    const dom = m[2].toLowerCase();
    if (/\.(png|jpe?g|gif|svg|webp)$/.test(dom) || /sentry|wixpress|example|domain\.|godaddy|schema\.org/.test(dom)) continue;
    if (/datenschutz|privacy|dsb|bewerb|jobs?|karriere|career|hr|personal|presse|press|noreply|no-reply|webmaster|abuse/.test(local)) continue;
    if (!ROLE.test(local)) continue; // nur Funktionsadressen, keine Personen
    found.add(`${local}@${dom}`);
  }
  return [...found];
}

/** Telefonnummern aus tel:-Links (öffentliche Firmennummern). */
export function phones(html) {
  const out = new Set();
  for (const m of html.matchAll(/href=["']tel:([+\d\s()/.-]{6,25})["']/gi)) out.add(m[1].replace(/\s+/g, " ").trim());
  return [...out].slice(0, 4);
}
