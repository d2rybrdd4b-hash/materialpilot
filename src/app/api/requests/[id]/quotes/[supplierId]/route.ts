import { SupplierQuoteSchema } from "@/domain/offer/types";
import { getRequest, getSupplier, upsertQuote } from "@/server/repo";
import { error, handle, json, rateLimit, readJson } from "@/server/http";

export const dynamic = "force-dynamic";
type Ctx = { params: Promise<{ id: string; supplierId: string }> };

export function PUT(req: Request, { params }: Ctx) {
  return handle(async () => {
    if (!rateLimit(req, "write", 120)) return error("Zu viele Anfragen", 429);
    const { id, supplierId } = await params;
    if (!getRequest(id)) return error("Anfrage nicht gefunden", 404);
    const s = getSupplier(supplierId);
    if (!s || s.isDemo) return error("Lieferant unbekannt oder Demo-Lieferant", 422);
    const q = SupplierQuoteSchema.parse({ ...(await readJson(req) as object), supplierId });
    return json(upsertQuote(id, q));
  });
}
