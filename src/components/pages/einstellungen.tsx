import type { Settings } from "@/domain/request";
import { SettingsForm } from "@/components/settings-form";

export function EinstellungenPage({ settings, flags, stats }: { settings: Settings; flags: { pro: boolean; researchFetch: boolean }; stats: { requests: number; observations: number } }) {
  return (
    <div className="space-y-5">
      <header>
        <h1 className="text-2xl">Einstellungen</h1>
        <p className="text-sm text-muted">Lokale Einstellungen dieses Arbeitsplatzes. Keine Benutzerverwaltung im MVP.</p>
      </header>
      <SettingsForm initial={settings} flags={flags} stats={stats} />
    </div>
  );
}
