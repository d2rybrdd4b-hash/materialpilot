import type { Metadata } from "next";
import { SettingsForm } from "@/components/settings-form";
import { countObservations, getSettings, listRequests } from "@/server/repo";
import { features } from "@/server/features";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Einstellungen" };

export default function Page() {
  return (
    <div className="space-y-5">
      <header>
        <h1 className="text-2xl">Einstellungen</h1>
        <p className="text-sm text-muted">Lokale Einstellungen dieses Arbeitsplatzes. Keine Benutzerverwaltung im MVP.</p>
      </header>
      <SettingsForm initial={getSettings()} flags={features()} stats={{ requests: listRequests().length, observations: countObservations() }} />
    </div>
  );
}
