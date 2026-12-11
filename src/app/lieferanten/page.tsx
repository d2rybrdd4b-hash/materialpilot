import type { Metadata } from "next";
import { getSettings, listSuppliers } from "@/server/repo";
import { LieferantenPage } from "@/components/pages/lieferanten";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Lieferanten" };

export default function Page() {
  return <LieferantenPage suppliers={listSuppliers()} settings={getSettings()} />;
}
