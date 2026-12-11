# Architektur

## Überblick

```
Browser (React 19, Next.js App Router)
  │  Seiten: / · /sammelbestellung · /vergleiche/[id] · /lieferanten · /einstellungen
  │  Berechnung läuft clientseitig mit derselben Fachlogik wie serverseitig (src/domain)
  ▼
API-Routen (src/app/api, Zod-validiert, Rate-Limit, JSON-Fehler)
  │  requests · offers · quotes · runs (NDJSON-Stream) · suppliers · settings · data · verify-product
  ▼
Server (src/server, `server-only`)
  ├─ repo.ts            Repository über Drizzle ORM
  ├─ db/                SQLite (better-sqlite3), Schema v1 in schema-sql.ts, Migration beim Öffnen
  ├─ suppliers-registry Lieferantenstamm (real + Demo), wird bei db:setup synchronisiert
  ├─ adapters/          Adapter-Interface, Runner, Cache, Demo-/Status-Adapter, JSON-LD-Parser
  └─ net/safe-fetch.ts  SSRF-geschützter HTTP-Abruf (nur für freigegebene Adapter)
```

`src/domain` ist frei von I/O und vollständig unit-getestet. UI, API und Skripte verwenden ausschließlich diese
Funktionen – es gibt keine zweite Rechenlogik im Frontend.

## Fachmodell

| Begriff | Datei | Inhalt |
| --- | --- | --- |
| `DemandLine` | domain/material/types.ts | Bedarfsposition: Werkstoff, Zustand, Form, Abmessungen (mm), Menge + Einheit (m / Stk / kg / Stange), Einzellänge, Toleranz, Verfahren, Zeugnis, „Länge zwingend?“, Erkennungsstatus, Originaltext |
| Werkstoffkatalog | domain/material/catalog.ts | 18 Werkstoffe mit Aliasen (z. B. GG25 = EN-GJL-250 = 0.6025), Dichte inkl. Quelle/Annahme, Nicht-Austauschbarkeiten (16MnCr5 ≠ 16MnCrS5), Kandidatenregeln (42CrMoV4 → Vorschlag 42CrMo4+QT, nie automatisch) |
| Parser | domain/material/parse.ts | Freitext → DemandLine, Mehrsprachige Formbegriffe (DE/CZ/SK/PL), Unsicherheiten als Issues; unbekannte Werkstoffe werden nicht geraten |
| Geometrie | domain/material/geometry.ts | Querschnitt (Rund, Vierkant, Flach, Sechskant, Rohr, Platte), kg/m = A[mm²] × ρ[kg/dm³] / 1000 |
| `Offer` | domain/offer/types.ts | Angebot je Position und Händler: angebotene Spezifikation, Preis + Einheit + Steuerbasis + Währung, Abnahmeform (Zuschnitt/Stange/Stück), Zuschnittkosten, Mindestmenge, Bestand, Link + Linkqualität, Quelle, Zeitstempel |
| `SupplierQuote` | domain/offer/types.ts | Händlerebene: Frachtgruppen (Status bestätigt/geschätzt/Szenario/unbekannt, Betrag, Quelle, Tarifdatum), Verpackung, Zuschläge, Mindestbestellwert, Lieferung an Lieferort |

Alle Beträge sind `Decimal` (decimal.js, 40 Stellen); Speicherung als Dezimal-String. Rundung erst bei der Anzeige.

## Berechnungskette

1. **Matching** (`domain/matching/match.ts`): Angebot ↔ Bedarf → `EXACT`, `POSSIBLE` (Merkmal unbestätigt, z. B. Zustand),
   `MISMATCH` (falscher Werkstoff/Maß – z. B. 16MnCrS5 für 16MnCr5) oder `UNKNOWN`. Nur `EXACT` geht in gesicherte Summen.
2. **Preisnormalisierung** (`pricing/position.ts`): €/m, €/cm (×100), €/kg, €/100 kg, €/t, €/Stk. Brutto → netto nur mit
   USt-Satz; Fremdwährung nur mit Kurs, Datum und Quelle – sonst „nicht vergleichbar“.
3. **Mengenermittlung**: Zuschnitt (Länge × Stückzahl, Schnittverlust), ganze Stangen (Aufrunden auf Stangenlänge,
   Rest wird ausgewiesen), Mindestmengen, Abrechnungsgewicht des Händlers vor theoretischem Gewicht.
