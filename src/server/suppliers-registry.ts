import { SupplierSchema, type Supplier } from "@/domain/supplier";

/**
 * Start-Registry. Reale Händler sind KANDIDATEN: keine Anbindung, Nutzungsrechte ungeprüft.
 * Ein Teil stammt aus dem Briefing, ein Teil aus einer Websuche (11.12.2026, Quellen je Eintrag/Standort).
 * Händlerseiten selbst konnten in der Entwicklungsumgebung nicht abgerufen werden – siehe docs/SUPPLIERS.md. Länder nur, wo aus Domain/Briefing
 * ableitbar; sonst "ZZ" = ungeprüft. Sortimente nur, wo das Briefing ein Beispiel nennt.
 */
const UNVERIFIED = "Kandidat aus Briefing. URL, Sortiment, Preisbasis und Versand noch nicht geprüft.";

const real = (s: Omit<Supplier, "isDemo" | "lastCheckAt" | "lastCheckResult" | "isReference" | "type" | "approvalStatus" | "shippingArea" | "sources" | "notes" | "location" | "sites" | "name"> & Partial<Supplier>): Supplier =>
  SupplierSchema.parse({
    type: "SHOP",
    approvalStatus: "UNCHECKED",
    isReference: false,
    isDemo: false,
    shippingArea: "ungeprüft",
    sources: [],
    notes: UNVERIFIED,
    lastCheckAt: null,
    lastCheckResult: "Nicht geprüft – Netzwerkzugriff in der Entwicklungsumgebung gesperrt",
    location: null, // eigener Standort – nur vom Nutzer eingetragen
    sites: [],
    ...s,
  });

/** Recherchedatum der Firmen-/Standortangaben (Websuche; Händlerseiten selbst waren im Build-Netz gesperrt). */
export const RESEARCH_DATE = "2026-12-11";
/** Standort mit Quelle. Koordinate = ungefähre Ortsmitte, NICHT die geokodierte Hausnummer. */
const site = (name: string, address: string | null, lat: number, lon: number, sourceUrl: string, note = "") =>
  ({ name, address, lat, lon, sourceUrl, checkedAt: RESEARCH_DATE, note });

const NO_PRICES = "Keine Preise, Lieferzeiten oder Bestände hinterlegt – nur über Angebot/Shop des Händlers.";

