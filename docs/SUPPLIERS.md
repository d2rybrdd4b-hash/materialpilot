# Lieferanten und Datenquellen

**Prüfdatum: 11.12.2026.** Stammdaten in `src/server/suppliers-registry.ts` (29 Einträge: 23 reale, 6 Demo).

## Zusammenfassung

| Kategorie | Anzahl | Bedeutung |
| --- | --- | --- |
| Funktionierende **echte** Adapter (automatischer Preisabruf) | **0** | Keiner freigegeben, `APPROVED_SOURCES = {}` |
| Referenz (EHG) | 1 | Immer sichtbar, Preise **manuell** (eigene Angebote/CSV) |
| Adapter vorbereitet, nicht freigegeben | 3 | Jabimetal, Dobrosteel, Metallstore – Anbindung technisch skizziert, deaktiviert |
| Nicht integriert | 19 | Nur Stammdaten + Shop-Link; Preise ausschließlich manuell |
| Demo-Händler (fiktiv) | 6 | Synthetische Werte, eindeutig gekennzeichnet |

**Was tatsächlich funktioniert:** Demo-Adapter (synthetisch) und manuelle Angebote je Händler (Eingabe oder CSV) –
für alle realen Händler inklusive selbst angelegter.

## Warum keine echten Adapter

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
Günther + Schramm (DE), Kicherer (DE), SRS (DE), Kloeckner (DE), MK Strangguss (DE), HAVO Strangguss (DE).

Für alle gilt: Quelle/Zugang, Preisbasis, Versand und Rechte **nicht geprüft**; Prüfdatum 11.12.2026 (nur Aufnahme in
die Registry, kein Abruf). Länderangaben aus dem Briefing, wo unsicher als „Land ungeprüft“ markiert.

## Standorte (Lieferradar)

Für reale Händler sind **keine Standorte hinterlegt**: Adressen/Lager konnten nicht verifiziert werden, und ein falscher
Standort würde Entfernungen und Abholoptionen verfälschen. Standorte trägt der Nutzer ein (Quelle „vom Nutzer
eingetragen“). Demo-Händler haben fiktive Standorte in den Räumen Kassel, Innsbruck, Pilsen, Stuttgart, München und Krakau;
es handelt sich nicht um reale Firmen oder Adressen.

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
