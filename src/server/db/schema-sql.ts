// Maßgebliches DDL (als String eingebettet, damit es im Next.js-Bundle verfügbar ist).
export const SCHEMA_SQL = String.raw`
-- MaterialPilot SQLite-Schema, Version 1
-- Für PostgreSQL: TEXT-JSON-Spalten → JSONB, INTEGER PRIMARY KEY AUTOINCREMENT → BIGSERIAL (siehe docs/ARCHITECTURE.md)
CREATE TABLE IF NOT EXISTS schema_meta (key TEXT PRIMARY KEY, value TEXT NOT NULL);

CREATE TABLE IF NOT EXISTS suppliers (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  data TEXT NOT NULL,
  is_custom INTEGER NOT NULL DEFAULT 0,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS requests (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  data_mode TEXT NOT NULL DEFAULT 'DEMO',
  delivery TEXT NOT NULL,
  lines TEXT NOT NULL,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS manual_offers (
  id TEXT PRIMARY KEY,
  request_id TEXT NOT NULL REFERENCES requests(id) ON DELETE CASCADE,
  line_id TEXT NOT NULL,
  supplier_id TEXT NOT NULL,
  data TEXT NOT NULL,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_manual_offers_request ON manual_offers(request_id);

CREATE TABLE IF NOT EXISTS supplier_quotes (
  request_id TEXT NOT NULL REFERENCES requests(id) ON DELETE CASCADE,
  supplier_id TEXT NOT NULL,
  data TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  PRIMARY KEY (request_id, supplier_id)
);

CREATE TABLE IF NOT EXISTS search_runs (
  id TEXT PRIMARY KEY,
  request_id TEXT NOT NULL REFERENCES requests(id) ON DELETE CASCADE,
  mode TEXT NOT NULL,
  status TEXT NOT NULL,
  started_at TEXT NOT NULL,
  finished_at TEXT,
  results TEXT NOT NULL DEFAULT '[]'
);
CREATE INDEX IF NOT EXISTS idx_search_runs_request ON search_runs(request_id);

-- Append-only: historische Preisbeobachtungen mit Quelle (keine Demo-Werte)
CREATE TABLE IF NOT EXISTS price_observations (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  observed_at TEXT NOT NULL,
  supplier_id TEXT NOT NULL,
  source TEXT NOT NULL,
  request_id TEXT,
  offer_id TEXT,
  grade_id TEXT,
  shape TEXT,
  dims TEXT,
  price_amount TEXT,
  price_unit TEXT,
  currency TEXT,
  tax_basis TEXT,
  url TEXT,
  data TEXT NOT NULL
);
CREATE TRIGGER IF NOT EXISTS price_observations_no_update BEFORE UPDATE ON price_observations
BEGIN SELECT RAISE(ABORT, 'price_observations ist append-only'); END;

CREATE TABLE IF NOT EXISTS settings (key TEXT PRIMARY KEY, value TEXT NOT NULL);

-- Vom Nutzer eingetragene Händlerstandorte (getrennt von der Registry, damit Synchronisierung sie nicht überschreibt).
CREATE TABLE IF NOT EXISTS supplier_locations (
  supplier_id TEXT PRIMARY KEY,
  data TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
`;
