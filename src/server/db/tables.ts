import { sqliteTable, text, integer, primaryKey } from "drizzle-orm/sqlite-core";

// Drizzle-Tabellendefinitionen; das maßgebliche DDL steht in schema-sql.ts.
export const suppliers = sqliteTable("suppliers", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  data: text("data", { mode: "json" }).notNull(),
  isCustom: integer("is_custom", { mode: "boolean" }).notNull().default(false),
  updatedAt: text("updated_at").notNull(),
});

export const requests = sqliteTable("requests", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  dataMode: text("data_mode").notNull(),
  delivery: text("delivery", { mode: "json" }).notNull(),
  lines: text("lines", { mode: "json" }).notNull(),
  createdAt: text("created_at").notNull(),
  updatedAt: text("updated_at").notNull(),
});

export const manualOffers = sqliteTable("manual_offers", {
  id: text("id").primaryKey(),
  requestId: text("request_id").notNull(),
  lineId: text("line_id").notNull(),
  supplierId: text("supplier_id").notNull(),
  data: text("data", { mode: "json" }).notNull(),
  createdAt: text("created_at").notNull(),
  updatedAt: text("updated_at").notNull(),
});

export const supplierQuotes = sqliteTable(
  "supplier_quotes",
  {
    requestId: text("request_id").notNull(),
    supplierId: text("supplier_id").notNull(),
    data: text("data", { mode: "json" }).notNull(),
    updatedAt: text("updated_at").notNull(),
  },
  (t) => [primaryKey({ columns: [t.requestId, t.supplierId] })],
);

export const searchRuns = sqliteTable("search_runs", {
  id: text("id").primaryKey(),
  requestId: text("request_id").notNull(),
  mode: text("mode").notNull(),
  status: text("status").notNull(),
  startedAt: text("started_at").notNull(),
  finishedAt: text("finished_at"),
  results: text("results", { mode: "json" }).notNull(),
});

export const priceObservations = sqliteTable("price_observations", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  observedAt: text("observed_at").notNull(),
  supplierId: text("supplier_id").notNull(),
  source: text("source").notNull(),
  requestId: text("request_id"),
  offerId: text("offer_id"),
  gradeId: text("grade_id"),
  shape: text("shape"),
  dims: text("dims"),
  priceAmount: text("price_amount"),
  priceUnit: text("price_unit"),
  currency: text("currency"),
  taxBasis: text("tax_basis"),
  url: text("url"),
  data: text("data", { mode: "json" }).notNull(),
});

export const settings = sqliteTable("settings", {
  key: text("key").primaryKey(),
  value: text("value", { mode: "json" }).notNull(),
});

export const supplierLocations = sqliteTable("supplier_locations", {
  supplierId: text("supplier_id").primaryKey(),
  data: text("data", { mode: "json" }).notNull(),
  updatedAt: text("updated_at").notNull(),
});
