import { z } from "zod";
import { createCustomSupplier, listSuppliers } from "@/server/repo";
import { error, handle, json, rateLimit, readJson } from "@/server/http";
import { safeExternalUrl } from "@/domain/links";

export const dynamic = "force-dynamic";

export function GET() {
  return handle(() => json(listSuppliers()));
}

const Body = z.object({
  name: z.string().trim().min(2).max(80),
  country: z.string().trim().length(2).toUpperCase(),
  url: z.string().trim().max(300).nullable().optional(),
});

export function POST(req: Request) {
  return handle(async () => {
    if (!rateLimit(req, "write", 60)) return error("Zu viele Anfragen", 429);
    const b = Body.parse(await readJson(req));
    const url = b.url ? safeExternalUrl(b.url) : null;
    if (b.url && !url) return error("Shop-URL ungültig (nur https)", 422);
    return json(createCustomSupplier({ name: b.name, country: b.country, url: url?.href ?? null }), 201);
  });
}
