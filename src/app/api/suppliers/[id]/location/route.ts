import { z } from "zod";
import { setSupplierLocation } from "@/server/repo";
import { error, handle, json, rateLimit, readJson } from "@/server/http";

export const dynamic = "force-dynamic";

const Body = z.object({
  lat: z.number().min(-90).max(90),
  lon: z.number().min(-180).max(180),
  label: z.string().trim().max(120).default(""),
});

/** Standort eines Händlers setzen (immer Quelle „vom Nutzer eingetragen“). */
export function PUT(req: Request, ctx: { params: Promise<{ id: string }> }) {
  return handle(async () => {
    if (!rateLimit(req, "write", 60)) return error("Zu viele Anfragen", 429);
    const { id } = await ctx.params;
    const b = Body.parse(await readJson(req));
    const s = setSupplierLocation(id, { ...b, source: "USER" });
    return s ? json(s) : error("Lieferant nicht gefunden", 404);
  });
}

/** Eigenen Standort entfernen (Demo-Händler fallen auf den fiktiven Standort zurück). */
export function DELETE(req: Request, ctx: { params: Promise<{ id: string }> }) {
  return handle(async () => {
    if (!rateLimit(req, "write", 60)) return error("Zu viele Anfragen", 429);
    const { id } = await ctx.params;
    const s = setSupplierLocation(id, null);
    return s ? json(s) : error("Lieferant nicht gefunden", 404);
  });
}
