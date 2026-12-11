import "@/server/server-guard";
import { openDb, type Db } from "./open";

declare global {
  var __mpDb: Db | undefined;
}

/** Einzelne DB-Verbindung je Prozess (auch über Hot-Reload hinweg). */
export function db(): Db {
  if (!globalThis.__mpDb) globalThis.__mpDb = openDb();
  return globalThis.__mpDb;
}
