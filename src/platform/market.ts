"use client";

import { useEffect, useMemo, useState } from "react";
import { z } from "zod";
import { asset } from "@/components/paths";
import { REAL_SUPPLIERS } from "@/server/suppliers-registry";
import { parsePriceFile, classifyOffer, type ClassifiedOffer, type PriceFile, type OfferGroup } from "@/domain/shop-prices";
import { distanceKm } from "@/domain/geo";

/**
 * Marktdaten der Plattform (nur Browser, funktioniert auch auf GitHub Pages):
 *  - public/suppliers/directory.json – geprüfte Lieferanten (Website, Standorte, Funktions-E-Mails, Telefon, Shop, Portal)
 *  - public/prices/latest.json       – automatisch gelesene öffentliche Shop-Preise
 *  - Registry (src/server/suppliers-registry.ts) – recherchierte Standorte mit Quelle
 * Alles mit Quelle; nichts wird ergänzt oder geschätzt.
 */

const SiteSchema = z.object({
  label: z.string().nullable().optional(),
  street: z.string().nullable(),
  zip: z.string(),
  city: z.string(),
  lat: z.number().nullable(),
  lon: z.number().nullable(),
  precision: z.string().nullable().optional(),
  sourceUrl: z.string().nullable().optional(),
  kind: z.string().optional(),
});
const DirSupplierSchema = z.object({
  id: z.string(),
  name: z.string(),
  type: z.enum(["DISTRIBUTOR", "PRODUCER", "SERVICE"]),
  groups: z.array(z.string()),
  website: z.string(),
  status: z.enum(["ok", "partial", "unreachable"]),
  checkedAt: z.string(),
  sites: z.array(SiteSchema),
  emails: z.array(z.object({ address: z.string(), sourceUrl: z.string() })),
  phones: z.array(z.object({ number: z.string(), sourceUrl: z.string() })),
  shopUrl: z.string().nullable(),
  portalUrl: z.string().nullable(),
  note: z.string().nullable().optional(),
});

export type SupplierType = "DISTRIBUTOR" | "PRODUCER" | "SERVICE" | "SHOP";
export const SUPPLIER_TYPE_SHORT: Record<SupplierType, string> = { DISTRIBUTOR: "Händler", PRODUCER: "Hersteller", SERVICE: "Anarbeitung", SHOP: "Online-Shop" };

export interface MarketSite {
  label: string;
  street: string | null;
  zip: string;
  city: string;
  lat: number;
  lon: number;
  exact: boolean;
  source: string | null;
}
export interface MarketSupplier {
  id: string;
  name: string;
  type: SupplierType;
  groups: OfferGroup[];
  country: string | null;
  website: string | null;
  shopUrl: string | null;
  portalUrl: string | null;
  sites: MarketSite[];
  emails: Array<{ address: string; sourceUrl: string }>;
  phones: Array<{ number: string; sourceUrl: string }>;
  priceCount: number;
  verifiedAt: string | null;
  reference: boolean;
}

export interface Origin {
  lat: number;
  lon: number;
  label: string;
}

export interface Market {
  loading: boolean;
  suppliers: MarketSupplier[];
  offers: ClassifiedOffer[];
  prices: PriceFile | null;
  directoryAt: string | null;
}

let cache: Promise<{ prices: PriceFile | null; dir: z.infer<typeof DirSupplierSchema>[]; dirAt: string | null }> | null = null;

async function loadJson(p: string): Promise<unknown> {
  try {
    const r = await fetch(asset(p), { cache: "no-cache" });
    return r.ok ? await r.json() : null;
  } catch {
    return null;
  }
}

function loadAll() {
  if (!cache) {
    cache = Promise.all([loadJson("/prices/latest.json"), loadJson("/suppliers/directory.json")]).then(([p, d]) => {
      const dirRaw = (d as { suppliers?: unknown[]; generatedAt?: string } | null) ?? null;
      const dir = (dirRaw?.suppliers ?? []).flatMap((s) => {
        const r = DirSupplierSchema.safeParse(s);
        return r.success && r.data.status !== "unreachable" ? [r.data] : [];
      });
      return { prices: parsePriceFile(p), dir, dirAt: dirRaw?.generatedAt ?? null };
    });
  }
  return cache;
}

const GROUPS: OfferGroup[] = ["STEEL", "STAINLESS", "ALUMINIUM", "CAST", "COPPER", "OTHER"];

