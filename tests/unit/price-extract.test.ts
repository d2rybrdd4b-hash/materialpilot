import { describe, expect, it } from "vitest";
// @ts-expect-error – reines JS-Modul ohne Typen (Sammler-Skript)
import { extractOffers, normalizePrice, sitemapLocs, looksLikeMaterial, vatHint, unitNear } from "../../scripts/prices/extract.mjs";
// @ts-expect-error – reines JS-Modul ohne Typen
import { parseRobots, robotsAllows } from "../../scripts/prices/robots.mjs";

const page = (body: string) => `<html><head><title>T</title></head><body>${body}</body></html>`;

describe("Preis-Extraktion (nur strukturierte Shop-Angaben)", () => {
  it("normalisiert Preise und verwirft 0 und Unsinn", () => {
    expect(normalizePrice("92.76")).toBe("92.76");
    expect(normalizePrice("1.234,50")).toBe("1234.5");
    expect(normalizePrice("2,09")).toBe("2.09");
    expect(normalizePrice(12)).toBe("12");
    expect(normalizePrice("0,00")).toBeNull();
    expect(normalizePrice("auf Anfrage")).toBeNull();
    expect(normalizePrice(undefined)).toBeNull();
  });

  it("liest JSON-LD Product/Offer inkl. @graph und MwSt.-Angabe", () => {
    const ld = { "@context": "https://schema.org", "@graph": [{ "@type": "Product", name: "Rundstahl 80 mm 16MnCr5", sku: "111", offers: { "@type": "Offer", price: "92.76", priceCurrency: "EUR", priceSpecification: { "@type": "UnitPriceSpecification", price: 92.76, valueAddedTaxIncluded: false, unitCode: "MTR" } } }] };
    const r = extractOffers(page(`<script type="application/ld+json">${JSON.stringify(ld)}</script><h1>Rundstahl</h1>`));
    expect(r.offers).toHaveLength(1);
    expect(r.offers[0]).toMatchObject({ name: "Rundstahl 80 mm 16MnCr5", price: "92.76", currency: "EUR", vat: "net", unit: "m", method: "json-ld" });
  });

  it("lässt MwSt. und Einheit unbekannt, wenn die Seite beides nicht eindeutig sagt", () => {
    const ld = { "@type": "Product", name: "Flachstahl 40x10", offers: { price: "5.85", priceCurrency: "EUR" } };
    const r = extractOffers(page(`<script type="application/ld+json">${JSON.stringify(ld)}</script><p>5,85 € netto, 7,08 € brutto</p>`));
    expect(r.offers[0]).toMatchObject({ vat: "unknown", unit: "unknown" });
  });

  it("erkennt Einheit direkt hinter dem Preis und eindeutigen Netto-Hinweis", () => {
    const ld = { "@type": "Product", name: "Rundrohr", offers: { price: "2.35", priceCurrency: "EUR" } };
    const r = extractOffers(page(`<script type="application/ld+json">${JSON.stringify(ld)}</script><p>2,35 € / kg zzgl. MwSt.</p>`));
    expect(r.offers[0]).toMatchObject({ vat: "net", unit: "kg" });
  });

  it("Microdata und Meta als Rückfall; 0,00 € ergibt KEIN Angebot", () => {
    expect(extractOffers(page(`<span itemprop="name" content="GG25 rund 160"></span><meta itemprop="price" content="123.40"><meta itemprop="priceCurrency" content="EUR">`)).offers[0]).toMatchObject({ price: "123.4", currency: "EUR", method: "microdata" });
    expect(extractOffers(page(`<meta property="product:price:amount" content="9.90"><meta property="product:price:currency" content="EUR">`)).offers[0]).toMatchObject({ price: "9.9", method: "meta" });
    expect(extractOffers(page(`<meta itemprop="price" content="0.00">`)).offers).toEqual([]);
    expect(extractOffers(page(`<p>Preise nach Login</p>`)).loginOrRequest).toBe(true);
  });

  it("Hilfsfunktionen: Sitemap, URL-Vorauswahl, MwSt., Einheit", () => {
    expect(sitemapLocs("<urlset><url><loc>https://a.de/x</loc></url><url><loc><![CDATA[https://a.de/y]]></loc></url></urlset>")).toEqual(["https://a.de/x", "https://a.de/y"]);
    expect(looksLikeMaterial("https://a.de/stahl/rundstahl-s235-20mm")).toBe(true);
    expect(looksLikeMaterial("https://a.de/blog/rundstahl-news")).toBe(false);
    expect(looksLikeMaterial("https://a.de/impressum")).toBe(false);
    expect(vatHint("Preise inkl. MwSt.")).toBe("gross");
    expect(vatHint("alle Preise zzgl. 19 % MwSt.")).toBe("net");
    expect(vatHint("nichts")).toBeNull();
    expect(unitNear("nur 12,40 € pro Meter", "12.4")).toBe("m");
  });

  it("robots.txt: Sperren werden beachtet", () => {
    const g = parseRobots("User-agent: *\nDisallow: /*?\nDisallow: /checkout/\nAllow: /\n\nUser-agent: ClaudeBot\nDisallow: /");
    const ua = "MaterialPilotBot/0.2";
    expect(robotsAllows(g, ua, "/stahl/rund")).toBe(true);
    expect(robotsAllows(g, ua, "/suche?q=1")).toBe(false);
    expect(robotsAllows(g, ua, "/checkout/x")).toBe(false);
  });
});