4. **Händlersumme** (`pricing/supplier.ts`): Materialsumme + Zuschnitt + Fracht (je Frachtgruppe genau einmal) +
   Verpackung + Zuschläge + Mindermengenzuschlag. Status `COMPLETE` nur wenn alles bekannt; sonst `PARTIAL`/`INCOMPLETE` –
   angezeigt als „≥ Teilsumme“ bzw. „nicht vollständig“. Szenario-Fracht wird nie als Händlerpreis dargestellt.
5. **Optimierer** (`optimizer/optimize.ts`): Jede Position genau einem Händler, max. 3 Händler. Bis 8 Positionen × 8 Händler
   exakte Enumeration mit Pruning (untere Schranke), darüber gekennzeichnete Heuristik („keine Optimalitätsgarantie“).
   Zwei Läufe: `CONFIRMED` (nur exakt passend, Menge bestätigt, alle Kosten bekannt, Lieferung bestätigt) und `SCENARIO`
   (mit Lücken, nur zur Orientierung, Lücken werden benannt). Ersparnis ggü. EHG nur, wenn beide Pläne lückenlos sind.

## Lieferradar

- `domain/geo.ts`: Haversine-Entfernung (Luftlinie), Kurs/Himmelsrichtung, Koordinaten-Parser (Text, `geo:`, Google-Maps-
  `@lat,lon`, OpenStreetMap `#map=` / `mlat`), Radarmaßstab (Ringe 50–2000 km, Wurzel-Skalierung).
- `domain/delivery-options.ts`: je Händler **Lieferung** (= bestätigter Gesamtpreis inkl. Fracht, nur bei bestätigter
  Lieferung an den Lieferort) und **Abholung** (= Material + Verpackung + Zuschläge + Mindermengenzuschlag, ohne Fracht,
  nur bei `pickup = CONFIRMED`). Unvollständiges wird nur als Untergrenze „≥“ gezeigt.
- Standorte: Lieferort in `Delivery.location` (Anfrage bzw. Einstellungen; PLZ-/Länderwechsel verwirft ihn);
  Händler: Registry (`Supplier.sites` = recherchierte Standorte mit Quelle, Radar nimmt den nächstgelegenen; `Supplier.location` nur für fiktive Demo-Standorte) + Tabelle `supplier_locations` (vom Nutzer, hat
  Vorrang, wird von der Registry-Synchronisierung nicht überschrieben). API: `PUT/DELETE /api/suppliers/[id]/location`.
- UI: `components/radar/radar-view.tsx` (SVG, tastaturbedienbar, Abtastanimation nur ohne „reduzierte Bewegung“),
  `location-dialog.tsx` (Browser-Standort über `Permissions-Policy: geolocation=(self)`).

## Browser-Version (statisch, `MP_STATIC=1`)

- `next.config.ts` setzt bei `MP_STATIC=1`: `output: "export"`, `pageExtensions: ["static.tsx"]` (damit entfallen
  `route.ts` und `proxy.ts`), `basePath` aus `MP_BASE_PATH` und `trailingSlash`. Dazu kommen Turbopack-Aliase:
  `@/server/db/client` → `src/static/db-client.ts` (sql.js), `@/server/net/safe-fetch` → Stub ohne Netzabruf,
  `@/server/server-guard` → leer.
- `src/static/static-runtime.tsx` lädt SQLite-WASM und die gespeicherte Datenbank aus IndexedDB. Es führt dieselbe
  Migration und Registry-Synchronisierung aus, legt beim ersten Start die Demo-Vergleiche an (`server/seed.ts`) und
  installiert `api-router.ts`: `fetch("/api/…")` wird an **dieselben Route-Handler** geleitet. Validierung, Preislogik
  und Demo-Suchlauf sind damit identisch. Nach schreibenden Aufrufen wird die Datenbank nach IndexedDB gesichert.
- Seiten: `*.static.tsx` rendern dieselben Komponenten wie die Server-Seiten (`components/pages/*`). `/vergleiche/[id]`
  wird zu `/vergleiche/ansicht?id=` (`components/paths.ts → compareHref`), Bild- und Iconpfade laufen über `asset()`.
- CSP als Meta-Tag (`'wasm-unsafe-eval'` nur für SQLite-WASM). Tests: `tests/e2e-static`.

## Betrieb

