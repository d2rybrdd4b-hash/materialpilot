import { deleteManualOffer } from "@/server/repo";
import { error, handle, json } from "@/server/http";

export const dynamic = "force-dynamic";
type Ctx = { params: Promise<{ id: string; offerId: string }> };

export function DELETE(_req: Request, { params }: Ctx) {
  return handle(async () => {
    const { id, offerId } = await params;
    return deleteManualOffer(id, offerId) ? json({ ok: true }) : error("Angebot nicht gefunden", 404);
  });
}
