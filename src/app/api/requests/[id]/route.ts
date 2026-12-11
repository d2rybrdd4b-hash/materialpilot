import { RequestInputSchema } from "@/domain/request";
import { deleteRequest, getRequest, latestRun, listManualOffers, listQuotes, listSuppliers, updateRequest } from "@/server/repo";
import { error, handle, json, rateLimit, readJson } from "@/server/http";
import { validateLine } from "@/domain/material/validate";

export const dynamic = "force-dynamic";
type Ctx = { params: Promise<{ id: string }> };

export function GET(_req: Request, { params }: Ctx) {
  return handle(async () => {
    const { id } = await params;
    const request = getRequest(id);
    if (!request) return error("Anfrage nicht gefunden", 404);
    return json({
      request,
      manualOffers: listManualOffers(id),
      quotes: listQuotes(id),
      suppliers: listSuppliers(),
      runs: { DEMO: latestRun(id, "DEMO"), RESEARCH: latestRun(id, "RESEARCH") },
    });
  });
}

export function PUT(req: Request, { params }: Ctx) {
  return handle(async () => {
    if (!rateLimit(req, "write", 120)) return error("Zu viele Anfragen", 429);
    const { id } = await params;
    const input = RequestInputSchema.partial().parse(await readJson(req));
    const lines = input.lines?.map(validateLine);
    if (lines?.some((l) => l.recognition === "ERROR")) return error("Mindestens eine Position ist unvollständig.", 422);
    const r = updateRequest(id, { ...input, lines });
    return r ? json(r) : error("Anfrage nicht gefunden", 404);
  });
}

export function DELETE(_req: Request, { params }: Ctx) {
  return handle(async () => {
    const { id } = await params;
    return deleteRequest(id) ? json({ ok: true }) : error("Anfrage nicht gefunden", 404);
  });
}
