/**
 * Erkundung (einmalig, manuell per Workflow): je Shop robots.txt, Startseite, AGB-Seite und Beispielseiten speichern,
 * um zu entscheiden, ob und wie Preise automatisiert gelesen werden dürfen. Respektiert robots.txt, 2 s Abstand.
 */
import fs from "node:fs";
import path from "node:path";
import { SHOPS, UA } from "./shops.mjs";
import { parseRobots, robotsAllows, crawlDelay } from "./robots.mjs";

const OUT = path.resolve(process.argv[2] ?? "probe-out");
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const only = process.env.SHOPS ? process.env.SHOPS.split(",") : null;

async function get(url) {
  try {
    const res = await fetch(url, { headers: { "User-Agent": UA, "Accept-Language": "de-DE,de;q=0.9" }, redirect: "follow", signal: AbortSignal.timeout(20000) });
    const text = await res.text();
    return { status: res.status, url: res.url, type: res.headers.get("content-type"), text };
  } catch (e) {
    return { status: 0, url, type: null, text: "", error: String(e) };
  }
}

const summary = [];
for (const shop of SHOPS.filter((s) => !only || only.includes(s.id))) {
  const dir = path.join(OUT, shop.id);
  fs.mkdirSync(dir, { recursive: true });
  const info = { id: shop.id, base: shop.base, pages: [] };
  const robots = await get(`${shop.base}/robots.txt`);
  fs.writeFileSync(path.join(dir, "robots.txt"), robots.text.slice(0, 200_000));
  info.robotsStatus = robots.status;
  const groups = robots.status === 200 && !/<html/i.test(robots.text) ? parseRobots(robots.text) : [];
  const delay = Math.max(2, crawlDelay(groups, UA) ?? 0) * 1000;
  info.crawlDelay = delay / 1000;
  const fetchPage = async (name, url) => {
    const u = new URL(url, shop.base);
    if (!robotsAllows(groups, UA, u.pathname + u.search)) {
      info.pages.push({ name, url: u.href, skipped: "robots.txt" });
      return null;
    }
    await sleep(delay);
    const r = await get(u.href);
    fs.writeFileSync(path.join(dir, `${name}.html`), r.text.slice(0, 3_000_000));
    info.pages.push({ name, url: u.href, final: r.url, status: r.status, type: r.type, bytes: r.text.length, error: r.error });
    return r;
  };
  const home = await fetchPage("home", "/");
  const links = home ? [...home.text.matchAll(/href=["']([^"']+)["']/gi)].map((m) => m[1]) : [];
  const agb = links.find((h) => /agb|geschaeftsbedingungen|geschäftsbedingungen|terms|obchodni|vop/i.test(h));
  const imp = links.find((h) => /impressum|imprint/i.test(h));
  if (agb) await fetchPage("agb", agb);
  if (imp) await fetchPage("impressum", imp);
  for (const [i, s] of shop.samples.entries()) await fetchPage(`sample-${i}`, s);
  // Sitemap-Hinweise für spätere Produktsuche
  info.sitemaps = robots.text.split(/\r?\n/).filter((l) => /^sitemap:/i.test(l.trim())).map((l) => l.split(/:\s*/).slice(1).join(":").trim());
  info.linksSample = [...new Set(links)].filter((h) => !/^(#|javascript:|mailto:|tel:)/.test(h)).slice(0, 400);
  fs.writeFileSync(path.join(dir, "info.json"), JSON.stringify(info, null, 2));
  summary.push({ id: shop.id, robots: info.robotsStatus, crawlDelay: info.crawlDelay, pages: info.pages.map((p) => `${p.name}:${p.skipped ?? p.status}`).join(" ") });
  console.log(JSON.stringify(summary.at(-1)));
}
fs.writeFileSync(path.join(OUT, "summary.json"), JSON.stringify(summary, null, 2));
