import "server-only";
import { NextResponse } from "next/server";
import { ZodError } from "zod";

/** Einfaches In-Memory-Rate-Limit je Client und Bereich (lokaler Einzelbetrieb). */
const buckets = new Map<string, { tokens: number; at: number }>();
export function rateLimit(req: Request, scope: string, perMinute: number): boolean {
  const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "local";
  const key = `${scope}|${ip}`;
  const nowMs = Date.now();
  const b = buckets.get(key) ?? { tokens: perMinute, at: nowMs };
  b.tokens = Math.min(perMinute, b.tokens + ((nowMs - b.at) / 60000) * perMinute);
  b.at = nowMs;
  if (b.tokens < 1) {
    buckets.set(key, b);
    return false;
  }
  b.tokens -= 1;
  buckets.set(key, b);
  return true;
}

export function json(data: unknown, status = 200) {
  return NextResponse.json(data, { status, headers: { "Cache-Control": "no-store" } });
}

export function error(message: string, status = 400, details?: unknown) {
  return json({ error: message, details }, status);
}

export async function readJson(req: Request, maxBytes = 1_000_000): Promise<unknown> {
  const len = Number(req.headers.get("content-length") ?? 0);
  if (len > maxBytes) throw new HttpError(413, "Anfrage zu groß");
  const text = await req.text();
  if (text.length > maxBytes) throw new HttpError(413, "Anfrage zu groß");
  try {
    return JSON.parse(text);
  } catch {
    throw new HttpError(400, "Ungültiges JSON");
  }
}

export class HttpError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

export function handle(fn: () => Promise<Response> | Response): Promise<Response> {
  return Promise.resolve()
    .then(fn)
    .catch((e: unknown) => {
      if (e instanceof HttpError) return error(e.message, e.status);
      if (e instanceof ZodError) return error("Eingabe ungültig", 422, e.issues.slice(0, 10).map((i) => ({ path: i.path.join("."), message: i.message })));
      console.error("[api]", e instanceof Error ? e.message : e);
      return error("Interner Fehler", 500);
    });
}
