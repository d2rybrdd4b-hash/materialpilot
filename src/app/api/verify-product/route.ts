import { z } from "zod";
import { verifyProductUrl } from "@/server/adapters/registry";
import { getSupplier } from "@/server/repo";
import { error, handle, json, rateLimit, readJson } from "@/server/http";

export const dynamic = "force-dynamic";

const Body = z.object({ supplierId: z.string().min(1), url: z.string().url().max(500) });

/** Optionaler Produktlink-Abruf – nur für freigegebene Händler im Recherchemodus (Standard: aus). */
export function POST(req: Request) {
  return handle(async () => {
    if (!rateLimit(req, "verify", 10)) return error("Zu viele Abrufe – bitte warten.", 429);
    const b = Body.parse(await readJson(req));
    const s = getSupplier(b.supplierId);
    if (!s) return error("Lieferant unbekannt", 404);
    return json(await verifyProductUrl(s, b.url, { signal: req.signal, runId: "verify", mode: "RESEARCH", now: () => new Date() }));
  });
}
