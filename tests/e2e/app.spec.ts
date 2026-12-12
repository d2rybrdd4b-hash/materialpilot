import { expect, test, type APIRequestContext } from "@playwright/test";
import path from "node:path";

// Kartenkacheln in Tests nicht von OpenStreetMap laden (Nutzungsrichtlinie, kein Netz in CI nötig).
const TILE_PNG = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8/x8AAwMCAO+ip1sAAAAASUVORK5CYII=", "base64");
test.beforeEach(async ({ page }) => {
  await page.route("https://tile.openstreetmap.org/**", (r) => r.fulfill({ status: 200, contentType: "image/png", body: TILE_PNG }));
});

async function createRequest(request: APIRequestContext, lines: string[], dataMode = "MANUAL") {
  // Positionen über den echten Parser im Browser-Bundle zu erzeugen wäre umständlich; die API validiert serverseitig.
  const { parseLines } = await import("../../src/domain/material/parse");
  const { confirmLine } = await import("../../src/domain/material/validate");
  const parsed = parseLines(lines.join("\n"), (i) => `p${i}${Date.now() % 100000}`).map(confirmLine);
  const res = await request.post("/api/requests", {
    data: { name: "E2E-Anfrage", dataMode, delivery: { postcode: "87663", city: "Lengenwang", country: "DE" }, lines: parsed },
  });
  expect(res.ok()).toBeTruthy();
  return { id: (await res.json()).id as string, lines: parsed };
}

test("Einzelsuche im Demo-Modus: Fortschritt, Kennzeichnung, EHG-Referenz, Fehlerzustände", async ({ page }) => {
  await page.goto("/projekt");
  await page.getByLabel("Material suchen (Freitext)").fill("16MnCr5 rund 80, 6 m");
  const preview = page.getByTestId("parse-preview");
  await expect(preview).toContainText("16MnCr5 Rund Ø80");
  await expect(preview).toContainText("nicht automatisch eine durchgehende Stange");
  await page.getByLabel("Ich habe die erkannten Angaben geprüft").check();
  await page.getByRole("button", { name: "Preise vergleichen" }).last().click();
  await expect(page).toHaveURL(/\/vergleiche\/[0-9a-f-]{36}/);
  await expect(page.getByText("DEMO-MODUS – synthetische Werte")).toBeVisible();
  const run = page.getByTestId("run-panel");
  await expect(run).toContainText("abgeschlossen", { timeout: 15_000 });
  await expect(run).toContainText(/Suchlauf run-[0-9a-f]{8}/);
  await expect(run).toContainText("Login erforderlich");
  await expect(run).toContainText("Zeitüberschreitung");
  await expect(page.getByTestId("card-ehg")).toBeVisible();
  await expect(page.getByTestId("card-ehg")).toContainText("Referenz");
  await expect(page.getByTestId("card-demo-nord")).toContainText("Demo – fiktiver Händler");
  // Position einzeln aufklappbar mit Rechenweg
  await page.getByTestId("card-demo-nord").getByRole("button", { name: /Details zu/ }).first().click();
  await expect(page.getByTestId("card-demo-nord")).toContainText("Berechnungsweg");
  // Kein Bestpreis-Badge ohne gesicherte Daten
  await expect(page.getByText("günstigste gesicherte Komplettlösung")).toHaveCount(0);
  // Ansichten
  await page.getByRole("tab", { name: "Pro Position" }).click();
  await expect(page.getByRole("heading", { level: 3, name: /16MnCr5 Rund Ø80 · 6 m/ })).toBeVisible();
  await page.getByRole("tab", { name: "Tabelle" }).click();
  await expect(page.getByRole("table")).toBeVisible();
});

