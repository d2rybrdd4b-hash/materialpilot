import https from "node:https";
import dns from "node:dns";
import net from "node:net";
import type { LookupFunction } from "node:net";
import { AdapterError } from "../adapters/types";

/**
 * SSRF-geschützter Abruf öffentlicher Händlerseiten.
 * - nur https, nur Hosts aus der Allowlist (geprüfte Händler)
 * - DNS-Auflösung wird beim Verbindungsaufbau geprüft (keine privaten/lokalen IPs, Schutz vor DNS-Rebinding)
 * - Redirects werden einzeln erneut geprüft (max. 3)
 * - Zeit- und Größenlimit, nur Text/HTML/JSON
 */

export function isPrivateAddress(ip: string): boolean {
  if (net.isIPv4(ip)) {
    const [a, b] = ip.split(".").map(Number) as [number, number];
    return (
      a === 0 || a === 10 || a === 127 || (a === 100 && b >= 64 && b <= 127) || (a === 169 && b === 254) ||
      (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168) || (a === 192 && b === 0) ||
      (a === 198 && (b === 18 || b === 19)) || a >= 224
    );
  }
  if (net.isIPv6(ip)) {
    const l = ip.toLowerCase();
    if (l === "::" || l === "::1") return true;
    if (l.startsWith("::ffff:")) return isPrivateAddress(l.slice(7));
    return /^(fc|fd|fe8|fe9|fea|feb|ff)/.test(l) || l.startsWith("64:ff9b:") || l.startsWith("2001:db8");
  }
  return true;
}

export function hostAllowed(host: string, allowHosts: string[]): boolean {
  const h = host.toLowerCase().replace(/\.$/, "");
  return allowHosts.some((a) => h === a || h.endsWith(`.${a}`));
}

export function validateTarget(raw: string, allowHosts: string[]): URL {
  let u: URL;
  try {
    u = new URL(raw);
  } catch {
    throw new AdapterError("BLOCKED", "Ungültige URL");
  }
  if (u.protocol !== "https:") throw new AdapterError("BLOCKED", "Nur https erlaubt");
  if (u.username || u.password) throw new AdapterError("BLOCKED", "Zugangsdaten in URL nicht erlaubt");
  if (u.port && u.port !== "443") throw new AdapterError("BLOCKED", "Abweichender Port nicht erlaubt");
  if (net.isIP(u.hostname.replace(/^\[|\]$/g, ""))) throw new AdapterError("BLOCKED", "IP-Adressen nicht erlaubt");
  if (!hostAllowed(u.hostname, allowHosts)) throw new AdapterError("BLOCKED", `Host ${u.hostname} nicht in der Händler-Allowlist`);
  return u;
}

export function guardedLookup(base: typeof dns.lookup = dns.lookup): LookupFunction {
  return ((hostname: string, options: dns.LookupOptions, cb: (err: NodeJS.ErrnoException | null, address: string | dns.LookupAddress[], family?: number) => void) => {
    base(hostname, { ...options, all: true }, (err, addresses) => {
      if (err) return cb(err, "", 4);
      const list = addresses as unknown as dns.LookupAddress[];
      const bad = list.find((a) => isPrivateAddress(a.address));
      if (bad || list.length === 0) return cb(Object.assign(new Error(`Blockierte Zieladresse für ${hostname}`), { code: "EBLOCKED" }), "", 4);
      if (options.all) return cb(null, list);
      cb(null, list[0]!.address, list[0]!.family);
    });
  }) as LookupFunction;
}

export interface SafeFetchOptions {
  allowHosts: string[];
  timeoutMs?: number;
  maxBytes?: number;
  maxRedirects?: number;
  signal?: AbortSignal;
  userAgent?: string;
}

export interface SafeFetchResult {
  url: string;
  status: number;
  contentType: string;
  body: string;
}

export async function safeFetch(rawUrl: string, opts: SafeFetchOptions): Promise<SafeFetchResult> {
  const maxRedirects = opts.maxRedirects ?? 3;
  let current = validateTarget(rawUrl, opts.allowHosts);
  for (let i = 0; i <= maxRedirects; i++) {
    const res = await requestOnce(current, opts);
    if (res.status >= 300 && res.status < 400 && res.location) {
      current = validateTarget(new URL(res.location, current).toString(), opts.allowHosts);
      continue;
    }
    if (res.status === 401 || res.status === 403) throw new AdapterError(res.status === 401 ? "LOGIN_REQUIRED" : "BLOCKED", `HTTP ${res.status}`);
    if (res.status === 429) throw new AdapterError("BLOCKED", "Rate-Limit des Händlers – Abruf ausgesetzt");
    if (res.status >= 500) throw new AdapterError("NETWORK_ERROR", `HTTP ${res.status}`);
    if (res.status >= 400) throw new AdapterError("NO_MATCH", `HTTP ${res.status}`);
    return { url: current.toString(), status: res.status, contentType: res.contentType, body: res.body };
  }
  throw new AdapterError("BLOCKED", "Zu viele Weiterleitungen");
}

function requestOnce(u: URL, opts: SafeFetchOptions): Promise<{ status: number; location?: string; contentType: string; body: string }> {
  const maxBytes = opts.maxBytes ?? 2_000_000;
  return new Promise((resolve, reject) => {
    const req = https.get(
      u,
      {
        lookup: guardedLookup(),
        timeout: opts.timeoutMs ?? 10_000,
        signal: opts.signal,
        headers: { "User-Agent": opts.userAgent ?? "MaterialPilot-MVP (Preisvergleich; respektiert robots/Rate-Limits)", Accept: "text/html,application/json;q=0.9" },
      },
      (res) => {
        const status = res.statusCode ?? 0;
        const contentType = String(res.headers["content-type"] ?? "");
        if (status >= 300 && status < 400) {
          res.resume();
          return resolve({ status, location: res.headers.location, contentType, body: "" });
        }
        if (status < 300 && !/text\/html|application\/(ld\+)?json|text\/plain/.test(contentType)) {
          res.destroy();
          return reject(new AdapterError("PARSER_ERROR", `Unerwarteter Inhaltstyp ${contentType}`));
        }
        let size = 0;
        const chunks: Buffer[] = [];
        res.on("data", (c: Buffer) => {
          size += c.length;
          if (size > maxBytes) {
            res.destroy();
            reject(new AdapterError("PARSER_ERROR", "Antwort zu groß"));
          } else chunks.push(c);
        });
        res.on("end", () => resolve({ status, contentType, body: Buffer.concat(chunks).toString("utf8") }));
        res.on("error", (e) => reject(new AdapterError("NETWORK_ERROR", e.message)));
      },
    );
    req.on("timeout", () => req.destroy(new AdapterError("TIMEOUT", "Zeitüberschreitung")));
    req.on("error", (e) => reject(e instanceof AdapterError ? e : new AdapterError((e as NodeJS.ErrnoException).code === "EBLOCKED" ? "BLOCKED" : "NETWORK_ERROR", e.message)));
  });
}
