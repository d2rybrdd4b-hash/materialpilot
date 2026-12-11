import type { Metadata } from "next";
import { PricesView } from "@/components/prices/prices-view";

export const metadata: Metadata = { title: "Shop-Preise" };

export default function Page() {
  return <PricesView />;
}
