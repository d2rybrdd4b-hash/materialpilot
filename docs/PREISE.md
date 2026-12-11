# Shop-Preise: automatisch gelesen, nur wo erlaubt

**Stand der Prüfung: 11.12.2026.** Vorgabe des Betreibers: *„Nur wo erlaubt“*. Preise werden nur dort automatisch gelesen,
wo die robots.txt es zulässt und die AGB nichts dagegen sagen. Alle anderen Händler bekommen einen Direktlink und manuelle
Preise.

## So funktioniert es

| Schritt | Wo | Was |
| --- | --- | --- |
| 1. Prüfung je Shop (einmalig, wiederholbar) | `.github/workflows/shop-probe.yml` → `scripts/prices/probe.mjs` + `analyze.mjs` | Liest robots.txt, Startseite, AGB- und Impressumseite sowie Beispielseiten. Der Bericht steht im Log. |
| 2. Entscheidung | `scripts/prices/shops.mjs` | `auto: true/false` je Shop, mit Begründung (`reason`). |
| 3. Sammeln, 2× täglich (04:17 und 13:17 UTC) und manuell | `.github/workflows/prices.yml` → `scripts/prices/collect.mjs` | Siehe Regeln unten. |
| 4. Speichern | `public/prices/latest.json` (Commit durch den Bot) | Danach wird die Website neu gebaut (`pages.yml`). |
| 5. Anzeigen | Seite **Shop-Preise** (`/preise`), Startseite und Vergleich (Knopf „Shop-Preise“ je Position) | Suche, Werkstoff, Form, Einheit, Karte und „Bestellen“-Link zum Shop. |

## Regeln des Sammlers (in `collect.mjs` erzwungen)

- **robots.txt wird bei jedem Lauf neu geladen.** Gelesen wird nur, was für `MaterialPilotBot` erlaubt ist.
  - Wenn die robots.txt nicht abrufbar ist (5xx oder Netzfehler), gilt der Shop als vollständig gesperrt.
  - Bei 4xx gilt „keine Einschränkung“ (nach RFC 9309).
- **Tempo:** höchstens 1 Abruf je 2 s pro Shop. Gibt der Shop einen größeren Crawl-delay an, gilt dieser. Pro Lauf und Shop
  werden höchstens 30 Produktseiten gelesen.
- **Stopp:** Bei 401, 403, 429 oder 5xx endet der Abruf dieses Shops für den laufenden Lauf.
- **Was nicht getan wird:**
  - kein Login, keine Formulare, keine Suchanfragen mit Parametern
  - kein Umgehen von Sperren oder CAPTCHAs
  - keine Bilder und keine Downloads
- **Nur strukturierte Preise:** JSON-LD (`schema.org/Offer`), Microdata `itemprop="price"` oder Meta `product:price:amount`.
  - **0,00 €** oder ein fehlender Preis ergeben **kein** Angebot, also nie einen Nullpreis.
- **MwSt.:** aus `valueAddedTaxIncluded`. Sonst nur, wenn die Seite eindeutig *nur* netto- *oder* *nur* brutto-Formulierungen
  enthält. Andernfalls zeigt die App **„MwSt. ?“**.
- **Einheit:** aus `unitCode` oder direkt hinter dem Preis (z. B. „/ kg“, „pro Meter“). Andernfalls zeigt die App
  **„Einheit ?“**.
- **Keine Bestände, keine Lieferzeiten.** Auch wenn ein Shop „auf Lager“ angibt, wird das nicht übernommen.
- **Zeitstempel je Preis** (`fetchedAt`). Einträge, die 21 Tage lang nicht bestätigt wurden, fallen heraus.
- **Händler-Standort für die Karte:**
  - Die Anschrift kommt aus dem JSON-LD (`PostalAddress`) oder aus dem Impressum.
  - Die Koordinate liefert OpenStreetMap Nominatim: höchstens 1 Anfrage/s, je Shop höchstens alle 30 Tage, mit Quelle.
  - Ohne Treffer wird kein Standort angezeigt.

## Entscheidung je Shop

Die Prüfung erfolgte am 11.12.2026 über den Workflow `shop-probe.yml`. Der Bericht steht im Log des Laufs.

### Automatisch (`auto: true`)

