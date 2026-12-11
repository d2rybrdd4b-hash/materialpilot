import type { Metadata } from "next";
import { EinstellungenPage } from "@/components/pages/einstellungen";
import { countObservations, getSettings, listRequests } from "@/server/repo";
import { features } from "@/server/features";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Einstellungen" };

export default function Page() {
  return <EinstellungenPage settings={getSettings()} flags={features()} stats={{ requests: listRequests().length, observations: countObservations() }} />;
}
