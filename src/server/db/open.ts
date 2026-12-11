import Database from "better-sqlite3";
import { drizzle } from "drizzle-orm/better-sqlite3";
import fs from "node:fs";
import path from "node:path";
import * as tables from "./tables";
import { ALL_REGISTRY } from "../suppliers-registry";
import { SCHEMA_SQL } from "./schema-sql";

import { SCHEMA_VERSION } from "./schema-version";
export { SCHEMA_VERSION };

export function dbPath(): string {
  return path.resolve(/* turbopackIgnore: true */ process.cwd(), process.env.DATABASE_PATH || "data/materialpilot.sqlite");
}

export function openDb(file = dbPath()) {
  if (file !== ":memory:") fs.mkdirSync(path.dirname(file), { recursive: true });
  const sqlite = new Database(file);
  sqlite.pragma("journal_mode = WAL");
  sqlite.pragma("foreign_keys = ON");
  migrate(sqlite);
  return drizzle(sqlite, { schema: tables });
}
export type Db = ReturnType<typeof openDb>;

export function migrate(sqlite: Database.Database) {
  sqlite.exec(SCHEMA_SQL);
  sqlite.prepare("INSERT INTO schema_meta(key, value) VALUES ('version', ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value").run(SCHEMA_VERSION);
  syncRegistry(sqlite);
}

/** Registry-Einträge anlegen/aktualisieren; nutzerangelegte Lieferanten bleiben unberührt. */
export function syncRegistry(sqlite: Database.Database) {
  const now = new Date().toISOString();
  const stmt = sqlite.prepare(
    `INSERT INTO suppliers(id, name, data, is_custom, updated_at) VALUES (@id, @name, @data, 0, @now)
     ON CONFLICT(id) DO UPDATE SET name = excluded.name, data = excluded.data, updated_at = excluded.updated_at WHERE suppliers.is_custom = 0`,
  );
  const tx = sqlite.transaction(() => {
    for (const s of ALL_REGISTRY) stmt.run({ id: s.id, name: s.name, data: JSON.stringify(s), now });
  });
  tx();
}
