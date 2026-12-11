# Validierung

Stand **11.12.2026**, Node 22.23.5, Linux (Cloud-Entwicklungsumgebung), Chromium über Playwright 1.63.

## Tatsächlich ausgeführte Prüfungen

| Prüfung | Befehl | Ergebnis |
| --- | --- | --- |
| Lint | `npm run lint` | ohne Fehler/Warnungen |
| Typen | `npm run typecheck` | ohne Fehler (TS strict, `noUncheckedIndexedAccess`) |
| Unit-Tests | `npm test` | **89 / 89 bestanden** (6 Dateien) |
| Produktions-Build | `npm run build` | erfolgreich, keine Warnungen |
| E2E | `npm run test:e2e` | **23 / 23 bestanden** (10 Szenarien Desktop 1440 px, 10 Mobile 375 px, 3 Tablet 768 px) |
| Docker-Image | `docker build` + `docker run` | gebaut und gestartet: alle Seiten 200, DB automatisch angelegt, Daten nach Neustart erhalten (Build-Test mit Proxy-Einstellungen dieser Umgebung) |
| Zugangsschutz | `APP_PASSWORD` gesetzt | ohne/mit falschem Login 401, mit richtigem 200, `/api/health` ohne Login 200 |
| Browser-Version | `MP_BASE_PATH=/materialpilot npm run build:static` + `npm run test:e2e:static` | Build erfolgreich (`out/`, 2,9 MB); **2 / 2 bestanden** (Desktop, Mobile): Demo-Vergleiche beim ersten Start, Suchlauf, Radar, Daten nach Neuladen erhalten, recherchierte Standorte, JSON-Export, keine Konsolen-/CSP-Fehler, alle Bilder geladen |
| Abhängigkeiten | `npm audit` | 0 Schwachstellen |
| GitHub Actions | `ci.yml`, `pages.yml` | **nicht ausgeführt** (kein Remote vorhanden); Schritte lokal einzeln ausgeführt |
| Codespaces | `.devcontainer/devcontainer.json` | **nicht ausgeführt** (kein Repository); die Befehle (`npm ci`, `db:setup`, `seed:demo`, `dev`) lokal geprüft |

### Unit-Tests je Bereich

| Datei | Tests | Inhalt |
| --- | --- | --- |
| material.test.ts | 21 | Gewichte Pilotbedarf, Querschnitte aller Formen, Parser (Dezimalkomma, Aliase, GG25 ≠ 1.4425, 16MnCrS5 ≠ 16MnCr5, 42CrMoV4 nur Kandidat, Fremdsprachen, „6 m ≠ 6-m-Stange“, unbekannte Werkstoffe), Matching (Zustand, Toleranz, Zeugnis 3.1/3.2) |
| pricing.test.ts | 18 | €/cm, €/100 kg, €/t, €/kg↔€/m, Brutto/Netto nur mit USt, Fremdwährung nur mit Kurs, fehlender Preis ≠ 0, Staffeln nur mit Quelle, Abrechnungsgewicht, ganze Stangen + Übermenge, Schnittbreite, Zuschnittkosten, Mindestmenge, Teillager, Linkprüfung |
| optimizer.test.ts | 11 | Fracht einmal je Gruppe, unbekannte Fracht → kein Gesamtpreis, Szenario-Fracht nie als Preis, Mindestbestellwert, EHG ohne Preis, Einsparung nur bei gleicher Basis, Split nur wenn günstiger trotz doppelter Fracht, Ausschluss unbestätigter Merkmale, Heuristik-Kennzeichnung, Optimum 6 × 6 gegen Brute Force |
| adapters.test.ts | 14 | Timeout, Login-Status, Retry nur transient, Abbruch, 1 Anfrage je Domain, Cache-Alter, TTL, Demo nur synthetisch, reale Händler ohne simulierten Abruf, SSRF (private IPs, Allowlist, DNS-Rebinding), JSON-LD |
| radar.test.ts | 16 | Luftlinie (Referenzstrecke), Himmelsrichtung, Koordinaten aus Text/Google-/OSM-Links, ungültige Eingaben, Radarmaßstab, recherchierte Standorte nur mit Quelle + Datum, nächstgelegener Standort/eigener Standort hat Vorrang, Hersteller als solche gekennzeichnet, Demo-Standorte fiktiv, Lieferung vs. Abholung (bestätigt/unbestätigt/Szenario-Fracht/liefert nicht/Teilabdeckung) |
| csv.test.ts | 9 | CSV-Parser (Semikolon/Komma, Quotes, BOM, CRLF), Bedarfs-CSV mit/ohne Kopfzeile, Angebots-CSV mit Einzelfehlern, leerer Preis bleibt `null`, http-Links verworfen, Vorlage importierbar |

### E2E-Szenarien

1. Einzelsuche im Demo-Modus: Parser-Vorschau, Bestätigung, Fortschritt je Händler, Status „Login erforderlich“ und
   „Zeitüberschreitung“, Demo-Kennzeichnung, EHG-Karte, aufklappbarer Rechenweg, kein Bestpreis ohne gesicherte Daten, Ansichten.
2. Sammelbestellung: Textimport mit Unsicherheiten, fehlerhafte Zeile blockiert Vergleich, Löschen/Duplizieren/Korrigieren,
   Bestätigung wird nach Änderung zurückgesetzt, Start im Modus „Eigene Angebote“.
3. EHG manuell + selbst angelegter Händler mit Fracht: Gesamtpreise 290 € / 236 €, Fracht einmal, Ersparnis 54 € (18,6 %),
   Links mit `target="_blank"` und `rel="noopener noreferrer"`.
