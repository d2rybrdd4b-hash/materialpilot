import { describe, expect, it } from "vitest";
// @ts-expect-error – reines JS-Modul ohne Typen (Prüf-Skript)
import { cleanStreet, cleanCity, companyEmail, isPortalLink, cleanSites } from "../../scripts/suppliers/clean.mjs";
import { renderTemplate, mailtoHref, emlFile, positionsBlock } from "@/platform/templates";
import { buildSuppliers, priceAccess, nearest } from "@/platform/market";
import { EMPTY_SENDER, type RfqItem } from "@/platform/store";
import { classifyOffer, type PriceFile } from "@/domain/shop-prices";

describe("Lieferantendaten bereinigen", () => {
  it.each([
    ["Ihr Weg zu uns Mastel Metall GmbH Schindersgrube 8", "Schindersgrube 8"],
    ["OG Wallenmahd 54", "Wallenmahd 54"],
    ["Mariazeller Str. 25", "Mariazeller Str. 25"],
    ["Am Wasserwerk 13", "Am Wasserwerk 13"],
    ["GmbH Gewerbepark 6 -8", "Gewerbepark 6-8"],
    ["Peter-Müller-Straße 24", "Peter-Müller-Straße 24"],
    ["Postfach 1261", null],
    ["Gebäude 397", null],
    ["Alle Legierungen 5083", null],
  ])("Straße %s → %s", (raw, want) => {
    expect(cleanStreet(raw)).toBe(want);
  });
  it.each([
    ["Talheim am Neckar in", "Talheim am Neckar"],
    ["Mülheim an der Ruhr", "Mülheim an der Ruhr"],
    ["Altstätten Switzerland", "Altstätten"],
    ["Lüdenscheid Kontakt", "Lüdenscheid"],
    ["Wil SG Downloads AGB", "Wil SG"],
  ])("Ort %s → %s", (raw, want) => {
    expect(cleanCity(raw)).toBe(want);
  });
  it("nur E-Mails der Firma selbst, keine fremden Adressen von der Seite", () => {
    expect(companyEmail("verkauf@marks-gmbh.de", "https://www.marks-gmbh.de/", "marks")).toBe(true);
    expect(companyEmail("info@pader-stahl.de", "https://www.ehg-stahl.com/de", "ehg")).toBe(false);
    expect(companyEmail("sales@bhinnekabajanas.com", "https://www.bohler-edelstahl.com/de-at/", "boehler")).toBe(false);
    expect(companyEmail("info@schachermayer.de", "https://www.schachermayer.at/", "schachermayer")).toBe(true);
    expect(companyEmail("info@schachermayer.pl", "https://www.schachermayer.at/", "schachermayer")).toBe(false);
  });
  it("Portal-Link: Login/Registrierung ja, Newsletter/Nachhaltigkeit/Blog nein", () => {
    expect(isPortalLink("", "https://mastel-shop.de/account/login")).toBe(true);
    expect(isPortalLink("", "https://www.d-a.ch/da/leistungen/digitaler-datenaustausch/oci-anbindung/")).toBe(true);
    expect(isPortalLink("", "https://www.montanstahl.com/about/social-responsibility/")).toBe(false);
    expect(isPortalLink("", "https://www.schachermayer.at/unternehmen/newsletter/")).toBe(false);
    expect(isPortalLink("", "https://www.prometall.ch/de/blog/zu-besuch-bei-academic-motorsports-association")).toBe(false);
  });
  it("Doppelte Anschriften (Str./Straße) werden zusammengeführt, Textreste verworfen", () => {
    const s = cleanSites([
      { street: "Ludwig-Lutz-Straße 4", zip: "73479", city: "Ellwangen", lat: 48.9, lon: 10.1, precision: "address" },
      { street: "Ludwig-Lutz-Str. 4", zip: "73479", city: "Ellwangen", lat: 48.9, lon: 10.1, precision: "address" },
      { street: "Postfach 1261", zip: "73479", city: "Ellwangen", lat: 48.9, lon: 10.1, precision: "city" },
      { street: "Zürich 80", zip: "8081", city: "Zürich Helsana", lat: 47.3, lon: 8.5, precision: "city" },
    ]);
    expect(s).toHaveLength(1);
    expect(s[0].street).toBe("Ludwig-Lutz-Straße 4");
  });
});

const items: RfqItem[] = [
  { id: "a", text: "Rundstahl Ø 40 S235JR", qty: "12", unit: "m", note: "Zuschnitt 1 m", refUrl: null },
  { id: "b", text: "Flachstahl 50x10", qty: "", unit: "Stk", note: "", refUrl: null },
];

