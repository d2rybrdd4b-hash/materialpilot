# Entwicklungsplan MaterialPilot MVP

Grundlage: `MASTER_PROMPT.md` (verbindlich). Designbilder in `design-reference/` sind nur Atmosphäre; deren Texte/Zahlen sind keine Datenquelle.

## Ausgangslage (geprüft am 2026-12-11)

- Arbeitsverzeichnis war leer, kein Git, kein GitHub-Remote für `materialpilot` in der Sitzung verfügbar → lokales Repo, nur lokale Commits, kein Push.
- Bereitgestellt: `MASTER_PROMPT.md`, `START_HERE.md`, `public/assets/{brand,icons,photos}`, `design-reference/*.png`. Werden unverändert übernommen.
- Laufzeit: Node 22 LTS. Netzwerk der Entwicklungsumgebung erlaubt **keine** Händler-Domains → reale Abrufe können hier weder entwickelt noch getestet werden.

## Technische Entscheidungen

| Thema | Wahl | Grund |
|---|---|---|
| Framework | Next.js 16 (App Router), React 19, TypeScript strict | Vorgabe |
| Styling | Tailwind CSS 4 mit Design-Tokens in `globals.css` | Vorgabe; shadcn-CLI braucht Registry-Netz → eigene schlanke, zugängliche Komponenten im shadcn-Stil |
| ORM/DB | Drizzle ORM + better-sqlite3 (SQLite lokal) | genau ein ORM; kein Engine-Download nötig; Schema-SQL versioniert in `src/server/db/schema-sql.ts` |
| Geld | decimal.js | keine Float-Akkumulation |
| Validierung | Zod 4 | Eingaben, API, Importe |
| Tests | Vitest (Domäne), Playwright (E2E, Desktop + Mobile) | Vorgabe |

## Etappen, Aufgaben und Akzeptanzkriterien

### A – Setup, Designsystem, Datenmodell, Kalkulator
- [x] Projektgerüst, Skripte `dev/build/lint/typecheck/test/test:e2e/db:setup/seed:demo`, Lockfile.
  - AK: `npm ci` funktioniert; alle Skripte laufen.
- [x] Design-Tokens (Farben aus Master-Prompt), Basiskomponenten, Logo/Icons/Fotos aus `public/assets`.
  - AK: kein ®, keine Lieferantenlogos, Status immer Text + Farbe, Fokusringe sichtbar.
- [x] Materialstamm (16 Güten + Aliase, Dichten mit Quelle), Parser für Freitext (Ø/ø/x/×/Dezimalkomma/Fremdsprachen).
  - AK: GG25 → EN-GJL-250, nie 1.4425; 42CrMoV4 nur Kandidat mit Bestätigung; 16MnCrS5 ≠ 16MnCr5.
- [x] Geometrie/Gewicht, Preisnormalisierung, Abnahmeregeln, Positions- und Lieferantensumme (Decimal).
  - AK: Pilotwerte (39,46 / 88,78 / 5,55 / 144,76 kg/m) in Tests; unbekannt ≠ 0.

### B – Suche, Sammelbestellung, Karten, EHG, manueller Import
- [x] Startseite mit Freitext + strukturierter Eingabe, Kategorien, Formen.
- [x] Sammelbestellung: Tabelle (hinzufügen/duplizieren/löschen), Mehrzeilentext, CSV, Bild/PDF als Vorschau mit manuellem Abtippen (keine OCR-Zusage), Pflichtbestätigung.
- [x] Vergleichsseite: Lieferantenkarten, Ansicht „Pro Position“, Tabelle, Filter, Sortierung, EHG-Karte immer.
- [x] Manuelle Angebote je Position/Lieferant inkl. EHG; Fracht je Lieferant (bestätigt / unbekannt / Szenario).
- [x] CSV-Import von Angeboten, CSV-Export, Druckansicht.
  - AK: Nutzer kann ohne Konto echte Anfrage + echte Händlerangebote erfassen und vergleichen.

### C – Adapter, Cache, Fehlerzustände, Optimierer
- [x] `SupplierAdapter`-Schnittstelle, Registry, Runner (Concurrency, Timeout, Retry/Backoff, Abbruch), Cache mit TTL ohne `fetchedAt`-Fälschung.
- [x] Demo-Adapter (synthetische, fiktive Händler), Manuell-Adapter, deaktivierte reale Adapter mit Blocker.
- [x] SSRF-sicherer Fetch (Allowlist, private IPs, Redirects, Größe/Zeit) + JSON-LD-Parser gegen eigene Fixtures.
- [x] Optimierer: EHG komplett, beste Einzellösung, Splits mit 2–3 Lieferanten; exakt bzw. als Heuristik gekennzeichnet.
  - AK: kein „Bestpreis“ bei unvollständigen Angeboten; Fracht je Lieferant nur einmal.

### D – QA, Doku, CI
- [x] Unit-Tests aller Testfälle aus Abschnitt 10, E2E Desktop/Mobile, Screenshots.
- [x] GitHub-Actions-Workflow (läuft erst nach einem Push – nicht ausgeführt).
- [x] `README.md`, `docs/ARCHITECTURE.md`, `docs/SUPPLIERS.md`, `docs/VALIDATION.md`, `docs/NEXT_STEPS.md`.

## Nicht im MVP (bewusst)
Echte Händlerabrufe (keine Freigabe, Netz gesperrt), OCR/KI-Import, Login/Mandanten, Zahlungen, Bestellübermittlung, Zuschnittoptimierung, Preisverlauf-Charts. Details in `docs/NEXT_STEPS.md`.