describe("Anschrift aus Impressum", () => {
  it("JSON-LD PostalAddress und Freitext", async () => {
    // @ts-expect-error – reines JS-Modul
    const { addressFromJsonLd, addressFromText } = await import("../../scripts/prices/extract.mjs");
    const ld = { "@type": "Organization", address: { "@type": "PostalAddress", streetAddress: "Hauptstraße 5", postalCode: "12345", addressLocality: "Musterstadt", addressCountry: "DE" } };
    expect(addressFromJsonLd(`<script type="application/ld+json">${JSON.stringify(ld)}</script>`)).toEqual({ street: "Hauptstraße 5", zip: "12345", city: "Musterstadt", country: "DE" });
    expect(addressFromText("Impressum Beispiel GmbH Industriestraße 12 a, 2345 Brunn am Gebirge Telefon: 0")).toMatchObject({ street: "Industriestraße 12 a", zip: "2345", city: "Brunn am Gebirge" });
    expect(addressFromText("Muster GmbH · Am Hafen 3 · D-47119 Duisburg · Tel.")).toMatchObject({ zip: "47119", city: "Duisburg" });
    expect(addressFromText("keine Adresse")).toBeNull();
  });
});

describe("Varianten, Namen, Währung", () => {
  it("fasst gleich benannte Varianten zu einem ab-Preis zusammen und entfernt Shop-Suffix", async () => {
    // @ts-expect-error – reines JS-Modul
    const { extractOffers } = await import("../../scripts/prices/extract.mjs");
    const ld = { "@type": "Product", name: "Kupferronde SF-Cu | Muster Metallmarkt GmbH", offers: [{ price: "20.5", priceCurrency: "EUR" }, { price: "12.1", priceCurrency: "EUR" }, { price: "33", priceCurrency: "EUR" }] };
    const r = extractOffers(`<script type="application/ld+json">${JSON.stringify(ld)}</script>`);
    expect(r.offers).toHaveLength(1);
    expect(r.offers[0]).toMatchObject({ name: "Kupferronde SF-Cu", price: "12.1", priceFrom: true, variants: 3 });
  });
  it("Varianten mit eigenem Namen bleiben einzeln", async () => {
    // @ts-expect-error – reines JS-Modul
    const { extractOffers } = await import("../../scripts/prices/extract.mjs");
    const ld = { "@type": "Product", name: "Rundstahl S235", offers: [{ name: "Ø20", price: "5", priceCurrency: "EUR" }, { name: "Ø30", price: "9", priceCurrency: "EUR" }] };
    const names = extractOffers(`<script type="application/ld+json">${JSON.stringify(ld)}</script>`).offers.map((o: { name: string }) => o.name);
    expect(names).toEqual(["Rundstahl S235 – Ø20", "Rundstahl S235 – Ø30"]);
  });
  it("Microdata: Artikelname aus H1, Währung nur bei Währungszeichen am Preis", async () => {
    // @ts-expect-error – reines JS-Modul
    const { extractOffers, currencyNear } = await import("../../scripts/prices/extract.mjs");
    const r = extractOffers(`<span itemprop="name" content="Shopname"></span><h1>Flach 20 x 4 mm 1.4301</h1><meta itemprop="price" content="13.98"><p>13,98 € / m inkl. MwSt.</p>`);
    expect(r.offers[0]).toMatchObject({ name: "Flach 20 x 4 mm 1.4301", currency: "EUR", unit: "m", vat: "gross" });
    expect(currencyNear("Preis 1.234,50 Kč", "1234.5")).toBe("CZK");
    expect(currencyNear("nur 5", "5")).toBeNull();
  });
});