| Shop | Begründung |
| --- | --- |
| Jabimetal | robots.txt erlaubt `/eshop/art` und `/eshop/kat`. Keine AGB-Seite gefunden, also kein Verbot bekannt. Preise als JSON-LD. |
| Dobrosteel | robots.txt sperrt nur Suche, Warenkorb und Login. Keine AGB gefunden. Preise als JSON-LD. |
| Stauber Stahl | robots.txt sperrt nur Parameter-URLs und Systempfade. In den AGB nichts zu automatisiertem Zugriff. |
| Metallstore | robots.txt sperrt Warenkorb, Konto und Listing. AGB ohne einschlägige Passage. Preise als Microdata. |
| Metall-Express | Produktseiten erlaubt, AGB ohne einschlägige Passage. |
| Nagler (normalien.de) | Produktseiten erlaubt, AGB ohne einschlägige Passage. Zeigt 0,00 € (Preise vermutlich nach Login), dann wird nichts übernommen. |
| MARKS | Produktseiten erlaubt, AGB ohne einschlägige Passage. |
| IBL | Produktseiten erlaubt, AGB ohne einschlägige Passage. |
| Gemmel Metalle | Produktseiten erlaubt, AGB ohne einschlägige Passage. |
| FixMetall | Produktseiten erlaubt, AGB ohne einschlägige Passage. |
| Metall-Fachhandel | robots.txt sperrt nur `/wp-admin/`. AGB ohne einschlägige Passage. |
| ProKilo | `Allow: /` für alle. Die AGB-Seite wurde bei der Prüfung nicht eindeutig gefunden. |
| Stahl-Shop24 | `Allow: /` für alle. KI-Trainings-Crawler sind gesperrt, MaterialPilotBot liest dagegen nur Preise. AGB ohne einschlägige Passage. |
| Wilms Metall | robots.txt sperrt nur WordPress-Systempfade. AGB ohne einschlägige Passage. |
| Ferona | Produktseiten erlaubt. Preise in CZK, deshalb in der App als Fremdwährung markiert. |
| Kicherer | `Allow: /`, sperrt Parameter-URLs, Konto und Checkout. AGB ohne einschlägige Passage. |
| SRS | Keine robots.txt vorhanden (404, also keine Einschränkung). Keine AGB gefunden. |
| MK Strangguss | Keine Sperren, AGB ohne einschlägige Passage. |
| HAVO Strangguss | Seiten erlaubt, keine AGB gefunden. |

### Nicht automatisch (`auto: false`)

| Shop | Grund |
| --- | --- |
| EHG Stahlzentrum | Web-App ohne lesbare Preise im Seitenquelltext, Preise kundenspezifisch nach Login. Bleibt Referenz mit manuellen Preisen. |
| Kloeckner Metals | robots.txt nicht abrufbar, wird deshalb wie eine Sperre behandelt. |
| CB Ocel | Der Server antwortet mit 403. Das wird respektiert. |
| Günther + Schramm | Bei der Prüfung nicht erreichbar. |

Mit „AGB ohne einschlägige Passage“ ist gemeint:
- Die AGB wurden automatisch nach diesen Begriffen durchsucht: *automatisiert, Crawler, Robot, Spider, Scraping, Bot,
  Data-Mining, systematisches Auslesen, Datenbank, Preisvergleich, Screen*.
- Die Fundstellen betrafen nur den Bestellablauf, zum Beispiel „Bestellbestätigung … automatisiert per E-Mail“.

**Das ist keine Rechtsberatung.** Vor einem kommerziellen Einsatz sollten die AGB und die Rechte an den Datenbanken
(§§ 87a ff. UrhG) fachkundig geprüft werden. Am besten holt man je Händler eine kurze schriftliche Zustimmung ein.

## Einen Shop sperren oder freigeben

1. In `scripts/prices/shops.mjs` den Wert `auto` ändern und eine Begründung eintragen.
2. Committen. Beim nächsten Lauf werden die Preise des Shops entfernt.

Ein Händler kann den Bot auch selbst aussperren:

```
User-agent: MaterialPilotBot
Disallow: /
```

Das wird beim nächsten Lauf automatisch beachtet.

## Manuell starten

**GitHub → Actions → „Shop-Preise einsammeln“ → Run workflow.** Optional lassen sich Shop-IDs und die Seitenzahl je Shop
angeben.
