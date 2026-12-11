import "@/server/server-guard";

/**
 * Feature-Flags. Pro ist im MVP nur vorbereitet: keine Logins, keine Abrechnung, keine Paywall.
 */
export function features() {
  return {
    pro: process.env.FEATURE_PRO === "true",
    researchFetch: process.env.RESEARCH_FETCH_ENABLED === "true",
  };
}
