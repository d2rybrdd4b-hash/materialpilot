/**
 * Wertet die Erkundung aus und schreibt einen kompakten Bericht (Log): robots.txt-Regeln, AGB-Passagen zu
 * automatisiertem Zugriff, Shop-System, strukturierte Preisdaten (JSON-LD/Microdata), Login-Pflicht, netto/brutto.
 * Es werden nur kurze Auszüge ausgegeben – keine vollständigen Seiten.
 */
import fs from "node:fs";
import path from "node:path";

const IN = path.resolve(process.argv[2] ?? "probe-out");
const read = (p) => (fs.existsSync(p) ? fs.readFileSync(p, "utf8") : "");
const text = (html) => html.replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>/gi, " ").replace(/<[^>]+>/g, " ").replace(/&nbsp;/g, " ").replace(/&amp;/g, "&").replace(/\s+/g, " ");
const KEYS = /(automatisiert|automatische[nrs]? (Abruf|Auslesen|Zugriff)|Crawler|Crawl|Robot|Spider|Scrap|Bots?\b|Data[- ]?Mining|systematisch\w* (Abruf|Auslesen|Auswertung)|Datenbank\w*|Preisvergleich|Screen)/gi;

function excerpts(t, max = 6) {
  const out = [];
  for (const m of t.matchAll(KEYS)) {
    const s = Math.max(0, m.index - 220);
    out.push("…" + t.slice(s, m.index + 260).trim() + "…");
    if (out.length >= max) break;
  }
  return out;
}

function shopSystem(html) {
  const sys = [];
  if (/shopware/i.test(html)) sys.push("Shopware");
  if (/cdn\.shopify|Shopify\./i.test(html)) sys.push("Shopify");
  if (/woocommerce/i.test(html)) sys.push("WooCommerce");
  if (/jtl-shop|jtl_token|JTL-Shop/i.test(html)) sys.push("JTL");
  if (/Magento|mage\/cookies/i.test(html)) sys.push("Magento");
  if (/gambio/i.test(html)) sys.push("Gambio");
  if (/oxid/i.test(html)) sys.push("OXID");
  if (/xtcommerce|xt:Commerce|modified eCommerce/i.test(html)) sys.push("xt/modified");
  if (/PrestaShop|prestashop/i.test(html)) sys.push("PrestaShop");
  if (/__NEXT_DATA__|_next\/static/.test(html)) sys.push("Next.js");
  if (/data-reactroot|__NUXT__|ng-version/.test(html)) sys.push("SPA");
  return sys.join(",") || "?";
}

function structured(html) {
  const ld = [...html.matchAll(/<script[^>]+application\/ld\+json[^>]*>([\s\S]*?)<\/script>/gi)].map((m) => m[1]);
  const types = new Set();
  const offers = [];
  for (const raw of ld) {
    try {
      const walk = (o) => {
        if (!o || typeof o !== "object") return;
        if (Array.isArray(o)) return o.forEach(walk);
        if (o["@type"]) types.add(String(o["@type"]));
        if (o.offers) {
          const arr = Array.isArray(o.offers) ? o.offers : [o.offers];
          for (const of of arr) offers.push({ name: String(o.name ?? "").slice(0, 80), price: of.price ?? of.lowPrice, cur: of.priceCurrency, avail: of.availability, spec: of.priceSpecification ? JSON.stringify(of.priceSpecification).slice(0, 160) : undefined });
        }
        Object.values(o).forEach(walk);
      };
      walk(JSON.parse(raw));
    } catch {
      types.add("(ungültiges JSON-LD)");
    }
  }
  const micro = (html.match(/itemprop=["']price["']/gi) ?? []).length;
  const metaPrice = /property=["']product:price:amount["']/i.test(html);
  return { ldTypes: [...types].slice(0, 12), offers: offers.slice(0, 4), microdataPrices: micro, ogPrice: metaPrice };
}

function priceHints(html) {
  const t = text(html);
  const eur = (t.match(/\d{1,3}(\.\d{3})*,\d{2}\s?(€|EUR)/g) ?? []).slice(0, 6);
  return {
    eurSamples: eur,
    netto: /zzgl\.?\s*(gesetzl\.?\s*)?(MwSt|USt)|netto|exkl\.?\s*MwSt/i.test(t),
    brutto: /inkl\.?\s*(gesetzl\.?\s*)?(MwSt|USt)|brutto/i.test(t),
    loginForPrices: /(Preise?|Preisanzeige)[^.]{0,60}(nach|erst nach|nur nach)[^.]{0,20}(Anmeldung|Login|Registrierung)|(Anmelden|Login|einloggen)[^.]{0,40}um[^.]{0,30}Preise/i.test(t),
    perKg: /€\s*\/\s*kg|EUR\s*\/\s*kg|je kg|pro kg/i.test(t),
    perM: /€\s*\/\s*m\b|je (lfd\.?\s*)?m\b|pro (lfd\.?\s*)?Meter/i.test(t),
  };
}

const dirs = fs.readdirSync(IN).filter((d) => fs.statSync(path.join(IN, d)).isDirectory()).sort();
for (const id of dirs) {
  const dir = path.join(IN, id);
  const info = JSON.parse(read(path.join(dir, "info.json")) || "{}");
  const robots = read(path.join(dir, "robots.txt"));
  const home = read(path.join(dir, "home.html"));
  const agb = read(path.join(dir, "agb.html"));
  const samples = fs.readdirSync(dir).filter((f) => f.startsWith("sample-")).map((f) => [f, read(path.join(dir, f))]);
  console.log(`\n===== ${id} (${info.base}) =====`);
  console.log("SEITEN:", JSON.stringify(info.pages?.map((p) => ({ n: p.name, s: p.skipped ?? p.status, u: p.final ?? p.url })) ?? []));
  const rl = robots.split(/\r?\n/).filter((l) => /^(user-agent|disallow|allow|crawl-delay|sitemap)\s*:/i.test(l.trim()));
  console.log(`ROBOTS (${rl.length} Zeilen):`, rl.length > 40 ? rl.slice(0, 40).join(" | ") + " | …" : rl.join(" | "));
  console.log("SYSTEM:", shopSystem(home), "| HOME:", JSON.stringify(structured(home)), JSON.stringify(priceHints(home)));
  for (const [f, h] of samples) console.log(`${f.toUpperCase()}:`, shopSystem(h), JSON.stringify(structured(h)), JSON.stringify(priceHints(h)));
  const agbText = text(agb);
  console.log(`AGB (${agbText.length} Zeichen):`, agbText ? excerpts(agbText).join("\n    ") || "keine Passagen zu automatisiertem Zugriff gefunden" : "nicht gefunden");
  const impText = text(read(path.join(dir, "impressum.html")));
  const impEx = impText ? excerpts(impText, 3) : [];
  if (impEx.length) console.log("IMPRESSUM/HINWEISE:", impEx.join("\n    "));
  const prodLinks = (info.linksSample ?? []).filter((h) => /artikel|art\/|produkt|product|rund|stahl|kat\/|shop|category|kategorie/i.test(h)).slice(0, 15);
  console.log("LINKS:", prodLinks.join(" "));
  console.log("SITEMAPS:", (info.sitemaps ?? []).join(" "));
}
