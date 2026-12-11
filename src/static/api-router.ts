/**
 * Browser-Version: leitet fetch("/api/…") an dieselben Route-Handler weiter, die sonst auf dem Server laufen.
 * Validierung, Preislogik und Demo-Suchlauf sind damit identisch; nur die Datenbank liegt im Browser.
 */
import * as settings from "@/app/api/settings/route";
import * as data from "@/app/api/data/route";
import * as health from "@/app/api/health/route";
import * as requests from "@/app/api/requests/route";
import * as request from "@/app/api/requests/[id]/route";
import * as quote from "@/app/api/requests/[id]/quotes/[supplierId]/route";
import * as offers from "@/app/api/requests/[id]/offers/route";
import * as offer from "@/app/api/requests/[id]/offers/[offerId]/route";
import * as runs from "@/app/api/requests/[id]/runs/route";
import * as suppliers from "@/app/api/suppliers/route";
import * as supplierLocation from "@/app/api/suppliers/[id]/location/route";
import * as verify from "@/app/api/verify-product/route";
import { persistNow, schedulePersist } from "./browser-db";

type Handler = (req: Request, ctx: { params: Promise<Record<string, string>> }) => Response | Promise<Response>;
type RouteModule = Partial<Record<"GET" | "POST" | "PUT" | "DELETE", Handler>>;

const SEG = "([^/]+)";
const ROUTES: [RegExp, string[], RouteModule][] = [
  [/^\/api\/settings$/, [], settings as unknown as RouteModule],
  [/^\/api\/data$/, [], data as unknown as RouteModule],
  [/^\/api\/health$/, [], health as unknown as RouteModule],
  [/^\/api\/requests$/, [], requests as unknown as RouteModule],
  [new RegExp(`^/api/requests/${SEG}$`), ["id"], request as unknown as RouteModule],
  [new RegExp(`^/api/requests/${SEG}/quotes/${SEG}$`), ["id", "supplierId"], quote as unknown as RouteModule],
  [new RegExp(`^/api/requests/${SEG}/offers$`), ["id"], offers as unknown as RouteModule],
  [new RegExp(`^/api/requests/${SEG}/offers/${SEG}$`), ["id", "offerId"], offer as unknown as RouteModule],
  [new RegExp(`^/api/requests/${SEG}/runs$`), ["id"], runs as unknown as RouteModule],
  [/^\/api\/suppliers$/, [], suppliers as unknown as RouteModule],
  [new RegExp(`^/api/suppliers/${SEG}/location$`), ["id"], supplierLocation as unknown as RouteModule],
  [/^\/api\/verify-product$/, [], verify as unknown as RouteModule],
];

/** Liefert den API-Pfad (ohne basePath), falls die URL eine lokale API-Adresse ist. */
export function apiPath(input: RequestInfo | URL, base: string): string | null {
  const raw = typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
  const u = new URL(raw, window.location.href);
  if (u.origin !== window.location.origin) return null;
  let p = u.pathname;
  if (base && p.startsWith(base)) p = p.slice(base.length);
  p = p.replace(/\/$/, "");
  return p.startsWith("/api/") ? p : null;
}

export async function dispatch(path: string, req: Request): Promise<Response> {
  for (const [re, names, mod] of ROUTES) {
    const m = re.exec(path);
    if (!m) continue;
    const handler = mod[req.method as keyof RouteModule];
    if (!handler) return Response.json({ error: "Methode nicht erlaubt" }, { status: 405 });
    const params = Object.fromEntries(names.map((n, i) => [n, decodeURIComponent(m[i + 1]!)]));
    const res = await handler(req, { params: Promise.resolve(params) });
    if (req.method !== "GET") {
      schedulePersist(50);
      // Streams (Suchlauf) schreiben erst am Ende – danach nochmals sichern.
      if (res.body && res.headers.get("Content-Type")?.includes("ndjson")) {
        const [a, b] = res.body.tee();
        void (async () => {
          const r = b.getReader();
          while (!(await r.read()).done) { /* leerlesen */ }
          await persistNow();
        })();
        return new Response(a, { status: res.status, headers: res.headers });
      }
    }
    return res;
  }
  return Response.json({ error: "Nicht gefunden" }, { status: 404 });
}

let installed = false;
export function installApiShim(base: string) {
  if (installed) return;
  installed = true;
  const orig = window.fetch.bind(window);
  window.fetch = async (input: RequestInfo | URL, init?: RequestInit) => {
    const path = apiPath(input, base);
    if (!path) return orig(input, init);
    const url = new URL(path, window.location.origin);
    const req = input instanceof Request ? new Request(url, input) : new Request(url, init);
    return dispatch(path, req);
  };
}
