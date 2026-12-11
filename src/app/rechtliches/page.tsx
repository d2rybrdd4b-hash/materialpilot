import type { Metadata } from "next";
import { Card, Notice } from "@/components/ui";

export const metadata: Metadata = { title: "Rechtliches" };

export default function Page() {
  return (
    <div className="max-w-3xl space-y-5">
      <h1 className="text-2xl">Impressum, Datenschutz, Nutzungshinweise</h1>
      <Notice tone="warn" title="Platzhalter – vor öffentlichem Start fachkundig prüfen lassen">
        Diese Seite enthält bewusst keine erfundenen Firmendaten und keine rechtlichen Zusicherungen.
      </Notice>
      <Card className="space-y-2 p-4 text-sm">
        <h2 className="text-base">Impressum</h2>
        <p>[Anbieter, Anschrift, Vertretungsberechtigte, Kontakt, Register, USt-IdNr. – noch einzutragen]</p>
      </Card>
      <Card className="space-y-2 p-4 text-sm">
        <h2 className="text-base">Datenschutz (Stand MVP, lokaler Betrieb)</h2>
        <ul className="list-disc space-y-1 pl-5">
          <li>Anfragen, Angebote und Einstellungen werden ausschließlich in der lokalen SQLite-Datenbank gespeichert.</li>
          <li>Fotos und PDFs zur Sammelbestellung werden nur im Browser angezeigt und nicht hochgeladen.</li>
          <li>Keine Tracker, keine externen Schriften oder Skripte, keine KI-Dienste.</li>
          <li>Karte: Kartenbilder werden von OpenStreetMap (tile.openstreetmap.org, OpenStreetMap Foundation) geladen. Dabei werden IP-Adresse und Herkunftsseite an deren Server übertragen.</li>
          <li>Export und Löschung aller Daten unter Einstellungen.</li>
          <li>[Vollständige Datenschutzerklärung für den Mehrbenutzerbetrieb noch zu erstellen]</li>
        </ul>
      </Card>
      <Card className="space-y-2 p-4 text-sm">
        <h2 className="text-base">Nutzungshinweise</h2>
        <ul className="list-disc space-y-1 pl-5">
          <li>MaterialPilot ist kein Verkäufer und wickelt keine Bestellungen oder Zahlungen ab. Gekauft wird direkt beim Originalhändler.</li>
          <li>Keine Werberangfolge, keine Provisionen. EHG ist fester Referenzlieferant, wird aber nicht bevorzugt gerankt.</li>
          <li>Demo-Werte sind synthetisch. Rechte an Händler-, Preis- und Materialdaten sowie Marken („MaterialPilot“ – Markenstatus ungeprüft) vor kommerziellem Einsatz prüfen.</li>
          <li>[AGB – noch zu erstellen]</li>
        </ul>
      </Card>
    </div>
  );
}