describe("Anfrage-Vorlagen", () => {
  it("Preisanfrage enthält Positionen, Menge, Platzhalter ohne Absender – keine erfundenen Werte", () => {
    const m = renderTemplate({ template: "price", supplierName: "X", items, sender: EMPTY_SENDER });
    expect(m.subject).toContain("Preisanfrage");
    expect(m.body).toContain("1. Rundstahl Ø 40 S235JR");
    expect(m.body).toContain("Menge: 12 m");
    expect(m.body).toContain("Hinweis: Zuschnitt 1 m");
    expect(m.body).toContain("Menge: bitte Staffel anbieten");
    expect(m.body).toContain("[Name, Firma, Kontakt]");
    expect(m.body).not.toMatch(/\d+,\d\d €/);
  });
  it("Bestellung übernimmt Angebotsnummer, Preise und Kundennummer", () => {
    const m = renderTemplate({
      template: "order",
      supplierName: "X",
      items,
      sender: { ...EMPTY_SENDER, company: "Muster GmbH", person: "Einkauf" },
      customerNumber: "K-4711",
      answer: { prices: { a: { price: "3.15", unit: "m" } }, freight: "", leadTime: "", offerNo: "AN-99", note: "", at: "2026-12-01T00:00:00Z" },
    });
    expect(m.subject).toBe("Bestellung zu Ihrem Angebot AN-99 – Muster GmbH");
    expect(m.body).toContain("Kundennummer bei Ihnen: K-4711");
    expect(m.body).toContain("Preis lt. Angebot: 3,15 € je m");
    expect(positionsBlock(items)).not.toContain("Preis lt. Angebot");
  });
  it("mailto kodiert Umlaute und Zeilenumbrüche, .eml ist UTF-8-Entwurf", () => {
    const href = mailtoHref("verkauf@example.org", "Größe Ø", "Zeile 1\nZeile 2");
    expect(href.startsWith("mailto:verkauf@example.org?subject=")).toBe(true);
    expect(href).toContain("%0A");
    expect(decodeURIComponent(href.split("subject=")[1]!.split("&")[0]!)).toBe("Größe Ø");
    const eml = emlFile("a@b.de", null, "Größe", "Text");
    expect(eml).toContain("X-Unsent: 1");
    expect(eml).toContain("Subject: =?UTF-8?B?");
    expect(Buffer.from(eml.match(/B\?(.+)\?=/)![1]!, "base64").toString("utf8")).toBe("Größe");
  });
});

describe("Marktplatz-Daten", () => {
  const prices: PriceFile = {
    version: 1,
    generatedAt: "2026-12-12T00:00:00Z",
    note: "TESTDATEN",
    userAgent: "test",
    shops: [{ id: "testshop", name: "Testshop", base: "https://shop.example.org/", auto: true, reason: "", state: "ok", stoppedBy: null, pages: 1, offers: 1, location: { street: "Weg 1", zip: "87700", city: "Memmingen", country: "DE", lat: 47.98, lon: 10.18, precision: "address", sourceUrl: "https://shop.example.org/impressum" } }],
    offers: [{ id: "o1", shopId: "testshop", url: "https://shop.example.org/a", name: "Rundstahl Ø 40 S235", price: "2.90", currency: "EUR", vat: "net", unit: "kg", method: "jsonld", fetchedAt: "2026-12-12T00:00:00Z" }],
  } as unknown as PriceFile;
  const dir = [{ id: "dirsup", name: "Verzeichnis-Händler", type: "DISTRIBUTOR" as const, groups: ["STEEL"], website: "https://dir.example.org/", status: "ok" as const, checkedAt: "2026-12-12T00:00:00Z", sites: [{ label: "Kempten", street: "Str. 2", zip: "87435", city: "Kempten", lat: 47.72, lon: 10.31, precision: "address", sourceUrl: "https://dir.example.org/impressum", kind: "impressum" }], emails: [{ address: "verkauf@dir.example.org", sourceUrl: "https://dir.example.org/kontakt" }], phones: [], shopUrl: null, portalUrl: "https://dir.example.org/login", note: null }];

  it("führt Preisdatei, Verzeichnis und Registry zusammen – Preisanzahl nur aus echten Angeboten", () => {
    const offers = prices.offers.map(classifyOffer);
    const all = buildSuppliers(prices, dir as never, offers);
    const shop = all.find((s) => s.id === "testshop")!;
    const d = all.find((s) => s.id === "dirsup")!;
    expect(shop.priceCount).toBe(1);
    expect(shop.sites[0]!.city).toBe("Memmingen");
    expect(priceAccess(shop).publicPrices).toBe(true);
    expect(d.priceCount).toBe(0);
    expect(priceAccess(d)).toEqual({ publicPrices: false, account: true, request: true });
    expect(all.some((s) => s.id === "ehg")).toBe(true);
  });
  it("nächster Standort nach Luftlinie", () => {
    const d = buildSuppliers(null, dir as never, []).find((s) => s.id === "dirsup")!;
    const n = nearest(d, { lat: 47.73, lon: 10.32, label: "Kempten" });
    expect(n.site?.city).toBe("Kempten");
    expect(n.km).toBeLessThan(5);
    expect(nearest(d, null).km).toBeNull();
  });
});
