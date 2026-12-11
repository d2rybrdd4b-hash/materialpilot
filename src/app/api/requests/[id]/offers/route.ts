import { randomUUID } from "node:crypto";
import { z } from "zod";
import { OfferSchema } from "@/domain/offer/types";
import { offersFromCsv } from "@/domain/csv";
import { safeExternalUrl } from "@/domain/links";
import { getRequest, listSuppliers, upsertManualOffer } from "@/server/repo";
import { error, handle, json, rateLimit, readJson } from "@/server/http";

export const dynamic = "force-dynamic";
type Ctx = { params: Promise<{ id: string }> };

const Body = z.union([z.object({ offer: OfferSchema }), z.object({ csv: z.string().max(500_000) })]);

export function POST(req: Request, { params }: Ctx) {
  return handle(async () => {
    if (!rateLimit(req, "write", 120)) return error("Zu viele Anfragen", 429);
    const { id } = await params;
    const request = getRequest(id);
    if (!request) return error("Anfrage nicht gefunden", 404);
    const body = Body.parse(await readJson(req, 600_000));
    const suppliers = listSuppliers().filter((s) => !s.isDemo);
    if ("offer" in body) {
      const o = body.offer;
      if (!request.lines.some((l) => l.id === o.demandLineId)) return error("Position gehört nicht zu dieser Anfrage", 422);
      if (!suppliers.some((s) => s.id === o.supplierId)) return error("Lieferant unbekannt oder Demo-Lieferant", 422);
      if (o.url && !safeExternalUrl(o.url)) return error("Link ungültig: nur https-Adressen ohne Zugangsdaten", 422);
      return json(upsertManualOffer(id, { ...o, id: o.id || randomUUID(), source: "MANUAL", verification: "VERIFIED_BY_USER" }), 201);
    }
    const resolve = (s: string) => {
      const k = s.trim().toLowerCase();
      return suppliers.find((x) => x.id === k || x.name.toLowerCase() === k)?.id ?? null;
    };
    const res = offersFromCsv(body.csv, request.lines, resolve, () => randomUUID(), new Date().toISOString());
    const saved = res.offers.map((o) => upsertManualOffer(id, o));
    return json({ imported: saved.length, errors: res.errors });
  });
}
