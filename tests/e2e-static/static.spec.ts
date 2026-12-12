import { expect, test } from "@playwright/test";

// Kartenkacheln in Tests nicht von OpenStreetMap laden (Nutzungsrichtlinie, kein Netz in CI nötig).
const TILE_PNG = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8/x8AAwMCAO+ip1sAAAAASUVORK5CYII=", "base64");
test.beforeEach(async ({ page }) => {
  await page.route("https://tile.openstreetmap.org/**", (r) => r.fulfill({ status: 200, contentType: "image/png", body: TILE_PNG }));
});

test("Browser-Version: Demo-Vergleich, Radar, Persistenz, recherchierte Standorte – ohne Server", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (m) => m.type() === "error" && errors.push(m.text()));

  await page.goto("./");
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Alle Lieferanten");
  await expect(page.getByTestId("static-banner")).toContainText("Alle Daten liegen nur in diesem Browser");
  // Alle sichtbar geladenen Bilder müssen unter dem Basispfad auflösen (warten, bis sie fertig geladen sind)
  await expect.poll(() => page.evaluate(() => [...document.images].filter((i) => i.loading !== "lazy").every((i) => i.complete && i.naturalWidth > 0)), { timeout: 10_000 }).toBe(true);

  // Beim ersten Start werden zwei Demo-Vergleiche angelegt
  await page.goto("./vergleiche/");
  await expect(page.getByTestId("request-item")).toHaveCount(2);
  await page.getByText("Beispiel mit Einzellängen (Demo)").click();
  await expect(page).toHaveURL(/vergleiche\/ansicht\/\?id=/);
  await page.getByRole("button", { name: /Suchlauf starten/ }).click();
  await expect(page.getByTestId("run-panel")).toContainText("abgeschlossen", { timeout: 20_000 });
  await page.getByRole("tab", { name: "Radar" }).click();
  await expect(page.getByTestId("radar")).toContainText("Demo-Händler Alpen · 77 km Luftlinie");

  // Daten überstehen einen Reload (IndexedDB)
  await page.waitForTimeout(300);
  await page.reload();
  await expect(page.getByTestId("run-panel")).toContainText("abgeschlossen");

  // Recherchierte Standorte mit Quelle
  await page.goto("./lieferanten/");
  await page.getByRole("tab", { name: "Radar" }).click();
  await expect(page.getByTestId("radar-row-ehg")).toContainText("Wallenmahd 54, 6850 Dornbirn");

  // Shop-Preise: echte Sammler-Datei wird unter dem Basispfad geladen (Liste oder leerer Zustand, nie Ladefehler)
  await page.goto("./preise/");
  await expect(page.getByRole("heading", { name: "Preisvergleich" })).toBeVisible();
  await expect(page.getByTestId("prices-count")).toBeVisible();
  await expect(page.getByText("Preisdatei nicht ladbar")).toHaveCount(0);

  // Plattform-Seiten laufen ohne Server unter dem Basispfad
  await page.goto("./radar/");
  await expect(page.getByRole("heading", { name: "Lieferanten im Umkreis" })).toBeVisible();
  await expect(page.getByTestId("supplier-radar-map")).toBeVisible();
  await page.goto("./anfragen/");
  await expect(page.getByRole("heading", { name: "Material anfragen" })).toBeVisible();
  await page.goto("./lieferant/?id=ehg");
  await expect(page.getByTestId("supplier-name")).toContainText("EHG");
  await page.goto("./projekt/");
  await expect(page.getByLabel("Material suchen (Freitext)")).toBeVisible();

  // Export als Datei
  await page.goto("./einstellungen/");
  const [download] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: /Alle Daten exportieren/ }).click()]);
  expect(download.suggestedFilename()).toMatch(/^materialpilot-export-.*\.json$/);

  expect(errors).toEqual([]);
});
