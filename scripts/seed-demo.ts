/**
 * Legt die Pilot-Anfrage (4 Positionen aus dem Briefing) als DEMO-Vergleich an.
 * Es werden KEINE Preise gespeichert – Demo-Angebote entstehen synthetisch beim Suchlauf.
 */
import "./load-env";
import { randomUUID } from "node:crypto";
import { openDb } from "../src/server/db/open";
import { requests } from "../src/server/db/tables";
import { parseLines } from "../src/domain/material/parse";
import { DEFAULT_DELIVERY } from "../src/domain/request";

const db = openDb();
const lines = parseLines(
  ["16MnCr5 rund 80, 6 m", "16MnCr5 Ø120 3 m", "GG25 Ø160 2,4 m", "42CrMo4+QT Ø30 12 m"].join("\n"),
  () => randomUUID().slice(0, 8),
);
const id = randomUUID();
const ts = new Date().toISOString();
db.insert(requests).values({ id, name: "Pilotanfrage (Demo)", dataMode: "DEMO", delivery: DEFAULT_DELIVERY, lines, createdAt: ts, updatedAt: ts }).run();
console.log(`Demo-Anfrage angelegt: /vergleiche/${id}`);

// Zweites Beispiel mit Einzellängen: zeigt vollständige Demo-Preise und im Radar Lieferung vs. Abholung.
const lines2 = parseLines(["42CrMo4+QT Ø30 4 x 3000 mm", "C45 Ø50 2 x 3000 mm"].join("\n"), () => randomUUID().slice(0, 8));
const id2 = randomUUID();
db.insert(requests).values({ id: id2, name: "Beispiel mit Einzellängen (Demo)", dataMode: "DEMO", delivery: DEFAULT_DELIVERY, lines: lines2, createdAt: ts, updatedAt: ts }).run();
console.log(`Demo-Anfrage angelegt: /vergleiche/${id2}`);
db.$client.close();
