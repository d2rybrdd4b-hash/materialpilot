import { SupplierSchema, type Supplier } from "@/domain/supplier";

/**
 * Start-Registry. Reale Händler sind KANDIDATEN: keine Anbindung, Nutzungsrechte ungeprüft.
 * URLs stammen aus dem Briefing und konnten in der Entwicklungsumgebung nicht abgerufen
 * werden (Netzwerk gesperrt) – siehe docs/SUPPLIERS.md. Länder nur, wo aus Domain/Briefing
 * ableitbar; sonst "ZZ" = ungeprüft. Sortimente nur, wo das Briefing ein Beispiel nennt.
 */
const UNVERIFIED = "Kandidat aus Briefing. URL, Sortiment, Preisbasis und Versand noch nicht geprüft.";

const real = (s: Omit<Supplier, "isDemo" | "lastCheckAt" | "lastCheckResult" | "isReference" | "type" | "approvalStatus" | "shippingArea" | "sources" | "notes" | "location"> & Partial<Supplier>): Supplier =>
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
    location: null, // Standort nicht verifiziert – kann vom Nutzer eingetragen werden
    ...s,
  });

export const REAL_SUPPLIERS: Supplier[] = [
  real({
    id: "ehg", name: "EHG", country: "AT", url: "https://shop.ehg-stahl.com/de", groups: ["STEEL", "STAINLESS", "ALUMINIUM"],
    adapterStatus: "REFERENCE_MANUAL", approvalStatus: "NOT_APPLICABLE", isReference: true, type: "DISTRIBUTOR",
    sources: [
      { label: "Online-Shop", url: "https://shop.ehg-stahl.com/de" },
      { label: "E-Procurement (OCI)", url: "https://www.ehg-stahl.com/de/services/e-procurement" },
    ],
    notes: "Fester Referenzlieferant – wird bei jedem Vergleich angezeigt, nie bevorzugt gerankt. Individuelle Preise nur manuell (Angebot/Warenkorb) oder später über autorisierte OCI-Schnittstelle. OCI liefert keine frei zugängliche Live-Preis-API. Land/Sortiment bitte prüfen.",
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
      ["kloeckner", "Kloeckner", "DE", "https://shop.kloeckner.de/"],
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
