/**
 * Kandidaten für das Lieferantenverzeichnis (Süddeutschland, Österreich, Schweiz).
 * Quelle der Kandidaten: Branchenverzeichnisse/Websuche (11.–12.12.2026) und bekannte Großhändler.
 * Jeder Eintrag wird von verify.mjs auf der eigenen Website des Unternehmens geprüft (Impressum, Kontakt, Standorte);
 * was dort nicht bestätigt werden kann, erscheint nicht in der App.
 * type: DISTRIBUTOR = Händler/Stahlhandel, PRODUCER = Hersteller/Werk, SERVICE = Anarbeitung/Zuschnitt
 */
export const CANDIDATES = [
  // Deutschland – Bayern / Baden-Württemberg und überregional mit Süd-Standorten
  { id: "ehg", name: "EHG Stahlzentrum", url: "https://www.ehg-stahl.com/de", type: "DISTRIBUTOR", groups: ["STEEL", "STAINLESS", "ALUMINIUM"], shop: "https://shop.ehg-stahl.com/de", locationsPath: ["/de/kontakte-und-standorte", "/en/contacts-and-locations"] },
  { id: "kloeckner", name: "Kloeckner Metals Germany", url: "https://www.kloeckner.de", type: "DISTRIBUTOR", groups: ["STEEL", "STAINLESS", "ALUMINIUM"], shop: "https://shop.kloeckner.de/", locationsPath: ["/standorte"] },
  { id: "tk-schulte", name: "thyssenkrupp Schulte", url: "https://www.thyssenkrupp-schulte.de", type: "DISTRIBUTOR", groups: ["STEEL", "STAINLESS", "ALUMINIUM"], locationsPath: ["/de/standorte", "/standorte"] },
  { id: "salzgitter-msh", name: "Salzgitter Mannesmann Stahlhandel", url: "https://www.salzgitter-mannesmann-stahlhandel.de", type: "DISTRIBUTOR", groups: ["STEEL"], locationsPath: ["/de/standorte", "/standorte"] },
  { id: "batzer", name: "Batzer Stahl- u. Metallhandel", url: "https://www.batzer-stahl.de", type: "DISTRIBUTOR", groups: ["STEEL", "STAINLESS", "ALUMINIUM"] },
  { id: "eisen-braun", name: "Eisen Braun", url: "https://www.eisen-braun.de", type: "DISTRIBUTOR", groups: ["STEEL"] },
  { id: "damstahl", name: "Damstahl", url: "https://www.damstahl.de", type: "DISTRIBUTOR", groups: ["STAINLESS"], locationsPath: ["/standorte"] },
  { id: "blume-stahlservice", name: "Blume Stahlservice", url: "https://www.blume-stahlservice.de", type: "DISTRIBUTOR", groups: ["STEEL"] },
  { id: "dehlinger", name: "Dehlinger Edelstahlhandel", url: "https://www.dehlinger.de", type: "DISTRIBUTOR", groups: ["STAINLESS"] },
  { id: "mastel", name: "Mastel Aluminium-Halbzeuge", url: "https://www.mastel.de", type: "DISTRIBUTOR", groups: ["ALUMINIUM"] },
  { id: "dew", name: "Deutsche Edelstahlwerke (Swiss Steel Group)", url: "https://www.dew-stahl.com", type: "PRODUCER", groups: ["STEEL", "STAINLESS"] },
  { id: "lech-stahlwerke", name: "Lech-Stahlwerke", url: "https://www.lech-stahlwerke.de", type: "PRODUCER", groups: ["STEEL"] },
  { id: "max-aicher", name: "Max Aicher (Stahlwerk Annahütte)", url: "https://www.annahuette.com", type: "PRODUCER", groups: ["STEEL"] },
  { id: "gemmel", name: "Gemmel Metalle", url: "https://www.gemmel-metalle.de", type: "DISTRIBUTOR", groups: ["ALUMINIUM"] },
  { id: "metallstore", name: "Metallstore", url: "https://www.metallstore.de", type: "DISTRIBUTOR", groups: ["CAST", "STEEL", "ALUMINIUM"] },
  { id: "stahl-shop24", name: "Stahl-Shop24", url: "https://www.stahl-shop24.de", type: "DISTRIBUTOR", groups: ["STEEL", "ALUMINIUM"] },
  { id: "kicherer", name: "Kicherer", url: "https://www.kicherer.de", type: "DISTRIBUTOR", groups: ["STEEL", "STAINLESS", "ALUMINIUM"], shop: "https://shop.kicherer.de/" },
  { id: "metall-fachhandel", name: "Metall-Fachhandel", url: "https://metall-fachhandel.de", type: "DISTRIBUTOR", groups: ["ALUMINIUM"] },
  { id: "ibl", name: "IBL", url: "https://www.ibl-raimund.de", type: "DISTRIBUTOR", groups: ["STAINLESS", "ALUMINIUM"], shop: "https://shop.ibl-raimund.de/" },
  { id: "nagler", name: "Nagler (normalien.de)", url: "https://normalien.de", type: "DISTRIBUTOR", groups: ["STEEL"] },
  { id: "metall-express", name: "Metall-Express", url: "https://www.metall-express.de", type: "DISTRIBUTOR", groups: ["STAINLESS", "STEEL", "ALUMINIUM"] },
  { id: "stauber", name: "Stauber Stahl", url: "https://www.stauberstahl.com", type: "DISTRIBUTOR", groups: ["STEEL"] },
  { id: "wilms", name: "Wilms Metall", url: "https://www.wilmsmetall.de", type: "DISTRIBUTOR", groups: ["ALUMINIUM", "STAINLESS"] },
  { id: "prokilo", name: "ProKilo", url: "https://www.prokilo.de", type: "DISTRIBUTOR", groups: ["STEEL"] },
  { id: "marks", name: "MARKS", url: "https://www.marks-gmbh.de", type: "DISTRIBUTOR", groups: ["STEEL"] },
  { id: "mk-strangguss", name: "MK Strangguss", url: "https://mk-strangguss.de", type: "DISTRIBUTOR", groups: ["CAST"] },
  { id: "havo", name: "HAVO Strangguss", url: "https://www.havo-strangguss.de", type: "DISTRIBUTOR", groups: ["CAST"] },
  // Österreich
  { id: "stuermsfs", name: "stürmsfs", url: "https://www.stuermsfs.com", type: "DISTRIBUTOR", groups: ["STEEL"] },
  { id: "schachermayer", name: "Schachermayer", url: "https://www.schachermayer.at", type: "DISTRIBUTOR", groups: ["STEEL", "STAINLESS", "ALUMINIUM"] },
  { id: "hirnboeck", name: "Hirnböck Stabau", url: "https://www.stabau.at", type: "DISTRIBUTOR", groups: ["STEEL"] },
  { id: "jabimetal", name: "Jabimetal", url: "https://www.jabimetal.at", type: "DISTRIBUTOR", groups: ["STEEL"] },
  { id: "fixmetall", name: "FixMetall", url: "https://fixmetall.com", type: "DISTRIBUTOR", groups: ["ALUMINIUM", "STEEL"] },
  { id: "boehler", name: "voestalpine BÖHLER Edelstahl", url: "https://www.bohler-edelstahl.com", type: "PRODUCER", groups: ["STEEL", "STAINLESS"] },
  // Schweiz
  { id: "debrunner-acifer", name: "Debrunner Acifer", url: "https://www.d-a.ch", type: "DISTRIBUTOR", groups: ["STEEL", "STAINLESS", "ALUMINIUM"] },
  { id: "schmobi", name: "Schmolz + Bickenbach Stahlcenter", url: "https://www.schmolz-bickenbach.ch", type: "DISTRIBUTOR", groups: ["STEEL", "STAINLESS"] },
  { id: "prometall", name: "Prometall Handel", url: "https://www.prometall.ch", type: "DISTRIBUTOR", groups: ["ALUMINIUM", "STEEL"] },
  { id: "montanstahl", name: "Montanstahl", url: "https://www.montanstahl.com", type: "PRODUCER", groups: ["STEEL", "STAINLESS"] },
  { id: "stahl-gerlafingen", name: "Stahl Gerlafingen", url: "https://www.stahl-gerlafingen.com", type: "PRODUCER", groups: ["STEEL"] },
  { id: "allega", name: "Allega", url: "https://www.allega.ch", type: "DISTRIBUTOR", groups: ["ALUMINIUM"] },
];
