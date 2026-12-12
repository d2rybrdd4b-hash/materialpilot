# MaterialPilot – Dein Material. Dein Preisvorteil.

B2B-Web-App zum Vergleichen von Halbzeugen (Stahl, Edelstahl, Aluminium, Guss) über mehrere Händler:
Materialsuche und Sammelbestellung, nachvollziehbare Gewichts- und Preisberechnung, Fracht je Händler,
Beschaffungsvarianten mit EHG als Referenzlieferant. **Gekauft wird immer direkt beim Originalhändler** –
MaterialPilot vermittelt keine Bestellungen und wickelt keine Zahlungen ab.

> **Lieferanten-Plattform (neu, `docs/PLATTFORM.md`):** Startseite mit Suche, **Preisvergleich** über öffentliche
> Shop-Preise, eigene Kundenpreise und „Preis auf Anfrage“, **Lieferanten-Radar** auf OpenStreetMap (Umkreis, Filter,
> Kontakt), **Lieferantenprofile** mit Quellen sowie ein **Anfrage-Assistent** mit Vorlagen (Preisanfrage, Eilanfrage,
> Rahmenvertrag, Bestellung, Kundenkonto). Anfragen gehen über das eigene E-Mail-Programm direkt an den Verkauf,
> Angebote werden eingetragen und verglichen. Alles läuft im Browser, ohne Server und ohne Konto.
>
> **Shop-Preise:** Ein Sammler liest 2× täglich öffentlich ausgewiesene Preise aus Online-Shops – nur wo
> robots.txt und AGB es zulassen (Entscheidung je Shop: `docs/PREISE.md`). Seite **Shop-Preise** (`/preise`):
> Suche, Werkstoff-/Form-Icons, Karte, Bestpreis bei gleichem Artikel und „Bestellen“ direkt beim Shop.
> Jeder Preis mit Zeitstempel und Quelle; Einheit/MwSt. nur, wenn der Shop sie angibt – sonst „?“. Kein Live-Preis,
> kein Bestand, keine Lieferzeit.
>
> Im **Vergleich** stammen echte Preise aus **eigenen Angeboten** (manuelle Eingabe oder CSV). Der **Demo-Modus** nutzt
> fiktive Händler mit synthetischen Werten und ist überall als solcher gekennzeichnet.

## Voraussetzungen

- Node.js **22** (getestet mit 22.23; `.nvmrc` vorhanden, `nvm use`) – alternativ Node ≥ 24
- npm 10+
- Für `better-sqlite3` werden vorkompilierte Binärdateien geladen. Falls nicht verfügbar: Build-Werkzeuge
  (Linux: `build-essential python3`, macOS: Xcode Command Line Tools, Windows: „Desktop development with C++“).

## Schnellstart

```bash
npm ci                 # Abhängigkeiten exakt nach package-lock.json
cp .env.example .env.local   # optional – Standardwerte funktionieren ohne Datei
npm run db:setup       # legt data/materialpilot.sqlite an, synchronisiert die Lieferantenliste
npm run seed:demo      # optional: Pilot-Anfrage (4 Positionen) als Demo-Vergleich
npm run dev            # http://localhost:3000
```

Produktionsmodus lokal: `npm run build && npm start`.

## Befehle

| Befehl | Zweck |
| --- | --- |
| `npm run dev` | Entwicklungsserver |
| `npm run build` / `npm start` | Produktions-Build / -Server |
| `npm run lint` | ESLint |
| `npm run typecheck` | TypeScript (`tsc --noEmit`) |
| `npm test` | Unit-Tests (Vitest): Parser, Geometrie, Preise, Fracht, Optimierer, Adapter, SSRF, CSV |
| `npm run test:e2e` | Playwright (Desktop 1440, Tablet 768, Mobile 375). **Vorher `npm run build`.** Nutzt eigene DB `data/e2e.sqlite` auf Port 3107 |
| `npm run db:setup` | Datenbank anlegen/migrieren (`MP_RESET_DB=1` löscht sie vorher) |
| `npm run seed:demo` | Demo-Anfrage anlegen (ohne Preise) |

