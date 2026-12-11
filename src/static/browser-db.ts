/**
 * Browser-Version: SQLite (sql.js/WASM) mit demselben Schema und derselben Registry wie die Server-Version.
 * Gespeichert wird die Datenbankdatei in IndexedDB dieses Browsers – nichts verlässt das Gerät.
 */
import initSqlJs, { type Database } from "sql.js";
import { drizzle } from "drizzle-orm/sql-js";
import * as tables from "@/server/db/tables";
import { SCHEMA_SQL } from "@/server/db/schema-sql";
import { ALL_REGISTRY } from "@/server/suppliers-registry";
import { SCHEMA_VERSION } from "@/server/db/schema-version";

const IDB_NAME = "materialpilot";
const IDB_STORE = "db";
const IDB_KEY = "sqlite";

function idb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const r = indexedDB.open(IDB_NAME, 1);
    r.onupgradeneeded = () => r.result.createObjectStore(IDB_STORE);
    r.onsuccess = () => resolve(r.result);
    r.onerror = () => reject(r.error);
  });
}
async function idbGet(): Promise<Uint8Array | null> {
  const d = await idb();
  return new Promise((resolve, reject) => {
    const r = d.transaction(IDB_STORE).objectStore(IDB_STORE).get(IDB_KEY);
    r.onsuccess = () => resolve((r.result as Uint8Array | undefined) ?? null);
    r.onerror = () => reject(r.error);
  });
}
async function idbPut(bytes: Uint8Array | null): Promise<void> {
  const d = await idb();
  return new Promise((resolve, reject) => {
    const tx = d.transaction(IDB_STORE, "readwrite");
    if (bytes) tx.objectStore(IDB_STORE).put(bytes, IDB_KEY);
    else tx.objectStore(IDB_STORE).delete(IDB_KEY);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

function migrate(sqlite: Database) {
  sqlite.exec("PRAGMA foreign_keys = ON;");
  sqlite.exec(SCHEMA_SQL);
  sqlite.run("INSERT INTO schema_meta(key, value) VALUES ('version', ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value", [SCHEMA_VERSION]);
  const now = new Date().toISOString();
  const stmt = sqlite.prepare(
    `INSERT INTO suppliers(id, name, data, is_custom, updated_at) VALUES (?, ?, ?, 0, ?)
     ON CONFLICT(id) DO UPDATE SET name = excluded.name, data = excluded.data, updated_at = excluded.updated_at WHERE suppliers.is_custom = 0`,
  );
  sqlite.exec("BEGIN");
  for (const s of ALL_REGISTRY) stmt.run([s.id, s.name, JSON.stringify(s), now]);
  sqlite.exec("COMMIT");
  stmt.free();
}

function create(sqlite: Database) {
  return drizzle(sqlite, { schema: tables });
}
type BrowserDb = ReturnType<typeof create>;

declare global {
  var __mpBrowserDb: unknown;
  var __mpSqlite: Database | undefined;
}

let ready: Promise<{ fresh: boolean }> | null = null;

/** Lädt WASM + gespeicherte Datenbank. Mehrfachaufrufe teilen sich dieselbe Initialisierung. */
export function initBrowserDb(): Promise<{ fresh: boolean }> {
  ready ??= (async () => {
    const base = process.env.NEXT_PUBLIC_BASE_PATH ?? "";
    const SQL = await initSqlJs({ locateFile: () => `${base}/sqljs/sql-wasm.wasm` });
    let saved: Uint8Array | null = null;
    try {
      saved = await idbGet();
    } catch {
      /* IndexedDB gesperrt (z. B. privater Modus) – dann nur flüchtig */
    }
    const sqlite = new SQL.Database(saved ?? undefined);
    migrate(sqlite);
    globalThis.__mpSqlite = sqlite;
    globalThis.__mpBrowserDb = create(sqlite);
    return { fresh: !saved };
  })();
  return ready;
}

export function browserDb(): BrowserDb {
  if (!globalThis.__mpBrowserDb) throw new Error("Browser-Datenbank noch nicht geladen");
  return globalThis.__mpBrowserDb as BrowserDb;
}

let timer: ReturnType<typeof setTimeout> | null = null;
/** Schreibt die Datenbank (entprellt) nach IndexedDB. */
export function schedulePersist(delayMs = 300) {
  if (timer) clearTimeout(timer);
  timer = setTimeout(() => void persistNow(), delayMs);
}
export async function persistNow() {
  timer = null;
  if (!globalThis.__mpSqlite) return;
  try {
    const bytes = globalThis.__mpSqlite.export();
    globalThis.__mpSqlite.exec("PRAGMA foreign_keys = ON;"); // export() setzt Pragmas zurück
    await idbPut(bytes);
  } catch {
    /* Speichern nicht möglich – Daten bleiben bis zum Schließen des Tabs erhalten */
  }
}
