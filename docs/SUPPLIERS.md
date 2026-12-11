# Lieferanten und Datenquellen

**Prüfdatum: 11.12.2026.** Stammdaten in `src/server/suppliers-registry.ts` (39 Einträge: 33 reale, 6 Demo).

## Zusammenfassung

| Kategorie | Anzahl | Bedeutung |
| --- | --- | --- |
| Shops mit automatisch gelesenen **Shop-Preisen** (öffentlich, robots.txt/AGB geprüft) | **19 freigegeben** | Sammler in GitHub Actions, Ergebnis auf der Seite „Shop-Preise“ – Details und Begründung je Shop: `docs/PREISE.md` |
| Echte Adapter im **Vergleich** (Suchlauf) | **0** | Im Vergleich weiterhin nur eigene Angebote; Shop-Preise sind separat sichtbar |
| Referenz (EHG) | 1 | Immer sichtbar, Preise **manuell** (eigene Angebote/CSV) |
| Adapter vorbereitet, nicht freigegeben | 3 | Jabimetal, Dobrosteel, Metallstore – Anbindung technisch skizziert, deaktiviert |
| Nicht integriert / nur manuell | 29 | Nur Stammdaten + Link; Preise ausschließlich manuell. Davon 11 per Websuche recherchiert (Standorte + Quellen, siehe unten), 4 davon Hersteller |
| Demo-Händler (fiktiv) | 6 | Synthetische Werte, eindeutig gekennzeichnet |

**Was tatsächlich funktioniert:** Demo-Adapter (synthetisch) und manuelle Angebote je Händler (Eingabe oder CSV) –
für alle realen Händler inklusive selbst angelegter.

## Warum keine echten Adapter im Vergleich

> **Nachtrag 11.12.2026:** Die Shops wurden inzwischen über GitHub Actions direkt geprüft (robots.txt, AGB,
> Seitenaufbau). Wo nichts dagegen spricht, werden öffentliche Preise automatisch gelesen und auf der Seite
> „Shop-Preise“ gezeigt – siehe `docs/PREISE.md`. Der folgende Abschnitt beschreibt den Stand davor und gilt weiter für
> den Suchlauf im Vergleich.

1. **Rechtlich:** Für keinen Händler liegt eine dokumentierte Erlaubnis zum automatisierten Abruf vor
   (AGB/Nutzungsbedingungen, robots.txt, ggf. Datenbankherstellerrecht §§ 87a ff. UrhG). Die Prüfung und ggf. eine
   schriftliche Freigabe des Händlers (oder eine offizielle Schnittstelle/Preisliste) sind Voraussetzung.
2. **Technisch (diese Umgebung):** Die Netzwerkrichtlinie der Entwicklungsumgebung lässt die Händlerdomains nicht zu.
   Am 11.12.2026 wurde je ein einzelner HEAD-Abruf der Startseiten von EHG, Jabimetal, Dobrosteel, Metallstore und
   Stauber versucht – alle vom Proxy abgewiesen („host not allowed“). Seitenstruktur, Preisbasis, Versandregeln und
   robots.txt konnten daher **nicht** live verifiziert werden. Angaben unten stammen aus dem Briefing (MASTER_PROMPT.md)
   und sind als **unverifiziert** zu betrachten.
3. **Grundsatz:** Kein Umgehen von Login, CAPTCHA, Rate-Limits oder Bot-Schutz; keine Händlerlogos.

## Referenz- und vorbereitete Händler

| Händler | Land | Quelle/Zugang (laut Briefing) | URL-Qualität | Preisbasis | Versand | Rechteprüfung | Status | Einschränkung |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| **EHG** | AT | Online-Shop, E-Procurement (OCI) – Preise i. d. R. kundenspezifisch nach Login | Shop-Startseite | unbekannt (kundenspezifisch) | unbekannt | nicht erfolgt | **Referenz – Preise manuell** | Kein automatischer Abruf; Login wird nicht genutzt. Referenzpreis aus eigenem Angebot eintragen |
| Jabimetal | AT | öffentlicher E-Shop mit Artikel- und Preislistenseiten | Produktseite (Beispiel Ø80) | vermutlich €/m oder €/kg – unverifiziert | Transportseite vorhanden – unverifiziert | nicht erfolgt | Adapter vorbereitet, nicht freigegeben | Netzwerk blockiert, keine Freigabe |
| Dobrosteel | SK | öffentliche Produktseiten (Beispiel 16MnCr5 Ø80) | Produktseite | unverifiziert, ggf. Fremdwährung/brutto | unverifiziert | nicht erfolgt | Adapter vorbereitet, nicht freigegeben | wie oben; Brutto/USt und Lieferung nach DE prüfen |
| Metallstore | DE | öffentliche Produktseiten Guss (Beispiel GG25 Ø160) | Produktseite | laut Briefing teils €/cm – sorgfältig prüfen | unverifiziert | nicht erfolgt | Adapter vorbereitet, nicht freigegeben | Guss: Bearbeitungszugabe/Abrechnungsgewicht beachten |
| Stauber Stahl | ungeprüft | Maßpreisliste je Werkstoff | Maßpreisliste | unverifiziert | unverifiziert | nicht erfolgt | nicht integriert | Land nicht verifiziert („ungeprüft“) |