Playwright-Browser: `npx playwright install chromium` (einmalig, falls nicht vorhanden).

## Datenmodi

| Modus | Datenquelle | Kennzeichnung |
| --- | --- | --- |
| **Demo** | Fiktive Händler („Demo Stahl Nord“ …) mit synthetischen Preisen, inkl. Fehlerfällen (Login erforderlich, Zeitüberschreitung, unbekannte Fracht, Bruttopreise, Fremdwährung ohne Kurs) | Lila Banner „DEMO-MODUS – synthetische Werte“, Badge je Karte |
| **Eigene Angebote** | Ihre Preise aus Angeboten, Warenkörben, Preislisten – je Position und Händler, inkl. Fracht/Konditionen, oder per CSV-Import | „Eigene Eingaben“ mit Zeitstempel |
| **Recherche** | Serverseitige Abrufe öffentlicher Händlerseiten – **nur für freigegebene Adapter**. Aktuell keiner freigegeben → ehrlicher Status je Händler, keine Preise | Status „Adapter nicht freigegeben“ / „nicht integriert“ |

### Lieferradar

Im Vergleich (Ansicht **Radar**) und unter **Lieferanten → Radar** werden Händler nach Entfernung und Richtung um den
Lieferort gezeigt, mit Umkreisfilter (50–2000 km) und – im Vergleich – zwei Liefermöglichkeiten je Händler:
**Lieferung** (nur mit bestätigter Fracht) und **Selbstabholung** (nur wenn bestätigt; ohne eigene Fahrtkosten).

- Entfernungen sind **Luftlinie**, keine Straßenkilometer.
- Standorte: Lieferort per „Meinen Standort verwenden“, Koordinaten oder eingefügtem Google-Maps-/OpenStreetMap-Link.
  Es werden keine Adressen an externe Geodienste gesendet.
- Reale Händler haben **keine vorgegebenen Standorte** (nicht verifiziert) – Sie tragen sie aus dem Angebot ein.
  Demo-Händler haben fiktive Standorte. Der Standard-Lieferort 87663 Lengenwang ist als „ungefähr (Ortsmitte)“ hinterlegt.
- `npm run seed:demo` legt zusätzlich „Beispiel mit Einzellängen (Demo)“ an, das Lieferung und Abholung vollständig zeigt.

Grundregeln der Berechnung: fehlende Preise, Frachten oder Lieferbestätigungen bleiben **„unbekannt“** und werden nie
als 0 gerechnet; ein Gesamtpreis erscheint nur, wenn alle Bestandteile bekannt sind. Brutto→Netto nur mit bekanntem
USt-Satz, Fremdwährung nur mit Kurs und Quelle. Einsparungen ggü. EHG werden nur bei gleicher, vollständig gesicherter
Bedarfserfüllung ausgewiesen. Details: [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md).

## Konfiguration (`.env.local`)

Siehe [.env.example](.env.example). Wichtig: `RESEARCH_FETCH_ENABLED=false` bleibt aus, bis für einen Adapter eine
dokumentierte Nutzungsfreigabe vorliegt (siehe [docs/SUPPLIERS.md](docs/SUPPLIERS.md)). Zugangsdaten zu Händlerportalen
werden **nicht** gespeichert – weder in `.env` noch in der Datenbank.

## Daten

- Lokale SQLite-Datei (Standard `data/materialpilot.sqlite`, per `.gitignore` ausgeschlossen).
- Export aller eigenen Daten als JSON und vollständiges Löschen unter **Einstellungen → Datenschutz**.
- Preisbeobachtungen werden append-only gespeichert (ein Trigger verhindert nachträgliche Änderungen;
  „Alle Daten löschen“ entfernt sie aus Datenschutzgründen vollständig).
