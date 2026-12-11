import { describe, expect, it } from "vitest";
import { runSearch, type RunnerOptions } from "@/server/adapters/runner";
import { TtlCache, ageInfo } from "@/server/adapters/cache";
import { adaptersFor, statusAdapter } from "@/server/adapters/registry";
import { parseJsonLdProducts } from "@/server/adapters/jsonld";
import { guardedLookup, hostAllowed, isPrivateAddress, validateTarget } from "@/server/net/safe-fetch";
import type { AdapterResult, SupplierAdapter } from "@/server/adapters/types";
import { DEMO_SUPPLIERS, REAL_SUPPLIERS } from "@/server/suppliers-registry";
import { calcSupplier } from "@/domain/pricing/supplier";
import { line } from "./helpers";
import type dns from "node:dns";

const L = [line("16MnCr5 rund 80, 6 m", "a"), line("GG25 Ø160 2,4 m", "b"), line("42CrMo4+QT Ø30 12 m", "c")];
const delivery = { postcode: "87663", city: "Lengenwang", country: "DE" };
const ctx = (signal = new AbortController().signal) => ({ signal, runId: "t", mode: "DEMO" as const, now: () => new Date("2026-12-11T10:00:00Z") });
const opts = (o: Partial<RunnerOptions> = {}): RunnerOptions => ({ concurrency: 3, perDomain: 1, timeoutMs: 200, retries: 2, backoffMs: 1, ...o });

function fake(id: string, impl: SupplierAdapter["search"], extra: Partial<SupplierAdapter> = {}): SupplierAdapter {
  return { id, supplierId: id, domain: id, enabled: true, cacheable: false, search: impl, ...extra };
}
const ok = (id: string, fetchedAt = new Date().toISOString()) => ({ supplierId: id, status: "OK" as const, message: "", offers: [], quote: null, fetchedAt });

describe("Adapter-Runner", () => {
  it("Zeitüberschreitung liefert TIMEOUT, andere Ergebnisse kommen trotzdem", async () => {
    const seen: string[] = [];
    const res = await runSearch(
      [fake("slow", () => new Promise(() => {})), fake("fast", async () => ok("fast"))],
      L, delivery, ctx(), opts(), (r) => seen.push(`${r.supplierId}:${r.status}`),
    );
    expect(seen[0]).toBe("fast:OK");
    expect(res.find((r) => r.supplierId === "slow")!.status).toBe("TIMEOUT");
  });
  it("Login-Pflicht wird als eigener Status gemeldet (nicht 'kein Material')", async () => {
    const res = await runSearch([fake("p", async () => ({ ...ok("p"), status: "LOGIN_REQUIRED" }))], L, delivery, ctx(), opts(), () => {});
    expect(res[0]!.status).toBe("LOGIN_REQUIRED");
  });
  it("Retry nur bei transienten Fehlern", async () => {
    let n = 0;
    const res = await runSearch([fake("x", async () => (++n < 3 ? { ...ok("x"), status: "NETWORK_ERROR" } : ok("x")))], L, delivery, ctx(), opts(), () => {});
    expect(res[0]!.status).toBe("OK");
    expect(res[0]!.attempts).toBe(3);
    let m = 0;
    await runSearch([fake("y", async () => (m++, { ...ok("y"), status: "LOGIN_REQUIRED" }))], L, delivery, ctx(), opts(), () => {});
    expect(m).toBe(1);
  });
  it("Abbruch beendet laufende Adapter", async () => {
    const ac = new AbortController();
    setTimeout(() => ac.abort(), 20);
    const res = await runSearch([fake("h", () => new Promise(() => {}))], L, delivery, ctx(ac.signal), opts({ timeoutMs: 5000 }), () => {});
    expect(res[0]!.status).toBe("ABORTED");
  });
  it("Concurrency: höchstens 1 Anfrage je Domain", async () => {
    let active = 0;
    let max = 0;
    const slow = async (id: string) => {
      active++;
      max = Math.max(max, active);
      await new Promise((r) => setTimeout(r, 20));
      active--;
      return ok(id);
    };
    await runSearch([1, 2, 3].map((i) => fake(`d${i}`, () => slow(`d${i}`), { domain: "same.example" })), L, delivery, ctx(), opts(), () => {});
    expect(max).toBe(1);
  });
  it("Cache-Treffer behalten den ursprünglichen Abrufzeitpunkt", async () => {
    const cache = new TtlCache<AdapterResult>(60_000);
    let calls = 0;
    const a = fake("c", async () => (calls++, ok("c", "2026-12-11T08:00:00.000Z")), { cacheable: true });
    await runSearch([a], L, delivery, ctx(), opts({ cache }), () => {});
    const [second] = await runSearch([a], L, delivery, ctx(), opts({ cache }), () => {});
    expect(calls).toBe(1);
    expect(second!.fromCache).toBe(true);
    expect(second!.fetchedAt).toBe("2026-12-11T08:00:00.000Z");
    expect(ageInfo(second!.fetchedAt, new Date("2026-12-11T10:00:00Z"), 60)).toEqual({ minutes: 120, stale: true });
  });
  it("TTL läuft ab", () => {
    let t = 0;
    const c = new TtlCache<number>(1000, () => t);
    c.set("k", 1);
    t = 999;
    expect(c.get("k")).toBe(1);
    t = 1000;
    expect(c.get("k")).toBeUndefined();
  });
});

