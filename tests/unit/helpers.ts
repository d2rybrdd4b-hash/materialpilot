import { OfferSchema, SupplierQuoteSchema, type Offer, type SupplierQuote } from "@/domain/offer/types";
import { parseLine } from "@/domain/material/parse";
import { confirmLine } from "@/domain/material/validate";
import { specFromLine } from "@/domain/matching/match";
import type { DemandLine } from "@/domain/material/types";

export function line(text: string, id = "L1", patch: Partial<DemandLine> = {}): DemandLine {
  const l = parseLine(text, id);
  if (!l) throw new Error("leer");
  return confirmLine({ ...l, ...patch });
}

export function offer(l: DemandLine, patch: Partial<Offer> = {}): Offer {
  return OfferSchema.parse({
    id: `${patch.supplierId ?? "s1"}-${l.id}`,
    demandLineId: l.id,
    supplierId: "s1",
    offered: specFromLine(l),
    priceAmount: "10",
    priceUnit: "M",
    taxBasis: "NET",
    saleMode: "CUT_TO_LENGTH",
    cutting: "INCLUDED",
    stockStatus: "QTY_CONFIRMED",
    source: "MANUAL",
    fetchedAt: "2026-12-11T10:00:00.000Z",
    ...patch,
  });
}

export function quote(supplierId: string, patch: Partial<SupplierQuote> = {}): SupplierQuote {
  return SupplierQuoteSchema.parse({ supplierId, deliversToDestination: "CONFIRMED", ...patch });
}