- Wechsel auf PostgreSQL: Schema in `src/server/db/schema-sql.ts` / `tables.ts` ist relational ohne SQLite-Spezifika
  außer JSON-Textspalten und dem Trigger; mit `drizzle-orm/pg-core` portierbar (siehe docs/NEXT_STEPS.md).

## Fehlerbehebung

| Problem | Lösung |
| --- | --- |
| `Could not locate the bindings file` (better-sqlite3) | `npm rebuild better-sqlite3`; Node-Version prüfen (22 oder ≥ 24) |
| `no such table` / leere Lieferantenliste | `npm run db:setup` ausführen |
| Port 3000 belegt | `npx next dev -p 3001` |
| E2E: „Could not find a production build“ | erst `npm run build`, dann `npm run test:e2e` |
| E2E: Browser fehlt | `npx playwright install chromium` |
| Datenbank neu anlegen | `MP_RESET_DB=1 npm run db:setup` (löscht alle lokalen Daten!) |
| Recherche zeigt keine Preise | gewollt: kein Adapter freigegeben (docs/SUPPLIERS.md) |

## Projektstruktur

```
src/domain/      reine Fachlogik (Material, Parser, Geometrie, Preise, Fracht, Matching, Optimierer, CSV) – ohne I/O
src/server/      DB, Repository, Lieferanten-Registry, Adapter-Runner, SSRF-geschützter Fetch
src/app/         Next.js-Seiten und API-Routen
src/components/  UI (Designsystem in ui.tsx, Tokens in app/globals.css)
src/fixtures/    Demo-Verhalten der fiktiven Händler
src/static/       Browser-Version: SQLite-WASM, API-Router im Browser, statische Seiten (*.static.tsx)
tests/unit, tests/e2e, tests/e2e-static
docs/            PLAN, ARCHITECTURE, SUPPLIERS, VALIDATION, NEXT_STEPS, screenshots/
```

## Betrieb unter einer Adresse (Hosting)

### Kostenlos: Browser-Version oder Codespaces

Schritt-für-Schritt in **[docs/KOSTENLOS_BETREIBEN.md](docs/KOSTENLOS_BETREIBEN.md)**:

- **GitHub Pages / Cloudflare Pages** – `npm run build:static` baut eine statische Browser-Version nach `out/`.
  Dieselben API-Handler und Rechenregeln laufen im Browser, die Datenbank ist SQLite-WASM in IndexedDB.
  Workflow: `.github/workflows/pages.yml` veröffentlicht bei jedem Push auf `main` in den Branch `gh-pages`
  (live: https://d2rybrdd4b-hash.github.io/materialpilot/).
- **GitHub Codespaces** – `.devcontainer/` startet die volle Server-Version, auch aus einem privaten Repository.

### Eigener Server (Docker)

Die volle Version braucht einen Node-Server mit beschreibbarem Speicher (SQLite). Mitgeliefert:

- `Dockerfile` – Produktions-Image; Datenbank unter `/app/data` (als Volume/Datenträger einbinden).
- `render.yaml` – Vorlage für Render („New → Blueprint“). Persistenter Datenträger ist dort kostenpflichtig.
- `/api/health` – Gesundheitsprüfung für den Hoster.

```bash
docker build -t materialpilot .
docker run -p 3000:3000 -v materialpilot-data:/app/data -e APP_PASSWORD='<eigenes Passwort>' materialpilot
```

**Wichtig:** Es gibt keine Benutzerverwaltung. Unter einer öffentlichen Adresse **immer `APP_PASSWORD` setzen**
(Basic-Auth, Benutzer `APP_USER`, Standard `materialpilot`) – sonst kann jede Person mit der Adresse alle Daten sehen
und löschen. Das Passwort nur beim Hoster als geheime Variable hinterlegen, nie im Repository.

## Rechtliches

Impressum und Datenschutzerklärung sind Platzhalter (`/rechtliches`) und müssen vor einem öffentlichen Betrieb
ergänzt werden. Händlernamen werden nur zur Identifikation genannt; es werden keine Händlerlogos verwendet.
