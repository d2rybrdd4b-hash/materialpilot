import { D, type Dec } from "@/domain/money";
import { gradeById } from "@/domain/material/catalog";
import { demandMeasures } from "@/domain/material/validate";
import type { DemandLine } from "@/domain/material/types";
import { specFromLine } from "@/domain/matching/match";
import { OfferSchema, SupplierQuoteSchema, type Offer, type SupplierQuote } from "@/domain/offer/types";

/**
 * SYNTHETISCHE Demo-Daten. Fiktive Händler, berechnete Fantasiepreise.
 * Diese Werte sind KEINE Händlerpreise und dürfen nie als solche angezeigt werden.
 */

function hash01(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return ((h >>> 0) % 10000) / 10000;
}

const ALLOY = new Set(["16MnCr5", "16MnCrS5", "42CrMo4", "42CrMoS4"]);
function baseEurPerKg(line: DemandLine): number {
  const g = gradeById(line.gradeId);
  if (!g) return 2;
  if (g.group === "STAINLESS") return 6.4;
  if (g.group === "ALUMINIUM") return 7.2;
  if (g.group === "CAST") return 3.1;
  return ALLOY.has(g.id) ? 2.35 : 1.85;
}

export interface DemoBehaviour {
  delayMs: number;
  outcome?: "LOGIN_REQUIRED" | "HANG";
  offers: (line: DemandLine, fetchedAt: string) => Offer | null;
  quote: SupplierQuote;
}

function synth(supplierId: string, line: DemandLine, factor: number): Dec {
  const v = baseEurPerKg(line) * factor * (0.9 + hash01(`${supplierId}|${line.gradeId}|${line.shape}|${JSON.stringify(line.dims)}`) * 0.25);
  return new D(v).toDecimalPlaces(3);
}

function base(supplierId: string, line: DemandLine, fetchedAt: string, patch: Partial<Offer>): Offer {
  return OfferSchema.parse({
    id: `demo-${supplierId}-${line.id}`,
    demandLineId: line.id,
    supplierId,
    sku: null,
    originalTitle: `${gradeById(line.gradeId)?.name ?? "Material"} – Demo-Artikel (fiktiv)`,
    url: null,
    urlQuality: null,
    offered: specFromLine(line),
    source: "DEMO",
    verification: "SYNTHETIC",
    fetchedAt,
    evidence: "Synthetischer Demo-Datensatz – kein Händlerpreis.",
    ...patch,
  });
}

const demoQuote = (supplierId: string, patch: Partial<SupplierQuote>) =>
  SupplierQuoteSchema.parse({ supplierId, source: "DEMO", note: "Synthetische Demo-Konditionen", ...patch });