export const REAL_SUPPLIERS: Supplier[] = [
  real({
    id: "ehg", country: "AT", url: "https://shop.ehg-stahl.com/de", groups: ["STEEL", "STAINLESS", "ALUMINIUM"],
    adapterStatus: "REFERENCE_MANUAL", approvalStatus: "NOT_APPLICABLE", isReference: true, type: "DISTRIBUTOR",
    name: "EHG Stahlzentrum",
    shippingArea: "Laut EHG: eigener Fuhrpark in Süddeutschland, Speditionen für Norddeutschland (Konditionen je Angebot)",
    notes: "Fester Referenzlieferant – wird bei jedem Vergleich angezeigt, nie bevorzugt gerankt. Individuelle Preise nur manuell (Angebot/Warenkorb) oder später über autorisierte OCI-Schnittstelle. OCI liefert keine frei zugängliche Live-Preis-API.",
    sites: [
      site("Dornbirn (Zentrale)", "Wallenmahd 54, 6850 Dornbirn, AT", 47.4125, 9.7417, "https://www.ehg-stahl.com/files/EHG-Leistungsuebersicht_D.pdf"),
      site("Baienfurt", "Eisenbahnstraße 6, 88255 Baienfurt, DE", 47.8286, 9.6514, "https://www.ehg-stahl.com/files/EHG-Folder-Gruppe_D.pdf", "EHG Stahl.Metall Baienfurt GmbH"),
      site("Aichach", "Joseph-von-Fraunhoferstraße 6, 86551 Aichach, DE", 48.4578, 11.1336, "https://www.ehg-stahl.com/en/news/ehg-group-establishes-new-location-in-bavaria", "Nachfolger des Standorts Odelzhausen"),
      site("Heubach", "Benzstraße 13, 73540 Heubach, DE", 48.7917, 9.9389, "https://www.ehg-stahl.com/media/429/download/EHG_PI_Er%C3%B6ffnung%20Heubach_Final.pdf?inline=1", "Nachfolger des Standorts Waldstetten"),
      site("Bad Oeynhausen", "Mindener Straße 14, 32547 Bad Oeynhausen, DE", 52.205, 8.8, "https://www.ehg-stahl.com/files/EHG-Folder-Gruppe_D.pdf"),
    ],
    sources: [
      { label: "Online-Shop", url: "https://shop.ehg-stahl.com/de" },
      { label: "E-Procurement (OCI)", url: "https://www.ehg-stahl.com/de/services/e-procurement" },
      { label: "Logistik / Zustellung", url: "https://www.ehg-stahl.com/en/services/logistics" },
      { label: "Kontakte & Standorte", url: "https://www.ehg-stahl.com/en/contacts-and-locations" },
    ],
  }),
  real({
    id: "jabimetal", name: "Jabimetal", country: "AT", url: "https://www.jabimetal.at/", groups: ["STEEL"],
    adapterStatus: "DISABLED_PENDING_APPROVAL",
    sources: [
      { label: "Beispiel Ø80 (Produkt)", url: "https://www.jabimetal.at/eshop/art/11110000805" },
      { label: "Preislisten", url: "https://www.jabimetal.at/eshop/kat/132" },
      { label: "Versand", url: "https://www.jabimetal.at/transport" },
    ],
    notes: "Priorität 1 für realen Adapter. Produktseiten-Prüfung (verifyProduct) vorbereitet, aber deaktiviert: Nutzungsfreigabe fehlt, Seitenstruktur ungeprüft.",
  }),
  real({
    id: "dobrosteel", name: "Dobrosteel", country: "SK", url: "https://www.dobrosteel.eu/", groups: ["STEEL"],
    adapterStatus: "DISABLED_PENDING_APPROVAL",
    sources: [{ label: "Beispiel 16MnCr5 Ø80", url: "https://www.dobrosteel.eu/round-bar-rolled-diameter-80-mm-1-7131-16mncr5-14-220/" }],
    notes: "Land laut Briefing-Layout (Slowakei) – prüfen. Preisbasis (netto/brutto, Einheit) und Deutschlandlieferung ausdrücklich prüfen.",
  }),
  real({
    id: "stauber", name: "Stauber Stahl", country: "ZZ", url: "https://www.stauberstahl.com/", groups: ["STEEL"],
    adapterStatus: "NOT_INTEGRATED",
    sources: [{ label: "Maßpreisliste 1.7131", url: "https://www.stauberstahl.com/online-shop/Werkstoff-1.7131/Rundstahl-1.7131/Laenge-1000-mm/" }],
    notes: "Nur Maßpreisliste, kein dimensionsspezifischer Deeplink bekannt. Zuschläge beachten.",
  }),
  real({
    id: "metallstore", name: "Metallstore", country: "DE", url: "https://www.metallstore.de/", groups: ["CAST"],
    adapterStatus: "DISABLED_PENDING_APPROVAL",
    sources: [{ label: "Beispiel GG25 Ø160", url: "https://www.metallstore.de/guss/gg-25-grauguss-rund/160-mm-rund-grauguss-gg25" }],
    notes: "Preiseinheit €/cm sorgfältig prüfen; Gussgewicht/Abmessung (Bearbeitungszugabe) beachten.",
  }),
  // ---------- Recherchierte Lagerhändler und Hersteller (Stand 11.12.2026) ----------
  real({
    id: "kloeckner", name: "Kloeckner Metals Germany", country: "DE", url: "https://shop.kloeckner.de/", groups: ["STEEL", "STAINLESS", "ALUMINIUM"],
    type: "DISTRIBUTOR", adapterStatus: "NOT_INTEGRATED",
    shippingArea: "Deutschlandweites Niederlassungsnetz; Zustellkonditionen je Angebot/Shop",
    notes: `Deutsche Tochter von Klöckner & Co SE (Sitz Düsseldorf). Online-Shop vorhanden. ${NO_PRICES}`,
    sites: [
      site("Nürnberg", "Mülheimer Straße 1-9, 90451 Nürnberg, DE", 49.4521, 11.0767, "https://kloeckner.de/dam/kcd/nachhaltigkeit/Zertifikat_ISO_45001_2018_deutsch.pdf", "Einkauf, Lagerung, Verkauf, Anarbeitung (lt. Zertifikat)"),
      site("Regensburg", "Auweg 40, 93055 Regensburg, DE", 49.0134, 12.1016, "https://a.storyblok.com/f/333230/x/54c881fd53/zertifikat_iso_50001_2018_deutsch.pdf"),
      site("Würzburg", "Winterhäuser Straße 106, 97084 Würzburg, DE", 49.7913, 9.9534, "https://a.storyblok.com/f/333230/x/54c881fd53/zertifikat_iso_50001_2018_deutsch.pdf"),
    ],
    sources: [
      { label: "Online-Shop", url: "https://shop.kloeckner.de/" },
      { label: "Konzern", url: "https://www.kloeckner.com/en/group" },
    ],
  }),
  real({
    id: "tk-schulte", name: "thyssenkrupp Schulte (thyssenkrupp Materials Services)", country: "DE", url: "https://www.thyssenkrupp-materials-services.com/en/company/",
    groups: ["STEEL", "STAINLESS", "ALUMINIUM"], type: "DISTRIBUTOR", adapterStatus: "NOT_INTEGRATED",
    shippingArea: "Bundesweit rund 40 Niederlassungen (lt. Unternehmensangaben); Zustellung je Angebot",
    notes: `Werkstoffhandel des thyssenkrupp-Konzerns – der richtige Kanal statt des Stahlwerks (thyssenkrupp Steel liefert in Werksmengen). Nur Ort-Angaben ohne verifizierte Adresse: Stuttgart, Ulm und Augsburg erscheinen in Stellenanzeigen; Adressen vor Nutzung im Standortverzeichnis prüfen. ${NO_PRICES}`,
    sites: [
      site("Essen (Sitz)", null, 51.4556, 7.0116, "https://www.thyssenkrupp-materials-services.com/en/newsroom/press-releases/thyssenkrupp-creates-further-synergies-and-reorganizes-its-materials-services-operations-in-germany--319.html", "Sitz lt. Pressemitteilung; Adresse nicht recherchiert"),
      site("Stuttgart", null, 48.7758, 9.1829, "https://www.stepstone.de/cmp/de/thyssenkrupp-schulte-gmbh-19979/jobs/in-stuttgart", "Ort lt. Stellenbörse – Adresse/Lagerfunktion ungeprüft"),
      site("Ulm", null, 48.4011, 9.9876, "https://www.stepstone.de/cmp/de/thyssenkrupp-materials-services-gmbh-43825/jobs/in-s%c3%bcddeutschland", "Ort lt. Stellenbörse – Adresse/Lagerfunktion ungeprüft"),
      site("Augsburg", null, 48.3705, 10.8978, "https://www.stepstone.de/cmp/de/thyssenkrupp-materials-services-gmbh-43825/jobs/in-s%c3%bcddeutschland", "Ort lt. Stellenbörse – Adresse/Lagerfunktion ungeprüft"),
    ],
    sources: [{ label: "Unternehmen", url: "https://www.thyssenkrupp-materials-services.com/en/company/" }],
  }),
  real({
    id: "salzgitter-msh", name: "Salzgitter Mannesmann Stahlhandel", country: "DE", url: "https://www.salzgitter-ag.com/en/company/business-units/trading.html",
    groups: ["STEEL"], type: "DISTRIBUTOR", adapterStatus: "NOT_INTEGRATED",
    notes: `Handelsgesellschaft der Salzgitter AG (Stahlerzeuger). Website der Gesellschaft lt. Konzern vermutlich salzgitter-mannesmann-handel.de – prüfen. ${NO_PRICES}`,
    sites: [site("Mülheim an der Ruhr (Sitz)", "Wiesenstraße 36, 45473 Mülheim an der Ruhr, DE", 51.4275, 6.8825, "https://www.salzgitter-ag.com/en/company/business-units/trading.html")],
    sources: [{ label: "Geschäftsbereich Handel", url: "https://www.salzgitter-ag.com/en/company/business-units/trading.html" }],
  }),
  real({
    id: "voestalpine-hpm", name: "BÖHLER – voestalpine High Performance Metals Deutschland", country: "DE", url: "https://www.voestalpine.com/highperformancemetals/deutschland/",
    groups: ["STEEL", "STAINLESS"], type: "DISTRIBUTOR", adapterStatus: "NOT_INTEGRATED",
    notes: `Vertrieb von Werkzeug-, Schnellarbeits- und Sonderstählen (BÖHLER, voestalpine-Konzern). Ein Böhler-Webshop ist auf der internationalen Seite verlinkt; Zuständigkeit für Deutschland prüfen. ${NO_PRICES}`,
    sites: [site("Düsseldorf", "Hansaallee 321, 40549 Düsseldorf, DE", 51.2277, 6.7735, "https://messe-intec.de/exhibitors-products/exhibitor/intec/boehler-voestalpine-high-performance-metals-deutschland-gmbh/427756")],
    sources: [
      { label: "Imagebroschüre 2026", url: "https://www.voestalpine.com/highperformancemetals/deutschland/app/uploads/sites/272/2026/08/Imagebroschuere_vaHPMD_2026.pdf" },
      { label: "International (Webshop-Link)", url: "https://voestalpine.com/highperformancemetals/international/en" },
    ],
  }),
  real({
    id: "batzer", name: "Batzer Stahl- u. Metallhandel", country: "DE", url: null,
    groups: ["STEEL", "STAINLESS"], type: "DISTRIBUTOR", adapterStatus: "MANUAL_ONLY",
    shippingArea: "Lt. Eigenbeschreibung: Belieferung im Großraum München",
    notes: `Regionaler Händler (Stahl, Edelstahl, NE-Metalle) mit Sägen, Laser-/Wasserstrahl-/Plasmaschneiden. Angaben aus Branchenverzeichnis – Website und Konditionen direkt prüfen. ${NO_PRICES}`,
    sites: [site("Gräfelfing", "Seeholzenstraße 1, 82166 Gräfelfing, DE", 48.1186, 11.4297, "https://www.in-muenchen.de/branchenbuch/stahl-stahlhandel")],
    sources: [{ label: "Branchenbuch-Eintrag", url: "https://www.in-muenchen.de/branchenbuch/stahl-stahlhandel" }],
  }),
  real({
    id: "eisen-braun", name: "Eisen Braun", country: "DE", url: null,
    groups: [], type: "DISTRIBUTOR", adapterStatus: "MANUAL_ONLY",
    shippingArea: "Lt. Verzeichnis: regionaler Lieferservice",
    notes: `Familienbetrieb, Schrott- und Metallgroßhandel in Memmingen; Stahlsortiment (Rund-/Blankstahl) NICHT bestätigt – vor Anfrage klären. ${NO_PRICES}`,
    sites: [site("Memmingen", "Alpenstraße 15, 87700 Memmingen, DE", 47.9878, 10.1815, "https://www.11880.com/suche/eisen/memmingen")],
    sources: [{ label: "Verzeichnis-Eintrag", url: "https://www.11880.com/suche/eisen/memmingen" }],
  }),
  real({
    id: "stuermsfs", name: "stürmsfs", country: "AT", url: null,
    groups: ["STEEL"], type: "DISTRIBUTOR", adapterStatus: "MANUAL_ONLY",
    shippingArea: "Lt. Verzeichnis: Kunden in Vorarlberg, Tirol, Süddeutschland und der Schweiz",
    notes: `Stahlhandel und SteelServiceCenter (Stürm-Gruppe). Liefer- und Zollkonditionen nach Deutschland nicht recherchiert. ${NO_PRICES}`,
    sites: [site("Klaus (Vorarlberg)", "Treietstraße 4, 6833 Klaus, AT", 47.3117, 9.6181, "https://www.herold.at/gelbe-seiten/klaus/bpzQn/stuermsfs-gmbh/")],
    sources: [
      { label: "Verzeichnis-Eintrag", url: "https://www.herold.at/gelbe-seiten/klaus/bpzQn/stuermsfs-gmbh/" },
      { label: "Firmenprofil", url: "https://metalltechnischeindustrie.at/en/firms-products/details/stuermsfs-gmbh" },
    ],
  }),
  real({
    id: "lech-stahlwerke", name: "Lech-Stahlwerke (Hersteller)", country: "DE", url: "https://lech-stahlwerke.de/en/company.html",
    groups: ["STEEL"], type: "PRODUCER", adapterStatus: "NOT_INTEGRATED",
    shippingArea: "Werk – Lieferung in Werksmengen; Kleinmengen über den Handel",
    notes: `Elektrostahlwerk (Max-Aicher-Gruppe): Stabstahl/Qualitätsstahl, Betonstahl. Blankstahl über LSV Lech-Stahl Veredelung. Für Einzelstangen den Lagerhandel nutzen. ${NO_PRICES}`,
    sites: [site("Meitingen (Werk)", "Industriestraße 1, 86405 Meitingen, DE", 48.547, 10.851, "https://wikiwand.com/de/articles/Lech-Stahlwerke")],
    sources: [{ label: "Unternehmen", url: "https://lech-stahlwerke.de/en/company.html" }, { label: "Qualität", url: "https://lech-stahlwerke.de/en/produtcs/quality.html" }],
  }),
  real({
    id: "gmh", name: "Georgsmarienhütte (GMH Gruppe, Hersteller)", country: "DE", url: "https://www.gmh-gruppe.de/en/locations/georgsmarienhuette-gmbh/",
    groups: ["STEEL"], type: "PRODUCER", adapterStatus: "NOT_INTEGRATED",
    shippingArea: "Werk – Lieferung in Werksmengen; Kleinmengen über den Handel",
    notes: `Qualitäts- und Edelbaustahl (Stab- und Blankstahl). Vertrieb Walzprodukte über GMH-Vertrieb. ${NO_PRICES}`,
    sites: [site("Georgsmarienhütte (Werk)", "Neue Hüttenstraße 1, 49124 Georgsmarienhütte, DE", 52.2017, 8.045, "https://www.gmh-gruppe.de/en/locations/georgsmarienhuette-gmbh/")],
    sources: [{ label: "Blankstahl-Broschüre", url: "https://www.gmh-gruppe.de/wp-content/uploads/2024/05/GMH_Produktgruppenbroschuere_Blankstahl_DE_R03.pdf" }],
  }),
  real({
    id: "stahl-judenburg", name: "Stahl Judenburg (GMH Gruppe, Hersteller)", country: "AT", url: "https://www.gmh-gruppe.de/en/locations/stahl-judenburg-gmbh/",
    groups: ["STEEL"], type: "PRODUCER", adapterStatus: "NOT_INTEGRATED",
    shippingArea: "Werk – Lieferung in Werksmengen; Kleinmengen über den Handel",
    notes: `Blankstahl, Kurzstücke, Kolbenstangen. Deutscher Vertriebsweg nicht bestätigt. ${NO_PRICES}`,
    sites: [site("Judenburg (Werk)", "Gussstahlwerkstraße 21, 8750 Judenburg, AT", 47.1725, 14.6603, "https://www.gmh-gruppe.de/en/locations/stahl-judenburg-gmbh/")],
    sources: [{ label: "GMH-Standortseite", url: "https://www.gmh-gruppe.de/en/locations/stahl-judenburg-gmbh/" }],
  }),
  real({
    id: "swiss-steel", name: "Swiss Steel Group / Deutsche Edelstahlwerke (Hersteller)", country: "DE", url: "https://swisssteel-group.com/en/group/about-swiss-steel-group",
    groups: ["STEEL", "STAINLESS"], type: "PRODUCER", adapterStatus: "NOT_INTEGRATED",
    shippingArea: "Werk – Lieferung in Werksmengen; Kleinmengen über den Handel",
    notes: `Edelbau-, Werkzeug- und rostfreie Stähle (z. B. 16MnCr5 als Markenstahl). Kein Standort recherchiert. ${NO_PRICES}`,
    sources: [{ label: "Über die Gruppe", url: "https://swisssteel-group.com/en/group/about-swiss-steel-group" }],
  }),
  ...(
    [
      ["metall-express", "Metall-Express", "DE", "https://www.metall-express.de/"],
      ["nagler", "Nagler (normalien.de)", "DE", "https://normalien.de/"],
      ["marks", "MARKS", "DE", "https://www.marks-gmbh.de/shop"],
      ["ibl", "IBL", "DE", "https://shop.ibl-raimund.de/"],
      ["gemmel", "Gemmel Metalle", "DE", "https://www.gemmel-metalle.de/"],
      ["fixmetall", "FixMetall", "ZZ", "https://fixmetall.com/"],
      ["metall-fachhandel", "Metall-Fachhandel", "DE", "https://metall-fachhandel.de/"],
      ["prokilo", "ProKilo", "DE", "https://www.prokilo.de/"],
      ["stahl-shop24", "Stahl-Shop24", "DE", "https://www.stahl-shop24.de/"],
      ["wilms", "Wilms Metall", "DE", "https://www.wilmsmetall.de/"],
      ["ferona", "Ferona", "CZ", "https://online.ferona.cz/"],
      ["cb-ocel", "CB Ocel", "CZ", "https://www.cbocel.cz/"],
      ["gs-stahl", "Günther + Schramm", "DE", "https://shop.gs-stahl.de/"],
      ["kicherer", "Kicherer", "DE", "https://shop.kicherer.de/"],
      ["srs", "SRS", "DE", "https://shop.srs-stahl.de/"],
      ["mk-strangguss", "MK Strangguss", "DE", "https://mk-strangguss.de/"],
      ["havo", "HAVO Strangguss", "DE", "https://www.havo-strangguss.de/"],
    ] as const
  ).map(([id, name, country, url]) =>
    real({ id, name, country, url, groups: id.includes("strangguss") || id === "havo" ? ["CAST"] : [], adapterStatus: "NOT_INTEGRATED" }),
  ),
];