test("Sammelbestellung: Textimport, Korrektur, Pflichtbestätigung, Vergleich mit eigenen Angeboten", async ({ page }) => {
  await page.goto("/sammelbestellung");
  await page.getByLabel("Eine Position pro Zeile").fill("16MnCr5 rund 80, 6 m\n16MnCr5 Ø120 3 m\nGG25 Ø160 2,4 m\n42CrMoV4 Ø30 12 m\nFoo99 Ø40 2 m");
  await page.getByRole("button", { name: "Erkennen" }).click();
  const prev = page.getByTestId("import-preview");
  await expect(prev).toContainText("5 erkannte Position(en)");
  await expect(prev).toContainText("EN-GJL-250");
  await expect(prev).toContainText("Vorschlag: 42CrMo4+QT");
  await page.getByRole("button", { name: "Übernehmen und einzeln prüfen" }).click();
  await expect(page.getByTestId("bulk-line")).toHaveCount(5);
  // Fehlerhafte Position verhindert den Vergleich
  const submit = page.getByRole("button", { name: "Preise vergleichen" });
  await page.getByLabel("Ich habe alle Positionen geprüft").check();
  await expect(submit).toBeDisabled();
  await page.getByRole("button", { name: "Position 5 löschen" }).click();
  await expect(page.getByTestId("bulk-line")).toHaveCount(4);
  // Bestätigung wird nach Änderung zurückgesetzt
  await expect(page.getByLabel("Ich habe alle Positionen geprüft")).not.toBeChecked();
  // Position 1 korrigieren: Einzellänge ergänzen
  await page.getByRole("button", { name: "Position 1 bearbeiten" }).click();
  await page.getByLabel("Einzellänge (mm)").first().fill("3000");
  await page.getByRole("button", { name: "Position 1 duplizieren" }).click();
  await expect(page.getByTestId("bulk-line")).toHaveCount(5);
  await page.getByRole("button", { name: "Position 2 löschen" }).click();
  await page.getByText("Eigene Angebote").first().click();
  await page.getByLabel("Ich habe alle Positionen geprüft").check();
  await submit.click();
  await expect(page).toHaveURL(/\/vergleiche\//);
  await expect(page.getByText("Eigene Angebote (privat, lokal gespeichert)")).toBeVisible();
  await expect(page.getByTestId("card-ehg")).toBeVisible();
});

test("EHG manuell + zweiter Händler: Fracht einmal, Einsparung bei gleicher Basis, sichere Links", async ({ page, request }) => {
  const { id } = await createRequest(request, ["16MnCr5 Ø80 2 x 3 m", "42CrMo4+QT Ø30 4 x 3 m"]);
  await page.goto(`/vergleiche/${id}`);
  const ehg = page.getByTestId("card-ehg");
  await expect(ehg).toContainText("kein bepreistes Angebot");

  const fillOffer = async (price: string, url?: string) => {
    const dlg = page.getByRole("dialog");
    await dlg.getByLabel("Preis", { exact: true }).fill(price);
    await dlg.getByLabel("Zuschnitt", { exact: true }).selectOption("INCLUDED");
    await dlg.getByLabel("Bestand", { exact: true }).selectOption("QTY_CONFIRMED");
    if (url) await dlg.getByLabel("Produktlink beim Händler").fill(url);
    await dlg.getByRole("button", { name: "Speichern" }).click();
    await expect(dlg).toBeHidden();
  };
  const fillFreight = async (amount: string) => {
    const dlg = page.getByRole("dialog");
    await dlg.getByLabel("Status").selectOption("CONFIRMED");
    await dlg.getByLabel("€ netto", { exact: true }).fill(amount);
    await dlg.getByLabel("Quelle").fill("Angebot E2E");
    await dlg.getByLabel("Lieferung an Lieferort").selectOption("CONFIRMED");
    await dlg.getByRole("button", { name: "Speichern" }).click();
    await expect(dlg).toBeHidden();
  };

  await ehg.getByRole("button", { name: /Angebot für 16MnCr5/ }).click();
  await fillOffer("20", "https://shop.ehg-stahl.com/de");
  await ehg.getByRole("button", { name: /Angebot für 42CrMo4/ }).click();
  await fillOffer("10");
  await ehg.getByRole("button", { name: "Fracht & Konditionen" }).click();
  await fillFreight("50");
  await expect(ehg.getByTestId("supplier-total")).toHaveText("290,00 €"); // 6×20 + 12×10 + 50 (Fracht einmal)

  // Link: neuer Tab, noopener/noreferrer
  const link = ehg.getByRole("link", { name: /16MnCr5 Ø80/ });
  await expect(link).toHaveAttribute("target", "_blank");
  await expect(link).toHaveAttribute("rel", "noopener noreferrer");

  // Zweiter Händler (selbst angelegt)
  await page.getByRole("button", { name: "Lieferant hinzufügen" }).click();
  const add = page.getByRole("dialog");
  await add.getByLabel("Name", { exact: true }).fill("Testhandel E2E");
  await add.getByRole("button", { name: "Anlegen und hinzufügen" }).click();
  const card = page.locator("[data-testid^='card-custom-testhandel-e2e']");
  await card.getByRole("button", { name: /Angebot für 16MnCr5/ }).click();
  await fillOffer("15");
  await card.getByRole("button", { name: /Angebot für 42CrMo4/ }).click();
  await fillOffer("8");
  await card.getByRole("button", { name: "Fracht & Konditionen" }).click();
  await fillFreight("50");
  await expect(card.getByTestId("supplier-total")).toHaveText("236,00 €");
  await expect(card).toContainText("günstigste gesicherte Komplettlösung");
  await expect(page.getByText(/Ersparnis ggü\. EHG-Referenz: 54,00\s€ \(18,6\s%\)/)).toBeVisible();
});

test("Unbekannte Fracht bleibt unbekannt – kein Gesamtpreis", async ({ page, request }) => {
  const { id, lines } = await createRequest(request, ["C45 Ø50 2 x 3 m"]);
  const offer = {
    id: `o-${Date.now()}`, demandLineId: lines[0]!.id, supplierId: "ehg",
    offered: { gradeId: "C45", shape: "ROUND", dims: { d: 50 } },
    priceAmount: "12.5", priceUnit: "M", taxBasis: "NET", saleMode: "CUT_TO_LENGTH", cutting: "INCLUDED",
    stockStatus: "QTY_CONFIRMED", source: "MANUAL", fetchedAt: new Date().toISOString(),
  };
  expect((await request.post(`/api/requests/${id}/offers`, { data: { offer } })).ok()).toBeTruthy();
  await page.goto(`/vergleiche/${id}`);
  const ehg = page.getByTestId("card-ehg");
  await expect(ehg).toContainText("75,00 €");
  await expect(ehg.getByTestId("supplier-total")).toHaveText("nicht vollständig");
  await expect(ehg).toContainText("Fracht");
  await expect(ehg).toContainText("unbekannt");
});

test("Recherche-Modus: keine simulierten Preise, ehrlicher Status", async ({ page, request }) => {
  const { id } = await createRequest(request, ["16MnCr5 Ø80 6 m"]);
  await page.goto(`/vergleiche/${id}`);
  await page.getByRole("tab", { name: "Recherche" }).click();
  await expect(page.getByTestId("run-panel")).toContainText("abgeschlossen", { timeout: 15_000 });
  await expect(page.getByText("Adapter nicht freigegeben").first()).toBeVisible();
  await expect(page.getByText("nicht integriert").first()).toBeVisible();
  await expect(page.getByTestId("position-row")).toHaveCount(0);
});

test("Foto-Import ohne OCR: Vorschau + manueller Workflow", async ({ page }) => {
  await page.goto("/sammelbestellung");
  await page.getByRole("tab", { name: "Foto / PDF" }).click();
  await expect(page.getByText("Keine automatische Texterkennung im MVP")).toBeVisible();
  await page.getByLabel(/Foto \(PNG\/JPEG\) oder PDF/).setInputFiles(path.join(process.cwd(), "public/assets/photos/steel.webp"));
  await expect(page.getByText("Nur PNG, JPEG oder PDF erlaubt.")).toBeVisible();
  await page.getByLabel("Positionen abtippen").fill("S235JR Flach 50x10 4x 2000mm");
  await page.getByRole("button", { name: "Erkennen" }).click();
  await expect(page.getByTestId("import-preview")).toContainText("1 erkannte Position(en)");
});

test("Lieferanten: Filter und Statusanzeige", async ({ page }) => {
  await page.goto("/lieferanten");
  await expect(page.getByRole("article", { name: "EHG" })).toContainText("Referenz – Preise manuell");
  await page.getByLabel("Suche").fill("jabi");
  await expect(page.getByRole("article")).toHaveCount(1);
  await expect(page.getByRole("article", { name: "Jabimetal" })).toContainText("Adapter vorbereitet, nicht freigegeben");
});

test("Mobile/Responsive: keine horizontale Scrollpflicht", async ({ page, request }) => {
  const { id } = await createRequest(request, ["16MnCr5 Ø80 6 m", "GG25 Ø160 2,4 m"], "DEMO");
  for (const url of ["/", "/radar", "/anfragen", "/lieferant?id=ehg", "/projekt", "/sammelbestellung", "/lieferanten", "/einstellungen", `/vergleiche/${id}`]) {
    await page.goto(url);
    await page.waitForLoadState("networkidle");
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    expect(overflow, url).toBeLessThanOrEqual(1);
  }
});

test("Lieferradar: Lieferung vs. Abholung, Umkreis, Händlerstandort per Kartenlink", async ({ page, request }) => {
  const { id } = await createRequest(request, ["42CrMo4+QT Ø30 4 x 3000 mm", "C45 Ø50 2 x 3000 mm"], "DEMO");
  await page.goto(`/vergleiche/${id}?start=1`);
  await expect(page.getByTestId("run-panel")).toContainText("abgeschlossen", { timeout: 15_000 });
  await page.getByRole("tab", { name: "Radar" }).click();
  const radar = page.getByTestId("radar");
  await expect(radar).toContainText("ungefähr (Ortsmitte)");
  await expect(radar.getByText(/Günstigste vollständige Lieferung/)).toBeVisible();
  await expect(radar).toContainText("Demo-Händler Nord · 409 km");
  await expect(radar).toContainText("Demo-Händler Alpen · 77 km Luftlinie, Fahrtkosten nicht enthalten");
  await expect(page.getByTestId("radar-row-demo-alpen")).toContainText("ohne Fracht, ohne eigene Fahrtkosten");
  await expect(page.getByTestId("radar-row-demo-nord")).toContainText("keine Selbstabholung");
  await expect(page.getByRole("region", { name: /Lieferradar-Karte/ })).toBeVisible();

  // Umkreis 100 km: Nord (409 km) fällt heraus, Abholung bei Alpen bleibt
  await page.getByLabel("Umkreis").selectOption("100");
  await expect(page.getByTestId("radar-row-demo-nord")).toContainText("außerhalb Umkreis");
  await expect(radar).toContainText("keine vollständig bepreiste Lieferung im Umkreis");

  // EHG: nächstgelegener recherchierter Standort mit Quelle; eigener Standort per OpenStreetMap-Link überschreibt ihn
  const ehgRow = page.getByTestId("radar-row-ehg");
  await expect(ehgRow).toContainText("recherchierte Adresse");
  await expect(ehgRow).toContainText("Wallenmahd 54, 6850 Dornbirn");
  await expect(ehgRow).toContainText("nächster von 5 Standorten");
  await ehgRow.getByRole("button", { name: "Standort ändern" }).click();
  const dlg = page.getByRole("dialog");
  await dlg.getByLabel("Koordinaten oder Kartenlink").fill("https://www.openstreetmap.org/#map=12/47.70/10.95");
  await expect(dlg).toContainText("Erkannt: Breite 47.70000, Länge 10.95000");
  await dlg.getByRole("button", { name: "Standort speichern" }).click();
  await expect(dlg).toBeHidden();
  await expect(page.getByTestId("radar-row-ehg")).toContainText("vom Nutzer eingetragen");
  await expect(page.getByTestId("radar-row-ehg")).toContainText(/2\d km O/);
  // Aufräumen, damit andere Tests unabhängig bleiben
  await request.delete("/api/suppliers/ehg/location");
});

test("Lieferantenseite: Radar ohne Preise, reale Händler nur mit recherchierten Standorten (Quelle)", async ({ page }) => {
  await page.goto("/lieferanten");
  await expect(page.getByRole("article", { name: "Kloeckner Metals Germany" })).toContainText("3 recherchierte Standorte");
  await page.getByRole("tab", { name: "Radar" }).click();
  const radar = page.getByTestId("radar");
  await expect(radar).toContainText(/Ohne Standort \(2\d\)/);
  await expect(page.getByTestId("radar-row-kloeckner")).toContainText("Auweg 40, 93055 Regensburg");
  await expect(page.getByTestId("radar-row-batzer")).toContainText("Gräfelfing");
  await expect(page.getByTestId("radar-row-lech-stahlwerke")).toContainText("Hersteller (Werk)");
  await expect(radar).not.toContainText("Günstigste");
  await page.getByText("Fiktive Demo-Händler einblenden").click();
  await expect(page.getByTestId("radar-row-demo-alpen")).toContainText("fiktiver Demo-Standort");
});

test("Shop-Preise: Suche, Filter, Einheit/MwSt. ehrlich, Bestellen beim Händler, Karte", async ({ page }) => {
  // Test-Preisdatei (eindeutig TESTDATEN) statt der echten Sammler-Datei
  const fixture = await import("node:fs").then((fs) => fs.readFileSync(path.join(__dirname, "../fixtures/prices-test.json"), "utf8"));
  await page.route("**/prices/latest.json", (r) => r.fulfill({ status: 200, contentType: "application/json", body: fixture }));
  await page.goto("/preise");
  await expect(page.getByRole("heading", { name: "Preisvergleich" })).toBeVisible();
  await expect(page.getByTestId("price-card")).toHaveCount(4);
  // Gleicher Artikel (Rund Ø40, €/kg netto) bei zwei Shops → günstigster markiert
  await expect(page.getByTestId("price-best")).toHaveCount(1);
  await expect(page.getByTestId("price-card").filter({ has: page.getByTestId("price-best") })).toContainText("2,90");
  // Unbekannte Einheit/MwSt. bleiben sichtbar unbekannt
  const flat = page.getByTestId("price-card").filter({ hasText: "Flachstahl" });
  await expect(flat).toContainText("Einheit ?");
  await expect(flat).toContainText("MwSt. ?");
  // Bestellen = Link zum Händler, neuer Tab, ohne Referrer
  const order = flat.getByTestId("price-order");
  await expect(order).toHaveAttribute("href", "https://example.org/flach-50x10");
  await expect(order).toHaveAttribute("rel", /noopener/);
  // Suche mit Materialangabe
  await page.getByTestId("prices-search").fill("rund 40 S235");
  await expect(page.getByTestId("price-card")).toHaveCount(2);
  await page.getByTestId("prices-search").fill("");
  // Werkstoff-Filter
  await page.getByRole("button", { name: "Aluminium" }).click();
  await expect(page.getByTestId("price-card")).toHaveCount(1);
  await page.getByRole("button", { name: "Aluminium" }).click();
  // Karte
  await page.getByRole("button", { name: "Karte" }).click();
  await expect(page.getByRole("region", { name: "Karte: Shops mit Preisen" })).toBeVisible();
  await expect(page.locator(".mp-pin-pill").first()).toContainText("3");
  await page.getByRole("button", { name: "Liste" }).click();
  // Quellen
  await page.getByTestId("prices-sources").locator("summary").click();
  await expect(page.getByTestId("prices-sources")).toContainText("robots.txt");
});

async function stubMarket(page: import("@playwright/test").Page) {
  const fs = await import("node:fs");
  const prices = fs.readFileSync(path.join(__dirname, "../fixtures/prices-test.json"), "utf8");
  const dir = fs.readFileSync(path.join(__dirname, "../fixtures/directory-test.json"), "utf8");
  await page.route("**/prices/latest.json", (r) => r.fulfill({ status: 200, contentType: "application/json", body: prices }));
  await page.route("**/suppliers/directory.json", (r) => r.fulfill({ status: 200, contentType: "application/json", body: dir }));
  // Lieferort Kempten vorbelegen (sonst Geolocation/Nominatim nötig)
  await page.addInitScript(() => localStorage.setItem("mp-price-origin", JSON.stringify({ lat: 47.73, lon: 10.32, label: "87435 Kempten" })));
}

test("Plattform: Startseite mit echten Zahlen, Radar im Umkreis, Lieferantenprofil", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await stubMarket(page);
  await page.goto("/");
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Alle Lieferanten");
  await expect(page.getByTestId("home-stats")).toContainText("öffentliche Shop-Preise");
  await expect(page.getByTestId("location-chip").first()).toContainText("87435 Kempten");
  // Suche führt in den Preisvergleich
  await page.getByTestId("home-search").fill("rund 40 S235");
  await page.getByTestId("home-search").press("Enter");
  await expect(page).toHaveURL(/\/preise\?q=rund/);
  await expect(page.getByTestId("price-card")).toHaveCount(2);
  // Lieferanten ohne öffentliche Preise erscheinen als „Preis auf Anfrage“
  await expect(page.getByTestId("prices-on-request")).toContainText("Testhandel Allgäu (TESTDATEN)");

  // Radar: 25 km um Kempten → nur Allgäu, 200 km → auch Tirol
  await page.goto("/radar");
  await expect(page.getByTestId("supplier-radar-map")).toBeVisible();
  await page.getByRole("button", { name: "25 km" }).click();
  const list = page.getByTestId("radar-list");
  await expect(list).toContainText("Testhandel Allgäu");
  await expect(list).not.toContainText("Testmetall Tirol");
  await page.getByRole("button", { name: "200 km" }).click();
  await expect(list).toContainText("Testmetall Tirol");
  const listToggle = page.getByRole("button", { name: /^Liste \(/ });
  if (await listToggle.isVisible()) await listToggle.click(); // Handy: Liste statt Karte
  await list.getByText("Testhandel Allgäu (TESTDATEN)").click();
  const sel = page.getByTestId("radar-selected");
  await expect(sel).toContainText("Teststraße 1, 87435 Kempten");
  await expect(sel.getByRole("link", { name: "Kundenkonto" })).toHaveAttribute("href", "https://allgaeu.example.org/login");
  await sel.getByRole("link", { name: /Profil/ }).click();
  await expect(page.getByTestId("supplier-name")).toHaveText("Testhandel Allgäu (TESTDATEN)");
  await expect(page.getByText("verkauf@allgaeu.example.org")).toBeVisible();
  // Eigener Kundenpreis bleibt lokal gespeichert
  await page.getByLabel("Artikel").fill("Rund 40 S235");
  await page.getByLabel("Preis in Euro netto").fill("2,55");
  await page.getByRole("button", { name: "Speichern" }).click();
  await expect(page.getByTestId("customer-prices")).toContainText("2,55 €");
  expect(errors).toEqual([]);
});

test("Anfrage-Assistent: Positionen → Lieferanten → Vorlage → Senden → Angebot → Vergleich → Bestellung", async ({ page }) => {
  await stubMarket(page);
  // Aus dem Preisvergleich auf die Anfrageliste
  await page.goto("/preise");
  await page.getByTestId("price-add-rfq").first().click();
  await expect(page.getByTestId("cart-bar")).toContainText("1");
  await page.getByTestId("cart-bar").click();
  await expect(page).toHaveURL(/\/anfragen/);
  await expect(page.getByTestId("rfq-items").locator("li")).toHaveCount(1);
  await page.getByTestId("rfq-item-text").fill("Flachstahl 50x10 S235JR, 6 m");
  await page.getByTestId("rfq-item-qty").fill("10");
  await page.getByTestId("rfq-item-add").click();
  await expect(page.getByTestId("rfq-items").locator("li")).toHaveCount(2);
  await page.getByTestId("rfq-next").click();
  // Lieferanten: nach Entfernung, zwei wählen
  const sup = page.getByTestId("rfq-suppliers");
  await sup.getByText("Testhandel Allgäu (TESTDATEN)").click();
  await sup.getByText("Testmetall Tirol (TESTDATEN)").click();
  await page.getByTestId("rfq-next").click();
  await page.getByRole("radio", { name: /Eilanfrage/ }).click();
  await page.getByLabel("Projekt / Betreff").fill("Halle 3");
  await page.getByTestId("rfq-create").click();
  // Je Lieferant eine eigene Mail an die öffentliche Firmenadresse
  const cards = page.getByTestId("mail-card");
  await expect(cards).toHaveCount(2);
  const first = cards.filter({ hasText: "Testhandel Allgäu" });
  await expect(first.getByTestId("mail-open")).toHaveAttribute("href", /^mailto:verkauf@allgaeu\.example\.org\?subject=EILANFRAGE/);
  await expect(first.getByTestId("mail-body")).toContainText("2. Flachstahl 50x10 S235JR, 6 m");
  await expect(first.getByTestId("mail-body")).toContainText("Menge: 10 Stk");
  await first.getByTestId("mail-mark-sent").click();
  await cards.filter({ hasText: "Testmetall Tirol" }).getByTestId("mail-mark-sent").click();
  await page.getByRole("button", { name: "Zum Ausgang" }).click();
  // Angebote eintragen
  const out = page.getByTestId("outbox");
  await out.getByTestId("answer-open").first().click();
  await page.getByTestId("answer-price").nth(1).fill("4,20");
  await page.getByLabel("Angebotsnummer").fill("AN-1");
  await page.getByTestId("answer-save").click();
  await out.getByTestId("answer-open").nth(1).click();
  await page.getByTestId("answer-price").nth(1).fill("3,95");
  await page.getByTestId("answer-save").click();
  const cmp = page.getByTestId("offer-compare");
  await expect(cmp).toContainText("3,95 €");
  await expect(cmp.locator("td.text-ok")).toContainText("3,95");
  await expect(cmp).toContainText("unbekannt"); // Fracht nicht angegeben → unbekannt, nicht 0
  // Bestellung aus dem Angebot
  await out.getByTestId("order-open").first().click();
  await expect(page.getByTestId("mail-body")).toContainText("hiermit bestellen wir");
  await page.getByTestId("mail-open").evaluate((a) => a.removeAttribute("href"));
  await page.getByTestId("mail-open").click();
  await page.keyboard.press("Escape");
  await expect(out).toContainText("Bestellt");
  // Kundenpreise aus Angeboten erscheinen im Preisvergleich
  await page.goto("/preise");
  await expect(page.getByTestId("prices-mine")).toContainText("Flachstahl 50x10");
});