4. Unbekannte Fracht: Materialsumme sichtbar, Gesamtpreis „nicht vollständig“.
5. Recherche-Modus: keine Preise, Status „Adapter nicht freigegeben“ / „nicht integriert“.
6. Foto-Import: Hinweis „keine automatische Texterkennung“, Typprüfung, manuelles Abtippen.
7. Lieferantenliste: Suche und Statusanzeige.
8. Keine horizontale Scrollpflicht auf 5 Seiten (Mobile/Tablet/Desktop).
9. Lieferradar im Vergleich: günstigste Lieferung vs. bestätigte Abholung, Umkreisfilter, Händlerstandort per OpenStreetMap-Link.
10. Lieferantenseite: Radar ohne Preise, recherchierte Standorte mit Adresse und Quelle, Hersteller gekennzeichnet.
11. Browser-Version (`tests/e2e-static`): siehe Tabelle oben.

## Während der Validierung gefundene und behobene Fehler

- CSV-Kopfzeilen mit Umlauten („Einzellänge mm“) wurden nicht erkannt → Umlaute werden vor der Normalisierung ersetzt.
- Szenario-Sektion wiederholte identisch die gesicherte Rangfolge, wenn alle Daten vollständig waren → ausgeblendet mit Hinweis.
- Kartenfuß auf Mobile: Schaltflächen brachen mitten im Text um → kein Umbruch innerhalb der Schaltflächen.
- `db:setup`/`seed:demo` lasen `.env.local` nicht (andere DB als die App möglich) → Skripte laden `.env.local`/`.env`.
- Kartenhinweis „Bekannte Kosten: 0,00 €“ und vage „Preis unvollständig“ → konkreter Grund je Position (z. B. Schnittanzahl unbekannt), kein 0-€-Betrag.
- Szenario-Hinweise zeigten interne Händler-IDs statt Namen; „exakt berechnet · 0 Kombinationen“ bei leerer Rangfolge → behoben.
- User-Agent behauptete eine robots.txt-Beachtung, die nicht implementiert ist → Text neutralisiert.
- Frühere Etappen: Demo-Händler „langsam“ antwortete bei Tempo 0 sofort; React-Purity-Fehler (`Date.now()` im Render);
  unbekannte Werkstoffe wurden teilweise als bekannte gelesen; „Stk × Länge“ setzte „Länge zwingend“ nicht.

- Docker: `better-sqlite3` wurde im Image unnötig kompiliert (fehlendes Python) → `npm ci --ignore-scripts`, vorkompilierte Treiber.
- Browser-Version: Ein Neuladen direkt nach dem Suchlauf konnte das Sichern verpassen, der Lauf erschien dann als
  „abgebrochen“ → Sichern sofort am Stream-Ende sowie bei `visibilitychange`/`pagehide`. Der Export-Link auf
  `/api/data` funktionierte ohne Server nicht → Download per `fetch` + Blob (beide Versionen).
- `server-only` in gemeinsam genutzten Modulen blockierte den Browser-Build → `@/server/server-guard`, das nur die
  Browser-Version durch eine leere Datei ersetzt. Die Server-Version bleibt geschützt.

## Gewichts-Referenzwerte (Pilotbedarf)

Formel: kg/m = A[mm²] × ρ[kg/dm³] / 1000.

| Position | ρ | kg/m | Quelle Dichte |
| --- | --- | --- | --- |
| 16MnCr5 Ø80 | 7,85 | 39,46 | Rechenwert Stahl (übliche Handelsbasis) |
| 16MnCr5 Ø120 | 7,85 | 88,78 | dto. |
| 42CrMo4+QT Ø30 | 7,85 | 5,55 | dto. |
| EN-GJL-250 Ø160 | 7,2 | 144,76 (2,4 m ≈ 347,44 kg) | **Annahme**, übliche Spanne 7,2–7,25 |
| 1.4301 / 1.4305 / 1.4404 | 7,9 / 7,9 / 8,0 | – | EN 10088-1 |
| EN AW-6082 / 7075 | 2,70 / 2,80 | – | Datenblattwerte (ca.) |
| GJS (GGG40/50) | 7,1 | – | **Annahme** |

Wo der Händler ein Abrechnungsgewicht angibt, hat es Vorrang (sichtbar im Rechenweg).

## Offene Validierungen

- Dichten für Guss mit Normblatt/Händlerdaten bestätigen; Strangguss-Bearbeitungszugaben je Händler.
- Alias-Tabelle (alte Bezeichnungen, Werkstoffnummern) fachlich gegenprüfen lassen.
- Preiseinheiten realer Händler (z. B. €/cm bei Guss) an echten Angeboten verifizieren – live nicht möglich (siehe SUPPLIERS.md).
- Manuelle Sichtprüfung mit Safari/Firefox und echten Mobilgeräten; Screenreader-Test.
- CI-Lauf auf GitHub Actions nach Einrichtung eines Remotes.

## Screenshots

`docs/screenshots/` (aufgenommen mit Produktions-Build, deviceScaleFactor 2, ohne Konsolenfehler):
Start, Demo-Vergleich, Vergleich mit eigenen Angeboten, Sammelbestellung, Lieferanten (Desktop); Vergleich (Tablet);
Start, Sammelbestellung, Vergleich, Radar (Mobile); Radar „Beispiel mit Einzellängen (Demo)“ (Desktop, oberer Ausschnitt). Werte im Beispiel „eigene Angebote“ sind fiktive Testwerte.