const demo = (id: string, name: string, country: string, groups: Supplier["groups"], notes: string, at: [number, number, string]): Supplier =>
  SupplierSchema.parse({
    id, name, country, url: null, type: "DEMO", groups, adapterStatus: "DEMO", approvalStatus: "NOT_APPLICABLE",
    isDemo: true, isReference: false, shippingArea: "fiktiv", sources: [], notes, lastCheckAt: null, lastCheckResult: null,
    location: { lat: at[0], lon: at[1], label: at[2], source: "DEMO_FICTIONAL" },
  });

/** Fiktive Demo-Händler. Keine realen Firmen, keine realen Preise. */
export const DEMO_SUPPLIERS: Supplier[] = [
  demo("demo-nord", "Demo-Händler Nord", "DE", ["STEEL", "STAINLESS", "ALUMINIUM"], "Fiktiv. Meterpreise netto, Zuschnitt inkl., Fracht bestätigt (synthetisch).", [51.31, 9.49, "Raum Kassel"]),
  demo("demo-alpen", "Demo-Händler Alpen", "AT", ["STEEL", "STAINLESS"], "Fiktiv. kg-Preise, nur ganze 6-m-Stangen, Fracht unbekannt, Selbstabholung bestätigt.", [47.27, 11.4, "Raum Innsbruck"]),
  demo("demo-ocel", "Demo-Händler Ocel", "CZ", ["STEEL", "CAST"], "Fiktiv. Bruttopreise mit 21 % USt, Teilsortiment, Fracht als Szenario.", [49.74, 13.38, "Raum Pilsen"]),
  demo("demo-guss", "Demo-Gussversand", "DE", ["CAST"], "Fiktiv. €/cm-Preise für Guss, Händler-Abrechnungsgewicht, Selbstabholung bestätigt.", [48.78, 9.18, "Raum Stuttgart"]),
  demo("demo-portal", "Demo-Portal mit Login", "DE", ["STEEL"], "Fiktiv. Simuliert „Login erforderlich“.", [48.14, 11.58, "Raum München"]),
  demo("demo-langsam", "Demo-Shop langsam", "PL", ["STEEL"], "Fiktiv. Simuliert eine Zeitüberschreitung.", [50.06, 19.94, "Raum Krakau"]),
];

export const ALL_REGISTRY: Supplier[] = [...REAL_SUPPLIERS, ...DEMO_SUPPLIERS];
