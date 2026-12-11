/**
 * Legt die lokale SQLite-Datenbank an bzw. migriert sie und synchronisiert die Lieferanten-Registry.
 * MP_RESET_DB=1 löscht die Datenbankdatei vorher (nur für Tests).
 */
import "./load-env";
import fs from "node:fs";
import { dbPath, openDb, SCHEMA_VERSION } from "../src/server/db/open";
import { suppliers } from "../src/server/db/tables";

const file = dbPath();
if (process.env.MP_RESET_DB === "1") {
  for (const f of [file, `${file}-wal`, `${file}-shm`]) fs.rmSync(f, { force: true });
  console.log(`Datenbank zurückgesetzt: ${file}`);
}
const db = openDb(file);
const count = db.select().from(suppliers).all().length;
console.log(`Datenbank bereit: ${file} (Schema v${SCHEMA_VERSION}, ${count} Lieferanten in der Registry)`);
db.$client.close();