export const DEMO_BEHAVIOUR: Record<string, DemoBehaviour> = {
  "demo-nord": {
    delayMs: 350,
    quote: demoQuote("demo-nord", {
      pickup: "NO",
      freight: [{ label: "Versand (Demo-Tarif)", status: "CONFIRMED", amount: "89.00", source: "Demo-Fixture", tariffDate: "2026-12-01" }],
      deliversToDestination: "CONFIRMED",
    }),
    offers: (line, fetchedAt) => {
      const g = gradeById(line.gradeId);
      if (!g || g.group === "CAST") return null;
      const m = demandMeasures(line);
      const eurPerKg = synth("demo-nord", line, 1.05);
      const isPlate = line.shape === "PLATE";
      const offered = specFromLine(line);
      // Demonstriert eine Nicht-Austauschbarkeit: S-Variante statt geforderter Güte
      if (line.gradeId === "16MnCr5" && (line.dims.d ?? 0) >= 100) offered.gradeId = "16MnCrS5";
      return base("demo-nord", line, fetchedAt, {
        offered,
        priceAmount: isPlate || !m.kgPerM ? eurPerKg.toString() : eurPerKg.times(m.kgPerM).toDecimalPlaces(2).toString(),
        priceUnit: isPlate || !m.kgPerM ? "KG" : "M",
        taxBasis: "NET",
        saleMode: isPlate ? "PIECE" : "CUT_TO_LENGTH",
        barLengthMm: isPlate ? null : 6000,
        cutting: "INCLUDED",
        stockStatus: "QTY_CONFIRMED",
        shipReadiness: "versandbereit in 2 Werktagen (Demo)",
        leadTimeDays: 3,
      });
    },
  },
  "demo-alpen": {
    delayMs: 700,
    quote: demoQuote("demo-alpen", {
      pickup: "CONFIRMED", deliversToDestination: "UNCONFIRMED" }),
    offers: (line, fetchedAt) => {
      const g = gradeById(line.gradeId);
      if (!g || (g.group !== "STEEL" && g.group !== "STAINLESS") || line.shape === "PLATE") return null;
      const offered = specFromLine(line);
      if (line.condition) offered.condition = null; // Lieferzustand nicht bestätigt
      return base("demo-alpen", line, fetchedAt, {
        offered,
        priceAmount: synth("demo-alpen", line, 0.92).toString(),
        priceUnit: "KG",
        taxBasis: "NET",
        saleMode: "WHOLE_BAR",
        barLengthMm: 6000,
        cutting: "NONE",
        stockStatus: "IN_STOCK_UNCONFIRMED",
        shipReadiness: "ab Lager (Demo)",
      });
    },
  },
  "demo-ocel": {
    delayMs: 1100,
    quote: demoQuote("demo-ocel", {
      freight: [{ label: "Spedition (Schätzung)", status: "SCENARIO", amount: "140.00", source: "Demo-Szenario, kein Händlertarif", tariffDate: null }],
      deliversToDestination: "CONFIRMED",
    }),
    offers: (line, fetchedAt) => {
      const g = gradeById(line.gradeId);
      if (!g || (g.group !== "STEEL" && g.group !== "CAST") || line.shape === "PLATE") return null;
      const gross = synth("demo-ocel", line, 0.95 * 1.21);
      if (g.group === "CAST") {
        return base("demo-ocel", line, fetchedAt, {
          priceAmount: gross.times(25).toDecimalPlaces(2).toString(),
          priceUnit: "KG",
          currency: "CZK",
          taxBasis: "GROSS",
          vatRatePercent: "21",
          saleMode: "CUT_TO_LENGTH",
          cutting: "PER_CUT",
          cutCostPerCut: "3.50",
          stockStatus: "ORDERABLE",
          notes: "Preis in CZK ohne hinterlegten Kurs (Demo für gesperrte Umrechnung).",
        });
      }
      return base("demo-ocel", line, fetchedAt, {
        priceAmount: gross.toString(),
        priceUnit: "KG",
        taxBasis: "GROSS",
        vatRatePercent: "21",
        saleMode: "CUT_TO_LENGTH",
        cutting: "PER_CUT",
        cutCostPerCut: "3.50",
        stockStatus: hash01(line.id) > 0.5 ? "PARTIAL" : "QTY_CONFIRMED",
        leadTimeDays: 6,
      });
    },
  },
  "demo-guss": {
    delayMs: 500,
    quote: demoQuote("demo-guss", {
      pickup: "CONFIRMED",
      freight: [{ label: "Paket/Spedition (Demo-Tarif)", status: "CONFIRMED", amount: "65.00", source: "Demo-Fixture", tariffDate: "2026-12-01" }],
      minOrderValue: "150.00",
      minOrderSurcharge: "20.00",
      deliversToDestination: "CONFIRMED",
    }),
    offers: (line, fetchedAt) => {
      const g = gradeById(line.gradeId);
      if (!g || g.group !== "CAST" || line.shape === "PLATE") return null;
      const m = demandMeasures(line);
      if (!m.kgPerM) return null;
      const billing = m.kgPerM.times(1.09).toDecimalPlaces(2); // Bearbeitungszugabe
      const eurPerCm = synth("demo-guss", line, 1.0).times(billing).div(100).toDecimalPlaces(4);
      return base("demo-guss", line, fetchedAt, {
        priceAmount: eurPerCm.toString(),
        priceUnit: "CM",
        taxBasis: "NET",
        saleMode: "CUT_TO_LENGTH",
        cutting: "INCLUDED",
        billingKgPerM: billing.toString(),
        stockStatus: "QTY_CONFIRMED",
        leadTimeDays: 4,
        notes: "Abrechnungsgewicht inkl. Bearbeitungszugabe (synthetisch).",
      });
    },
  },
  "demo-portal": { delayMs: 250, outcome: "LOGIN_REQUIRED", quote: demoQuote("demo-portal", {}), offers: () => null },
  "demo-langsam": { delayMs: 60_000, outcome: "HANG", quote: demoQuote("demo-langsam", {}), offers: () => null },
};