## Nicht integrierte Händler (nur Stammdaten + Link)

Metall-Express (DE), Nagler/normalien.de (DE), MARKS (DE), IBL (DE), Gemmel Metalle (DE), FixMetall (Land ungeprüft),
Metall-Fachhandel (DE), ProKilo (DE), Stahl-Shop24 (DE), Wilms Metall (DE), Ferona (CZ), CB Ocel (CZ),
Günther + Schramm (DE), Kicherer (DE), SRS (DE), MK Strangguss (DE), HAVO Strangguss (DE).

Für alle gilt: Quelle/Zugang, Preisbasis, Versand und Rechte **nicht geprüft**; Prüfdatum 11.12.2026 (nur Aufnahme in
die Registry, kein Abruf). Länderangaben aus dem Briefing, wo unsicher als „Land ungeprüft“ markiert.

## Recherchierte Händler und Hersteller (Websuche 11.12.2026)

Methode: Websuche nach Firmen-, Standort- und Lieferangaben. Die Händlerseiten selbst ließen sich in der
Entwicklungsumgebung nicht abrufen, deshalb stammen die Angaben aus Suchergebnissen: Firmen-PDFs, Zertifikate,
Pressemitteilungen, Branchenverzeichnisse. Jede Adresse hat im Code eine Quelle (`sites[].sourceUrl`) und ein
Datum. **Keine Preise, Lieferzeiten oder Bestände.** Die Koordinaten sind die ungefähre **Ortsmitte**, nicht die
geokodierte Hausnummer.

**Händler oder Hersteller:** Stahlwerke (thyssenkrupp Steel, voestalpine, Salzgitter, Lech-Stahlwerke, GMH) verkaufen
in Werksmengen. Einzelstangen und Zuschnitte gibt es über den Lagerhandel, oft eine Konzerntochter. Die App führt
Werke deshalb als „Hersteller (Werk)“.