- `src/proxy.ts`: optionaler Basic-Auth-Schutz (`APP_PASSWORD`), ausgenommen `/api/health`.
- Kostenlos: GitHub Pages (`.github/workflows/pages.yml`, bei jedem Push auf main → Branch `gh-pages`), Cloudflare
  Pages/Netlify (Browser-Version) oder Codespaces (`.devcontainer/`, volle Version). Siehe `docs/KOSTENLOS_BETREIBEN.md`.
- `Dockerfile` (zweistufig, `npm ci --ignore-scripts`, da better-sqlite3 vorkompilierte Treiber mitbringt),
  `render.yaml` als Hoster-Vorlage. Die Datenbank wird beim ersten Zugriff angelegt und migriert.

## Adapter und Recherche

```ts
interface SupplierAdapter {
  supplierId: string; domain: string;
  search(lines, delivery, signal): Promise<AdapterResult>;   // Status: OK, PARTIAL, NO_MATCH, LOGIN_REQUIRED,
}                                                            // BLOCKED, TIMEOUT, ERROR, NOT_APPROVED, NOT_INTEGRATED …
```

- **Runner** (`adapters/runner.ts`): max. 3 parallel, max. 1 je Domain, Timeout je Adapter, Wiederholung nur bei
  transienten Fehlern mit Backoff, Abbruch durch Nutzer (AbortSignal), TTL-Cache unter Beibehaltung des ursprünglichen
  `fetchedAt` (Altersanzeige „veraltet“).
- **Streaming**: `POST /api/requests/[id]/runs` liefert NDJSON (`start`, je Händler `result`, `done`); die UI zeigt den
  Fortschritt je Händler und kann abbrechen.
- **Freigabe**: `APPROVED_SOURCES` in `adapters/registry.ts` ist **leer**. Ohne Eintrag und ohne
  `RESEARCH_FETCH_ENABLED=true` wird kein externer Abruf ausgeführt; Händler erhalten den Status „nicht freigegeben“ bzw.
  „nicht integriert“. Login-, CAPTCHA- oder Bot-Schutz wird nicht umgangen (Status `LOGIN_REQUIRED`/`BLOCKED`).
- **safeFetch**: nur `https`, Host-Allowlist je Adapter, keine IP-Literale, keine Zugangsdaten in URLs, nur Port 443,
  DNS-Lookup mit Prüfung auf private/reservierte Adressen beim Verbindungsaufbau (gegen DNS-Rebinding),
  Weiterleitungen manuell (max. 3, jede erneut geprüft), Größen- und Zeitlimit. JSON-LD-Parser für `Product`/`Offer`.
- **Produktlink prüfen** (`/api/verify-product`): liest JSON-LD-Produktdaten über `safeFetch` – nur bei aktivem Recherchemodus
  und freigegebenem Händler; im MVP daher deaktiviert (Antwort „keine dokumentierte Nutzungsfreigabe“).

## Sicherheit

- CSP (`default-src 'self'`, keine externen Skripte), `X-Frame-Options: DENY`, `Referrer-Policy`, `Permissions-Policy`
  in `next.config.ts`.
- Externe Links nur `https` ohne Zugangsdaten, `target="_blank" rel="noopener noreferrer"` (`domain/links.ts`).
- Uploads (CSV, Foto/PDF-Vorschau) bleiben im Browser, max. 10 MB, Typprüfung; keine Speicherung von Dateien.
- Zod-Validierung aller API-Eingaben, In-Memory-Rate-Limit, Bestätigungs-Header für „Alle Daten löschen“.
- Keine Zugangsdaten in Repository, `.env` oder Datenbank.

## Datenbank

Tabellen: `schema_meta`, `suppliers`, `supplier_locations`, `requests` (Positionen als JSON), `manual_offers`, `supplier_quotes`,
`search_runs`, `price_observations` (append-only, Trigger gegen UPDATE), `settings`. Das Schema ist handgeschrieben
(`schema-sql.ts`), weil `drizzle-kit` zum Zeitpunkt der Umsetzung verwundbare Abhängigkeiten (esbuild) mitbrachte;
Drizzle-Tabellendefinitionen in `tables.ts` werden für typsichere Abfragen genutzt.

## Pro-Version (vorbereitet)

`domain/pro.ts` definiert Pläne (Free/Pro, 59 €/Monat netto als Planwert), Rollen und Feature-Schalter (`canUse`).
Im MVP ist alles frei nutzbar; `FEATURE_PRO=false`. Es gibt keine Zahlungsabwicklung.
