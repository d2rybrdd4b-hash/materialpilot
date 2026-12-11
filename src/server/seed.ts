import { parseLines } from "@/domain/material/parse";
import { DEFAULT_DELIVERY } from "@/domain/request";
import { createRequest } from "./repo";

/**
 * Zwei Demo-Anfragen (DEMO-Modus, ohne gespeicherte Preise – Demo-Angebote entstehen synthetisch beim Suchlauf).
 */
export function seedDemoRequests() {
  const id = () => crypto.randomUUID().slice(0, 8);
  const a = createRequest({
    name: "Pilotanfrage (Demo)", dataMode: "DEMO", delivery: DEFAULT_DELIVERY,
    lines: parseLines(["16MnCr5 rund 80, 6 m", "16MnCr5 Ø120 3 m", "GG25 Ø160 2,4 m", "42CrMo4+QT Ø30 12 m"].join("\n"), id),
  });
  // Mit Einzellängen: zeigt vollständige Demo-Preise und im Radar Lieferung vs. Abholung.
  const b = createRequest({
    name: "Beispiel mit Einzellängen (Demo)", dataMode: "DEMO", delivery: DEFAULT_DELIVERY,
    lines: parseLines(["42CrMo4+QT Ø30 4 x 3000 mm", "C45 Ø50 2 x 3000 mm"].join("\n"), id),
  });
  return [a, b];
}
