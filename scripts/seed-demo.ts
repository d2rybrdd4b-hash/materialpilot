/**
 * Legt zwei DEMO-Vergleiche an (Pilotanfrage aus dem Briefing + Beispiel mit Einzellängen).
 * Es werden KEINE Preise gespeichert – Demo-Angebote entstehen synthetisch beim Suchlauf.
 */
import "./load-env";
import { seedDemoRequests } from "../src/server/seed";

for (const r of seedDemoRequests()) console.log(`Demo-Anfrage angelegt: /vergleiche/${r.id}`);
