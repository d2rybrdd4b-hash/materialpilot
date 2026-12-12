# MaterialPilot als Lieferanten-Plattform

Stand: Dezember 2026. Läuft komplett im Browser (GitHub Pages, kostenlos). Es gibt keinen Server, kein Konto und keinen E-Mail-Versand durch MaterialPilot.

## Seiten

| Seite | Zweck |
|---|---|
| `/` Start | Suche, echte Kennzahlen (Lieferanten, Standorte, Shop-Preise), drei Wege zum Preis, Lieferanten in der Nähe |
| `/preise` Preisvergleich | Öffentliche Shop-Preise, Ihre Kundenpreise, Lieferanten mit „Preis auf Anfrage“, Button „Zur Anfrage“ |
| `/radar` Lieferanten-Radar | OpenStreetMap-Karte, Umkreis 25–400 km, Filter für Material, Typ und Shop-Preise, Kontakt-Buttons |
| `/lieferant?id=…` Profil | Standorte mit Quelle, Firmen-Kontakte, Kundenkonto-Link, eigene Preise, Kundennummer |
| `/anfragen` Anfragen & Bestellen | Assistent: Positionen → Lieferanten → Vorlage → Senden. Ausgang mit Status, Angebote eintragen, Vergleich, Bestellung |
| `/projekt` Projekt-Rechner | Bisherige Stücklisten- und Demo-Vergleichsfunktion |

## Drei Wege zum Preis

1. **Öffentliche Preise**: werden vom Preis-Sammler 2× täglich gelesen, nur wo robots.txt und AGB es erlauben (siehe `PREISE.md`).
2. **Kundenpreise**: der Kundenkonto-Link führt zur Registrierung oder zum Login beim Lieferanten. Preise aus dem Portal oder aus Angeboten tragen Sie selbst ein. Sie bleiben nur in Ihrem Browser.
3. **Anfrage**: Vorlagen für Preisanfrage, Eilanfrage, Jahresbedarf/Rahmenvertrag, Bestellung und Kundenkonto. Jeder Lieferant bekommt eine eigene E-Mail, verschickt über Ihr E-Mail-Programm (`mailto:`, Kopieren oder `.eml`-Entwurf).

Fehlende Preise, Fracht oder Lieferzeit bleiben „unbekannt“ und werden nie als 0 gerechnet. Als „günstigster“ wird ein Preis nur markiert, wenn die Einheiten gleich sind.

## Lieferantenverzeichnis

- Kandidaten: `scripts/suppliers/candidates.mjs` (Süddeutschland, Österreich, Schweiz und überregionale Händler).
- Prüfung: `scripts/suppliers/verify.mjs` läuft wöchentlich per GitHub Action (`suppliers.yml`, montags) oder per Hand. Ablauf: robots.txt prüfen, dann Startseite, Impressum, Kontakt- und Standortseiten lesen, Anschriften verorten (Nominatim) und Portal- und Shop-Links erkennen.
- Bereinigung: `scripts/suppliers/clean.mjs`.
  - Nur E-Mails mit der Domain des Lieferanten. Fremde Adressen, zum Beispiel von Partnern oder Kunden auf Referenzseiten, werden verworfen.
  - Keine Postfächer und keine Textreste.
  - Doppelte Anschriften werden zusammengeführt.
- Ergebnis: `public/suppliers/directory.json`, jede Angabe mit `sourceUrl`.

Stand der ersten Prüfung:

| Ergebnis | Anzahl |
|---|---|
| Kandidaten | 39 |
| erreichbar | 33 |
| nicht erreichbar | 6 (blockiert, Netzfehler oder 503) |
| Teilweise ohne Standort oder E-Mail | einige; sie erscheinen trotzdem mit Website |

Hinzufügen eines Lieferanten: einen Eintrag in `candidates.mjs` anlegen, dann die Action „Lieferantenverzeichnis prüfen“ starten (Eingabe `ids`).

## Nächste Ausbaustufe (mit Server, nach Freigabe)

- Lieferanten-Konten: Lieferanten pflegen Preise, Standorte und Lieferzonen selbst.
- Anfragen über die Plattform mit Rückkanal, sodass Angebote automatisch im Vergleich landen.
- Nutzerkonten mit geräteübergreifender Synchronisierung.
- Kundenportal-Anbindungen (OCI/IDS), nur mit Zustimmung des Lieferanten.
