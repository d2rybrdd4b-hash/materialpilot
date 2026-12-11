import { GeoLocationSchema } from "./geo";
import { z } from "zod";
import { DemandLineSchema } from "./material/types";
import { DATA_MODES } from "./offer/types";

export const DeliverySchema = z.object({
  postcode: z.string().trim().min(3).max(10).regex(/^[0-9A-Za-z -]+$/),
  city: z.string().trim().min(1).max(80),
  country: z.string().trim().length(2).toUpperCase(),
  /** Koordinaten des Lieferorts für den Radar (optional). */
  location: GeoLocationSchema.nullable().default(null),
});
export type Delivery = z.infer<typeof DeliverySchema>;

export const DEFAULT_DELIVERY: Delivery = {
  postcode: "87663", city: "Lengenwang", country: "DE",
  // Ungefähre Ortsmitte – in den Einstellungen bzw. im Radar präzisierbar.
  location: { lat: 47.7, lon: 10.6, label: "Lengenwang (Ortsmitte, ungefähr)", source: "APPROX_DEFAULT" },
};

export const EU_COUNTRIES = ["DE", "AT", "CZ", "SK", "PL", "IT", "NL", "FR", "CH"] as const;

export const RequestInputSchema = z.object({
  name: z.string().trim().min(1).max(120),
  dataMode: z.enum(DATA_MODES),
  delivery: DeliverySchema,
  lines: z.array(DemandLineSchema).min(1).max(50),
});
export type RequestInput = z.infer<typeof RequestInputSchema>;

export interface DemandRequest extends RequestInput {
  id: string;
  createdAt: string;
  updatedAt: string;
}

export const SettingsSchema = z.object({
  delivery: DeliverySchema.default(DEFAULT_DELIVERY),
  searchArea: z.array(z.string().length(2)).default(["DE", "AT", "CZ", "SK", "PL"]),
  dataMode: z.enum(DATA_MODES).default("DEMO"),
  units: z.object({ priceDisplay: z.enum(["both", "kg", "m"]).default("both") }).default({ priceDisplay: "both" }),
  staleAfterMinutes: z.number().int().min(5).max(10080).default(60),
});
export type Settings = z.infer<typeof SettingsSchema>;
