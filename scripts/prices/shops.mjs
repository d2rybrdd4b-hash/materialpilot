/**
 * Shops und Entscheidung "automatischer Preisabruf erlaubt?" (Prüfung 11.12.2026, Workflow shop-probe.yml).
 * Regel (vom Betreiber vorgegeben): nur wo robots.txt den Abruf erlaubt UND die AGB nichts dagegen sagen.
 * robots.txt wird zusätzlich bei JEDEM Lauf neu geprüft (collect.mjs) – ändert ein Shop sie, stoppt der Abruf dort.
 * IDs entsprechen den Händler-IDs in src/server/suppliers-registry.ts.
 *
 * auto: true  → Preise dürfen automatisch gelesen werden (öffentliche Produktseiten, max. 1 Abruf je 2 s)
 * auto: false → nur Direktlink + manuelle Preise; Grund in `reason`
 */
export const SHOPS = [
  { id: "jabimetal", name: "Jabimetal", base: "https://www.jabimetal.at", auto: true, start: ["/"], category: "/eshop/kat/\\d+$", product: "/eshop/art/\\d+$", samples: ["/eshop/art/11110000805", "/eshop/kat/132"],
    reason: "robots.txt erlaubt /eshop/art und /eshop/kat für alle Bots außer gelisteten SEO-Crawlern; AGB-Seite nicht gefunden – kein Verbot bekannt. Preise als JSON-LD (Product/Offer)." },
  { id: "dobrosteel", name: "Dobrosteel", base: "https://www.dobrosteel.eu", auto: true, samples: ["/round-bar-rolled-diameter-80-mm-1-7131-16mncr5-14-220/"],
    reason: "robots.txt sperrt nur Suche, Warenkorb und Login; Produktseiten erlaubt. AGB nicht gefunden – kein Verbot bekannt. JSON-LD Offer." },
  { id: "stauber", name: "Stauber Stahl", base: "https://www.stauberstahl.com", auto: true, samples: ["/online-shop/Werkstoff-1.7131/Rundstahl-1.7131/Laenge-1000-mm/"],
    reason: "robots.txt sperrt nur Parameter-URLs und Systempfade; AGB ohne Passage zu automatisiertem Zugriff." },
  { id: "metallstore", name: "Metallstore", base: "https://www.metallstore.de", auto: true, samples: ["/guss/gg-25-grauguss-rund/160-mm-rund-grauguss-gg25"],
    reason: "robots.txt sperrt Warenkorb, Konto, Listing; Produktseiten erlaubt. AGB ohne Passage zu automatisiertem Zugriff. Microdata-Preis." },
  { id: "metall-express", name: "Metall-Express", base: "https://www.metall-express.de", auto: true, samples: [],
    reason: "robots.txt erlaubt Produktseiten; AGB ohne Passage zu automatisiertem Zugriff." },
  { id: "nagler", name: "Nagler (normalien.de)", base: "https://normalien.de", auto: true, samples: [],
    reason: "robots.txt erlaubt Produktseiten; AGB ohne Passage zu automatisiertem Zugriff. Startseite zeigt 0,00 € – vermutlich Preise erst nach Login; dann wird nichts übernommen." },
  { id: "marks", name: "MARKS", base: "https://www.marks-gmbh.de", auto: true, samples: ["/shop"],
    reason: "robots.txt erlaubt Shopseiten; AGB ohne Passage zu automatisiertem Zugriff." },
  { id: "ibl", name: "IBL", base: "https://shop.ibl-raimund.de", auto: true, samples: [],
    reason: "robots.txt erlaubt Produktseiten; AGB ohne Passage zu automatisiertem Zugriff." },
  { id: "gemmel", name: "Gemmel Metalle", base: "https://www.gemmel-metalle.de", auto: true, samples: [],
    reason: "robots.txt erlaubt Produktseiten; AGB ohne Passage zu automatisiertem Zugriff." },
  { id: "fixmetall", name: "FixMetall", base: "https://fixmetall.com", auto: true, samples: [],
    reason: "robots.txt erlaubt Produktseiten; AGB ohne Passage zu automatisiertem Zugriff." },
  { id: "metall-fachhandel", name: "Metall-Fachhandel", base: "https://metall-fachhandel.de", auto: true, samples: [],
    reason: "robots.txt sperrt nur /wp-admin/; AGB ohne Passage zu automatisiertem Zugriff." },
  { id: "prokilo", name: "ProKilo", base: "https://www.prokilo.de", auto: true, samples: [],
    reason: "robots.txt: Allow / für alle (einzelne fremde Bots gesperrt). AGB-Seite bei der Prüfung nicht eindeutig gefunden – kein Verbot bekannt." },
  { id: "stahl-shop24", name: "Stahl-Shop24", base: "https://www.stahl-shop24.de", auto: true, samples: [],
    reason: "robots.txt: Allow / für alle, sperrt Parameter-URLs; KI-Trainings-Crawler (GPTBot, ClaudeBot) gesperrt – MaterialPilotBot ist kein Trainings-Crawler und liest nur Produktseiten. AGB ohne Passage zu automatisiertem Zugriff." },
  { id: "wilms", name: "Wilms Metall", base: "https://www.wilmsmetall.de", auto: true, samples: [],
    reason: "robots.txt sperrt nur WordPress-Systempfade; AGB ohne Passage zu automatisiertem Zugriff." },
  { id: "ferona", name: "Ferona", base: "https://online.ferona.cz", auto: true, samples: [],
    reason: "robots.txt erlaubt Produktseiten; AGB (VOP) ohne Passage zu automatisiertem Zugriff. Preise in CZK – nicht direkt mit EUR vergleichbar." },
  { id: "kicherer", name: "Kicherer", base: "https://shop.kicherer.de", auto: true, samples: [],
    reason: "robots.txt: Allow /, sperrt Parameter-URLs, Konto, Checkout; AGB ohne Passage zu automatisiertem Zugriff." },
  { id: "srs", name: "SRS", base: "https://shop.srs-stahl.de", auto: true, samples: [],
    reason: "robots.txt nicht vorhanden (404 = keine Einschränkung nach RFC 9309); AGB nicht gefunden – kein Verbot bekannt." },
  { id: "mk-strangguss", name: "MK Strangguss", base: "https://mk-strangguss.de", auto: true, samples: [],
    reason: "robots.txt: keine Sperren; AGB ohne Passage zu automatisiertem Zugriff." },
  { id: "havo", name: "HAVO Strangguss", base: "https://www.havo-strangguss.de", auto: true, samples: [],
    reason: "robots.txt erlaubt Seiten; AGB nicht gefunden – kein Verbot bekannt." },
  { id: "ehg", name: "EHG Stahlzentrum", base: "https://shop.ehg-stahl.com", auto: false, samples: ["/de"],
    reason: "Shop ist eine Web-App ohne öffentlich lesbare Preise im Seitenquelltext; Preise kundenspezifisch nach Login. Bleibt Referenz mit manuellen Preisen." },
  { id: "kloeckner", name: "Kloeckner Metals", base: "https://shop.kloeckner.de", auto: false, samples: [],
    reason: "robots.txt nicht abrufbar → nach RFC 9309 als vollständige Sperre behandelt." },
  { id: "cb-ocel", name: "CB Ocel", base: "https://www.cbocel.cz", auto: false, samples: [],
    reason: "Server antwortet mit 403 (Zugriff verweigert) – wird respektiert." },
  { id: "gs-stahl", name: "Günther + Schramm", base: "https://shop.gs-stahl.de", auto: false, samples: [],
    reason: "Shop bei der Prüfung nicht erreichbar." },
];
export const UA = "MaterialPilotBot/0.2 (+https://github.com/d2rybrdd4b-hash/materialpilot; Preisvergleich, max. 1 Abruf/2 s)";