export function buildSuppliers(prices: PriceFile | null, dir: z.infer<typeof DirSupplierSchema>[], offers: ClassifiedOffer[]): MarketSupplier[] {
  const map = new Map<string, MarketSupplier>();
  const get = (id: string, name: string): MarketSupplier => {
    let s = map.get(id);
    if (!s) {
      s = { id, name, type: "DISTRIBUTOR", groups: [], country: null, website: null, shopUrl: null, portalUrl: null, sites: [], emails: [], phones: [], priceCount: 0, verifiedAt: null, reference: id === "ehg" };
      map.set(id, s);
    }
    return s;
  };
  const addSite = (s: MarketSupplier, site: MarketSite) => {
    if (s.sites.some((x) => x.zip === site.zip && (x.street ?? "") === (site.street ?? ""))) return;
    if (s.sites.some((x) => Math.abs(x.lat - site.lat) < 0.002 && Math.abs(x.lon - site.lon) < 0.002)) return;
    s.sites.push(site);
  };
  for (const r of REAL_SUPPLIERS) {
    const s = get(r.id, r.name);
    s.type = r.type === "PRODUCER" ? "PRODUCER" : r.type === "SHOP" ? "SHOP" : "DISTRIBUTOR";
    s.country = r.country === "ZZ" ? null : r.country;
    s.website = r.url;
    s.groups = r.groups as OfferGroup[];
    for (const site of r.sites) addSite(s, { label: site.name, street: site.address?.split(",")[0] ?? null, zip: "", city: site.name, lat: site.lat, lon: site.lon, exact: false, source: site.sourceUrl });
  }
  for (const d of dir) {
    const s = get(d.id, d.name);
    s.name = d.name;
    s.type = d.type;
    s.website = d.website;
    s.shopUrl = d.shopUrl ?? s.shopUrl;
    s.portalUrl = d.portalUrl;
    s.emails = d.emails;
    s.phones = d.phones;
    s.verifiedAt = d.checkedAt;
    s.groups = [...new Set([...s.groups, ...(d.groups as OfferGroup[])])];
    for (const site of d.sites) if (site.lat !== null && site.lon !== null) addSite(s, { label: site.city, street: site.street, zip: site.zip, city: site.city, lat: site.lat, lon: site.lon, exact: site.precision === "address", source: site.sourceUrl ?? null });
  }
  for (const st of prices?.shops ?? []) {
    const s = get(st.id, st.name);
    if (!s.shopUrl && st.auto) s.shopUrl = st.base;
    const l = st.location;
    if (l && l.lat !== null && l.lon !== null) addSite(s, { label: l.city, street: l.street, zip: l.zip, city: l.city, lat: l.lat, lon: l.lon, exact: l.precision === "address", source: l.sourceUrl });
  }
  for (const o of offers) {
    const s = map.get(o.shopId);
    if (!s) continue;
    s.priceCount++;
    if (!s.groups.includes(o.group) && o.group !== "OTHER") s.groups.push(o.group);
  }
  for (const s of map.values()) s.groups.sort((a, b) => GROUPS.indexOf(a) - GROUPS.indexOf(b));
  return [...map.values()];
}

export function useMarket(): Market {
  const [state, setState] = useState<Market>({ loading: true, suppliers: [], offers: [], prices: null, directoryAt: null });
  useEffect(() => {
    let alive = true;
    void loadAll().then(({ prices, dir, dirAt }) => {
      if (!alive) return;
      const offers = (prices?.offers ?? []).map(classifyOffer);
      setState({ loading: false, suppliers: buildSuppliers(prices, dir, offers), offers, prices, directoryAt: dirAt });
    });
    return () => {
      alive = false;
    };
  }, []);
  return state;
}

/** Nächster Standort eines Lieferanten zum Lieferort. */
export function nearest(s: MarketSupplier, origin: Origin | null): { site: MarketSite | null; km: number | null } {
  if (!s.sites.length) return { site: null, km: null };
  if (!origin) return { site: s.sites[0]!, km: null };
  let best = s.sites[0]!;
  let bestKm = distanceKm(origin, best);
  for (const site of s.sites) {
    const d = distanceKm(origin, site);
    if (d < bestKm) {
      best = site;
      bestKm = d;
    }
  }
  return { site: best, km: bestKm };
}

/** Wie man an Preise kommt – nur, was tatsächlich belegt ist. */
export function priceAccess(s: MarketSupplier) {
  return {
    publicPrices: s.priceCount > 0,
    account: !!s.portalUrl || !!s.shopUrl,
    request: s.emails.length > 0 || s.phones.length > 0 || !!s.website,
  };
}

export function useSortedSuppliers(market: Market, origin: Origin | null) {
  return useMemo(
    () =>
      market.suppliers
        .map((s) => ({ s, ...nearest(s, origin) }))
        .sort((a, b) => (a.km ?? Infinity) - (b.km ?? Infinity) || b.s.priceCount - a.s.priceCount || a.s.name.localeCompare(b.s.name)),
    [market.suppliers, origin],
  );
}
