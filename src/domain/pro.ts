/**
 * Vorbereitung der späteren Pro-Version (ohne Funktion im MVP).
 * Rollen werden später serverseitig geprüft; Mandanten strikt getrennt; private Preise nie im öffentlichen Cache.
 */
export type Plan = "FREE" | "PRO";
export type Role = "ADMIN" | "BUYER" | "VIEWER";

export const PRO_FEATURES = [
  "company_account",
  "private_prices",
  "approved_supplier_api",
  "favorites",
  "saved_searches",
  "price_history",
  "notifications",
] as const;
export type ProFeature = (typeof PRO_FEATURES)[number];

export const PRO_TEST_PRICE_EUR_NET_MONTH = 59;

/** Free bleibt im Pilot voll nutzbar; Pro-Funktionen existieren noch nicht. */
export function canUse(feature: ProFeature, plan: Plan, flagEnabled: boolean): boolean {
  void feature;
  return flagEnabled && plan === "PRO";
}

export interface TenantContext {
  tenantId: string;
  userId: string;
  role: Role;
  plan: Plan;
}
