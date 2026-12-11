import type { Metadata } from "next";
import { listRequests } from "@/server/repo";
import { VergleichePage } from "@/components/pages/vergleiche";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Vergleiche" };

export default function Page() {
  return <VergleichePage items={listRequests()} />;
}