| Eintrag | Art | Standorte (Adresse laut Quelle) | Liefer-/Versandangabe | Quellen |
| --- | --- | --- | --- | --- |
| EHG Stahlzentrum (Referenz) | Lagerhändler | Dornbirn, Wallenmahd 54 · Baienfurt, Eisenbahnstraße 6 · Aichach, Joseph-von-Fraunhoferstraße 6 · Heubach, Benzstraße 13 · Bad Oeynhausen, Mindener Straße 14 | eigener Fuhrpark Süddeutschland, Spedition Norddeutschland | [Logistik](https://www.ehg-stahl.com/en/services/logistics), [Leistungsübersicht](https://www.ehg-stahl.com/files/EHG-Leistungsuebersicht_D.pdf), [Gruppe](https://www.ehg-stahl.com/files/EHG-Folder-Gruppe_D.pdf), [Aichach](https://www.ehg-stahl.com/en/news/ehg-group-establishes-new-location-in-bavaria) |
| Kloeckner Metals Germany | Lagerhändler, Online-Shop | Nürnberg, Mülheimer Straße 1-9 · Regensburg, Auweg 40 · Würzburg, Winterhäuser Straße 106 | Niederlassungsnetz; Konditionen je Angebot | [ISO 45001](https://kloeckner.de/dam/kcd/nachhaltigkeit/Zertifikat_ISO_45001_2018_deutsch.pdf), [ISO 50001](https://a.storyblok.com/f/333230/x/54c881fd53/zertifikat_iso_50001_2018_deutsch.pdf), [Shop](https://shop.kloeckner.de/) |
| thyssenkrupp Schulte | Lagerhändler (Werkstoffhandel thyssenkrupp) | Essen (Sitz); Stuttgart, Ulm, Augsburg **nur Orte aus Stellenanzeigen, Adressen ungeprüft** | rund 40 Niederlassungen (Unternehmensangabe) | [Pressemitteilung](https://www.thyssenkrupp-materials-services.com/en/newsroom/press-releases/thyssenkrupp-creates-further-synergies-and-reorganizes-its-materials-services-operations-in-germany--319.html), [Stellen Stuttgart](https://www.stepstone.de/cmp/de/thyssenkrupp-schulte-gmbh-19979/jobs/in-stuttgart) |
| Salzgitter Mannesmann Stahlhandel | Lagerhändler (Salzgitter AG) | Mülheim an der Ruhr, Wiesenstraße 36 | – | [Salzgitter Handel](https://www.salzgitter-ag.com/en/company/business-units/trading.html) |
| BÖHLER – voestalpine HPM Deutschland | Edelstahl-/Werkzeugstahlhandel | Düsseldorf, Hansaallee 321 | – (Webshop-Link auf internationaler Seite) | [Messe-Eintrag](https://messe-intec.de/exhibitors-products/exhibitor/intec/boehler-voestalpine-high-performance-metals-deutschland-gmbh/427756), [voestalpine HPM](https://voestalpine.com/highperformancemetals/international/en) |
| Batzer Stahl- u. Metallhandel | regionaler Händler | Gräfelfing, Seeholzenstraße 1 | Großraum München (Eigenangabe) | [Branchenbuch](https://www.in-muenchen.de/branchenbuch/stahl-stahlhandel) |
| Eisen Braun | Schrott-/Metallgroßhandel, **Stahlsortiment unbestätigt** | Memmingen, Alpenstraße 15 | regionaler Lieferservice (Verzeichnis) | [11880](https://www.11880.com/suche/eisen/memmingen) |
| stürmsfs | Stahlhandel/Service-Center | Klaus (Vorarlberg), Treietstraße 4 | Kunden in Vorarlberg, Tirol, Süddeutschland, Schweiz | [Herold](https://www.herold.at/gelbe-seiten/klaus/bpzQn/stuermsfs-gmbh/), [Profil](https://metalltechnischeindustrie.at/en/firms-products/details/stuermsfs-gmbh) |
| Lech-Stahlwerke | Hersteller (Werk) | Meitingen, Industriestraße 1 | Werksmengen | [Unternehmen](https://lech-stahlwerke.de/en/company.html), [Übersicht](https://wikiwand.com/de/articles/Lech-Stahlwerke) |
| Georgsmarienhütte (GMH) | Hersteller (Werk) | Georgsmarienhütte, Neue Hüttenstraße 1 | Werksmengen | [GMH](https://www.gmh-gruppe.de/en/locations/georgsmarienhuette-gmbh/) |
| Stahl Judenburg (GMH) | Hersteller (Werk), Blankstahl | Judenburg, Gussstahlwerkstraße 21 | Werksmengen; deutscher Vertrieb unbestätigt | [GMH](https://www.gmh-gruppe.de/en/locations/stahl-judenburg-gmbh/) |
| Swiss Steel Group / Deutsche Edelstahlwerke | Hersteller | kein Standort recherchiert | Werksmengen | [Swiss Steel](https://swisssteel-group.com/en/group/about-swiss-steel-group) |

Geprüft, aber **nicht aufgenommen**: ArWey Stahl (Weer, Tirol), laut Firmenbuch Stahl*verarbeitung*, kein Handel
belegt. Konrad Kleiner (Kempten), Stahlsortiment nicht bestätigt. Baierl & Demmelhuber (Töging), Innenausbau, kein
Stahlhandel.

Vor einer Bestellung beim Händler selbst prüfen: aktuelle Adresse, Abholung, Liefergebiet, Mindestmengen.

## Standorte (Lieferradar)

- **Recherchierte Standorte** (`Supplier.sites`) haben Adresse, Quelle und Datum. Der Radar nimmt den **nächstgelegenen**
  Standort zum Lieferort und zeigt die Adresse mit Quellenlink („recherchierte Adresse, Koordinate ≈ Ortsmitte“).
- **Eigene Standorte** („vom Nutzer eingetragen“, z. B. das Abhollager aus dem Angebot) haben Vorrang.
- Händler ohne recherchierten Standort stehen unter „Ohne Standort“. Es gibt keine geschätzten Adressen.
- Demo-Händler haben fiktive Standorte in den Räumen Kassel, Innsbruck, Pilsen, Stuttgart, München und Krakau. Das
  sind keine realen Firmen oder Adressen.

## Demo-Händler (fiktiv)

| ID | Verhalten (absichtlich verschiedene Fälle) |
| --- | --- |
| demo-nord | €/m netto, Zuschnitt inkl., Fracht 89 € bestätigt, keine Selbstabholung; bietet 16MnCrS5 statt 16MnCr5 ab Ø100 (→ „passt nicht“) |
| demo-alpen | €/kg, nur ganze 6-m-Stangen, Fracht unbekannt, Lieferzustand unbestätigt, Selbstabholung bestätigt |
| demo-ocel | Bruttopreise 21 % USt, Schnittkosten 3,50 €/Schnitt, Szenario-Fracht 140 €, Guss in CZK ohne Kurs |
| demo-guss | €/cm, Abrechnungsgewicht ×1,09, Fracht 65 €, Mindestbestellwert 150 € / Zuschlag 20 €, Selbstabholung bestätigt |
| demo-portal | liefert „Login erforderlich“ |
| demo-langsam | antwortet nie → Zeitüberschreitung/Abbruch |

## Einen Händler freischalten (Ablauf)

1. Rechte klären: AGB, robots.txt, ggf. schriftliche Erlaubnis oder offizielle API/Preisliste; Ergebnis mit Datum hier
   dokumentieren.
2. Adapter implementieren (`SupplierAdapter`), ausschließlich über `safeFetch` mit Host-Allowlist; Preisbasis, Einheit,
   Steuer, Versand explizit mappen – Unbekanntes bleibt `null`.
3. Unit-Tests mit gespeicherten Beispielseiten (Fixtures, nicht live).
4. Eintrag in `APPROVED_SOURCES` mit Freigabedatum/-quelle, `adapterStatus` in der Registry anpassen.
5. `RESEARCH_FETCH_ENABLED=true` nur in der Umgebung setzen, in der die Freigabe gilt.