describe("Demo- und Status-Adapter", () => {
  it("Demo liefert nur synthetische, gekennzeichnete Angebote fiktiver Händler", async () => {
    const res = await runSearch(adaptersFor("DEMO", DEMO_SUPPLIERS, { demoSpeed: 0 }), L, delivery, ctx(), opts({ timeoutMs: 1000 }), () => {});
    const offers = res.flatMap((r) => r.offers);
    expect(offers.length).toBeGreaterThan(0);
    expect(offers.every((o) => o.source === "DEMO" && o.verification === "SYNTHETIC" && o.url === null)).toBe(true);
    expect(res.find((r) => r.supplierId === "demo-portal")!.status).toBe("LOGIN_REQUIRED");
    expect(res.find((r) => r.supplierId === "demo-langsam")!.status).toBe("TIMEOUT");
    // Demo-Ocel: CZK ohne Kurs → Gusspreis gesperrt, nicht 0
    const ocel = res.find((r) => r.supplierId === "demo-ocel")!;
    const t = calcSupplier("demo-ocel", L, ocel.offers, ocel.quote);
    const cast = t.positions.find((p) => p.line.id === "b")!;
    expect(cast.calc!.total).toBeNull();
  });
  it("Reale Händler: kein simulierter Abruf, ehrlicher Status", async () => {
    const res = await runSearch(adaptersFor("RESEARCH", REAL_SUPPLIERS), L, delivery, { ...ctx(), mode: "RESEARCH" }, opts({ concurrency: 10 }), () => {});
    expect(res.every((r) => r.offers.length === 0)).toBe(true);
    expect(res.find((r) => r.supplierId === "ehg")!.status).toBe("NOT_INTEGRATED");
    expect(res.find((r) => r.supplierId === "jabimetal")!.status).toBe("DISABLED");
    const s = statusAdapter(REAL_SUPPLIERS.find((x) => x.id === "kloeckner")!);
    expect((await s.search(L, delivery, ctx())).status).toBe("NOT_INTEGRATED");
  });
});

describe("SSRF-Schutz", () => {
  it("private und lokale Adressen werden erkannt", () => {
    for (const ip of ["127.0.0.1", "10.1.2.3", "192.168.0.10", "172.20.0.1", "169.254.169.254", "0.0.0.0", "::1", "fd00::1", "::ffff:127.0.0.1", "100.64.0.1"]) {
      expect(isPrivateAddress(ip), ip).toBe(true);
    }
    expect(isPrivateAddress("93.184.216.34")).toBe(false);
  });
  it("nur https, nur Allowlist, keine IPs, keine Zugangsdaten", () => {
    const allow = ["jabimetal.at"];
    expect(validateTarget("https://www.jabimetal.at/eshop/art/1", allow).hostname).toBe("www.jabimetal.at");
    expect(() => validateTarget("http://www.jabimetal.at/", allow)).toThrow();
    expect(() => validateTarget("https://evil.example/", allow)).toThrow();
    expect(() => validateTarget("https://jabimetal.at.evil.example/", allow)).toThrow();
    expect(() => validateTarget("https://127.0.0.1/", ["127.0.0.1"])).toThrow();
    expect(() => validateTarget("https://u:p@jabimetal.at/", allow)).toThrow();
    expect(() => validateTarget("https://jabimetal.at:8443/", allow)).toThrow();
    expect(hostAllowed("shop.jabimetal.at", allow)).toBe(true);
  });
  it("DNS-Auflösung auf private IP wird beim Verbindungsaufbau blockiert", async () => {
    const fakeLookup = ((_h: string, _o: unknown, cb: (e: null, a: dns.LookupAddress[]) => void) => cb(null, [{ address: "10.0.0.5", family: 4 }])) as unknown as typeof dns.lookup;
    const lookup = guardedLookup(fakeLookup);
    const err = await new Promise<Error | null>((resolve) => lookup("rebind.example", {}, (e) => resolve(e)));
    expect(err?.message).toContain("Blockierte Zieladresse");
  });
});

describe("JSON-LD-Parser (eigene synthetische Fixtures)", () => {
  const html = `<html><head>
    <script type="application/ld+json">{"@context":"https://schema.org","@graph":[{"@type":"Product","name":"Rundstahl 16MnCr5 Ø80 <b>x</b>","sku":"TEST-80","offers":{"@type":"Offer","priceCurrency":"EUR","price":"12.34","availability":"https://schema.org/InStock","priceSpecification":{"@type":"UnitPriceSpecification","price":"12.34","priceCurrency":"EUR","unitCode":"MTR","valueAddedTaxIncluded":false}}}]}</script>
    <script type="application/ld+json">{ kaputt </script></head><body><script>alert(1)</script></body></html>`;
  it("liest Produkt, Preis, Einheit und Steuerstatus", () => {
    const [p] = parseJsonLdProducts(html);
    expect(p).toMatchObject({ sku: "TEST-80", price: "12.34", currency: "EUR", priceUnit: "M", taxIncluded: false, availability: "InStock" });
  });
  it("ohne Steuerangabe bleibt der Status unbekannt; ungültige Preise werden verworfen", () => {
    const [p] = parseJsonLdProducts(`<script type="application/ld+json">{"@type":"Product","name":"X","offers":{"price":"auf Anfrage"}}</script>`);
    expect(p!.taxIncluded).toBeNull();
    expect(p!.price).toBeNull();
    expect(parseJsonLdProducts("<html>keine Daten</html>")).toEqual([]);
  });
});
