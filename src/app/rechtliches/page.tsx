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
          <li>Ortssuche: Nur wenn Sie eine PLZ oder einen Ort eingeben und auf Suchen tippen, wird dieser Suchbegriff an OpenStreetMap Nominatim (nominatim.openstreetmap.org) gesendet.</li>
          <li>Anfragen, Absenderdaten, Kundennummern und eigene Preise werden nur im Speicher Ihres Browsers abgelegt. MaterialPilot versendet keine E-Mails; Anfragen und Bestellungen öffnen Ihr eigenes E-Mail-Programm.</li>
          <li>Lieferantendaten (Standorte, Firmen-Sammeladressen wie verkauf@ oder info@, Telefonnummern) stammen aus Impressum und Kontaktseiten der Lieferanten, jeweils mit Quellenlink. Personenbezogene Kontakte werden nicht gesammelt.</li>
          <li>Export und Löschung aller Daten unter Einstellungen.</li>
          <li>[Vollständige Datenschutzerklärung für den Mehrbenutzerbetrieb noch zu erstellen]</li>
        </ul>
      </Card>
      <Card className="space-y-2 p-4 text-sm">
        <h2 className="text-base">Nutzungshinweise</h2>
        <ul className="list-disc space-y-1 pl-5">
          <li>MaterialPilot ist kein Verkäufer und wickelt keine Bestellungen oder Zahlungen ab. Gekauft wird direkt beim Originalhändler.</li>
          <li>Keine Werberangfolge, keine Provisionen. EHG ist fester Referenzlieferant, wird aber nicht bevorzugt gerankt.</li>
          <li>
            Shop-Preise: Ein Programm (MaterialPilotBot, 2× täglich über GitHub Actions) liest öffentlich ausgewiesene Preise von
            Produktseiten ausgewählter Shops – nur, wo robots.txt und AGB dem nicht entgegenstehen, höchstens ein Abruf je 2 Sekunden,
            ohne Login. Angezeigt werden Preis, Einheit und MwSt.-Basis so, wie der Shop sie angibt, mit Zeitstempel und Link.
            Kein Live-Preis, keine Bestands- oder Lieferzeitangabe; verbindlich ist ausschließlich der Shop. Händler, die das nicht
            wünschen, werden auf Hinweis sofort ausgenommen (robots.txt-Sperre für „MaterialPilotBot“ wird automatisch beachtet).
          </li>
          <li>Demo-Werte sind synthetisch. Rechte an Händler-, Preis- und Materialdaten sowie Marken („MaterialPilot“ – Markenstatus ungeprüft) vor kommerziellem Einsatz prüfen.</li>
          <li>[AGB – noch zu erstellen]</li>
        </ul>
      </Card>
    </div>
  );
}
