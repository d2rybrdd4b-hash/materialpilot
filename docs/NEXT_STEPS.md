# Offene Punkte und nächste Schritte

Ehrliche Liste, priorisiert. „Blocker“ = ohne Klärung nicht sinnvoll umsetzbar.

## Blocker (rechtlich/organisatorisch)

1. **Händlerfreigaben:** Shop-Preise werden für Shops gelesen, bei denen robots.txt und AGB nichts dagegen sagen
   (docs/PREISE.md). Für kommerziellen Betrieb je Händler eine kurze schriftliche Zustimmung einholen und die
   Datenbankrechte (§§ 87a ff. UrhG) prüfen lassen.
2. **EHG-Referenzpreise** sind kundenspezifisch (Login/OCI). Klären, ob EHG eine Preisliste/Schnittstelle bereitstellt;
   sonst bleibt die Referenz manuell.
3. **Impressum, Datenschutzerklärung, Nutzungsbedingungen** (aktuell Platzhalter) vor jedem öffentlichen Betrieb.
4. **Markenrecht/Namensnennung** der Händler juristisch prüfen lassen (aktuell nur Name + Link, keine Logos).
5. **Dichtewerte Guss** (GG/GGG 7,1–7,2 kg/dm³) sind Annahmen – mit Händler-/Normdaten validieren (docs/VALIDATION.md).

## Funktional offen (MVP-Lücken)

| Thema | Stand | Nächster Schritt |
| --- | --- | --- |
| Foto/PDF-Import | Vorschau im Browser, Positionen werden abgetippt; **keine OCR** | OCR (z. B. Tesseract lokal oder Dienst mit AVV), Ergebnis immer bestätigungspflichtig |
| Staffelpreise | Fachlogik + Datenmodell vorhanden (`tiers`, nur mit `tierSource` angewendet, getestet); **keine Eingabemaske** im Angebotsdialog/CSV | Staffel-Editor im Dialog und CSV-Spalten |
| Schnittoptimierung | Ganze Stangen werden je Position aufgerundet; keine positionsübergreifende Verschnittoptimierung | 1D-Cutting-Stock über Positionen gleicher Spezifikation |
| Shop-Preise | Sammler (GitHub Actions, 2× täglich) für 19 Shops, robots.txt je Lauf, nur strukturierte Preise; Seite `/preise` mit Karte | Einheit (€/kg, €/m, €/Stk) bei vielen Shops nicht strukturiert angegeben → „Einheit ?“; je Shop gezielte Auswertung der sichtbaren Preisangabe ergänzen. Shops ohne Treffer (z. B. Preise erst nach Login oder per JavaScript) bleiben bei Direktlink |
| Shop-Preise im Vergleich | Knopf „Shop-Preise“ je Position führt zur passenden Suche; Übernahme als Angebot in den Vergleich fehlt | „Als Angebot übernehmen“ mit Pflichtprüfung von Einheit/MwSt./Länge |
| Preisalarm | nicht vorhanden | Verlauf aus der Git-Historie von `public/prices/latest.json` auswerten |
| Lieferradar: PLZ → Koordinaten | Standort per Browser, Koordinaten oder Kartenlink; **keine PLZ-Suche** (kein frei lizenzierter Datensatz in der Entwicklungsumgebung erreichbar) | Offline-PLZ-Datensatz mit geklärter Lizenz (z. B. GeoNames, CC BY 4.0) einbinden |
| Lieferradar: Entfernung | Luftlinie; Fracht nach Entfernung wird **nicht** geschätzt | Straßenentfernung (z. B. eigener OSRM-Server) und Frachttarife je Händler/Zone – nur mit Quelle |
| Hosting | Live auf GitHub Pages (https://d2rybrdd4b-hash.github.io/materialpilot/), automatisch bei jedem Push und nach jedem Preis-Lauf | siehe `docs/KOSTENLOS_BETREIBEN.md` |
| Browser-Version | Daten nur im jeweiligen Browser, kein Abgleich zwischen Geräten; keine Händlerabfragen | Import der JSON-Exportdatei (bisher nur Export); optional Abgleich über eine Datei |
| Recherchierte Händler | 11 Firmen mit Quellen; Adressen aus Suchergebnissen, Händlerseiten nicht direkt abrufbar; thyssenkrupp-Schulte-Niederlassungen nur als Orte | Standortlisten der Händler direkt prüfen, Koordinaten genau eintragen, weitere regionale Händler (Allgäu/Schwaben) ergänzen |
| Lieferzeiten/Bestand | nur aus eigenen Angaben, nie erfunden | bei Adaptern nur übernehmen, wenn die Quelle sie liefert |
| Fremdwährung | nur mit manuell eingegebenem Kurs + Quelle | optional EZB-Referenzkurse mit Datum (amtliche Quelle) |
| Anfrage-E-Mail an Händler | nicht vorhanden | Export „Anfrage als Text/PDF“ je Händler, Versand durch Nutzer |
| Mehrbenutzer/Login | nicht vorhanden (lokale Einzelplatz-App) | Auth (z. B. Auth.js), Mandanten, Rollen aus `domain/pro.ts` |
| Pro-Version | Pläne/Feature-Schalter vorbereitet, ohne Funktion und ohne Zahlung | Abrechnung (Stripe o. ä.), Preisalarme, Team-Freigaben |
| Preisverlauf | `price_observations` wird geschrieben, keine Auswertung in der UI | Verlaufsdiagramm je Spezifikation/Händler |
| Rate-Limit | In-Memory (je Prozess) | bei Mehrinstanzbetrieb Redis o. ä. |
| Datenbank | SQLite lokal | PostgreSQL via `drizzle-orm/pg-core`; JSON-Spalten → `jsonb`, Trigger nach PL/pgSQL |

## Qualität

- E2E-Tests laufen gegen den Produktions-Build, lokal und in GitHub Actions (CI).
- Barrierefreiheit: semantische Labels und Tastaturbedienung vorhanden, aber kein Audit mit Screenreader/axe.
- Lasttests und Tests mit sehr großen Sammelbestellungen (> 50 Positionen) fehlen; der Optimierer wechselt ab
  8 Positionen × 8 Händlern auf die gekennzeichnete Heuristik.
- Browser: getestet mit Chromium (Playwright); Firefox/Safari nicht geprüft.
