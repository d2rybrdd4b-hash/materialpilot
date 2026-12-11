"use client";

import { useState } from "react";
import { Download, Trash2 } from "lucide-react";
import { EU_COUNTRIES, type Settings } from "@/domain/request";
import { countryLabel } from "@/domain/supplier";
import { PRO_TEST_PRICE_EUR_NET_MONTH } from "@/domain/pro";
import { Badge, Button, Card, Checkbox, Field, Input, Notice, Select } from "./ui";
import { DeliveryFields } from "./request-options";
import { clearDraft } from "./draft";

export function SettingsForm({ initial, flags, stats }: { initial: Settings; flags: { pro: boolean; researchFetch: boolean }; stats: { requests: number; observations: number } }) {
  const [s, setS] = useState<Settings>(initial);
  const [msg, setMsg] = useState<string | null>(null);
  const [confirmText, setConfirmText] = useState("");

  /** Download per fetch → Blob: funktioniert in Server- und Browser-Version gleich. */
  async function exportData() {
    const res = await fetch("/api/data");
    if (!res.ok) return setMsg("Export fehlgeschlagen.");
    const url = URL.createObjectURL(await res.blob());
    const a = document.createElement("a");
    a.href = url;
    a.download = `materialpilot-export-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  async function save() {
    const res = await fetch("/api/settings", { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify(s) });
    setMsg(res.ok ? "Einstellungen gespeichert." : "Speichern fehlgeschlagen – bitte Eingaben prüfen.");
  }

  async function wipe() {
    const res = await fetch("/api/data", { method: "DELETE", headers: { "x-confirm-delete": "ALLE-DATEN-LOESCHEN" } });
    clearDraft();
    setMsg(res.ok ? "Alle lokalen Nutzerdaten wurden gelöscht." : "Löschen fehlgeschlagen.");
    setConfirmText("");
  }

  return (
    <div className="space-y-5">
      <Card className="grid gap-5 p-4 md:grid-cols-2" aria-label="Standardwerte">
        <div className="space-y-3">
          <h2 className="text-base">Standard-Lieferort</h2>
          <DeliveryFields value={s.delivery} onChange={(delivery) => setS({ ...s, delivery })} />
        </div>
        <div className="space-y-4">
          <fieldset>
            <legend className="mb-2 text-base font-semibold">EU-Suchgebiet</legend>
            <div className="grid grid-cols-2 gap-2">
              {EU_COUNTRIES.map((c) => (
                <Checkbox
                  key={c}
                  checked={s.searchArea.includes(c)}
                  onChange={(v) => setS({ ...s, searchArea: v ? [...s.searchArea, c] : s.searchArea.filter((x) => x !== c) })}
                  label={countryLabel(c)}
                />
              ))}
            </div>
          </fieldset>
          <Field label="Standard-Datenmodus für neue Anfragen" htmlFor="set-mode">
            <Select id="set-mode" value={s.dataMode} onChange={(e) => setS({ ...s, dataMode: e.target.value as Settings["dataMode"] })}>
              <option value="DEMO">Demo (synthetisch)</option>
              <option value="MANUAL">Eigene Angebote</option>
            </Select>
          </Field>
          <Field label="Abrufe gelten als veraltet nach (Minuten)" htmlFor="set-stale" hint="Nur Recherche-Daten; Standard 60 Minuten">
            <Input id="set-stale" type="number" min={5} max={10080} value={s.staleAfterMinutes} onChange={(e) => setS({ ...s, staleAfterMinutes: Number(e.target.value) || 60 })} />
          </Field>
          <p className="text-xs text-muted">Einheiten: Geld in EUR netto, Längen in mm/m, Gewichte in kg. Fracht und Referenzpreise erfassen Sie je Vergleich unter „Eigene Angebote“.</p>
        </div>
        <div className="md:col-span-2">
          <Button variant="primary" onClick={save}>Speichern</Button>
          {msg && <p className="mt-2 text-sm" role="status">{msg}</p>}
        </div>
      </Card>

      <Card className="space-y-3 p-4" aria-label="Datenmodus und Quellen">
        <h2 className="text-base">Datenquellen</h2>
        <ul className="space-y-1 text-sm">
          <li><Badge tone="demo">Demo</Badge> synthetische Fixtures, kein Netzwerkzugriff.</li>
          <li><Badge tone="info">Eigene Angebote</Badge> privat, nur in Ihrer lokalen Datenbank.</li>
          <li>
            <Badge tone="warn">Recherche</Badge> serverseitiger Abruf öffentlicher Seiten: {flags.researchFetch ? "per Umgebungsvariable eingeschaltet" : "ausgeschaltet"}; freigegebene Händler: keine.
          </li>
        </ul>
      </Card>

      <Card className="space-y-3 p-4" aria-label="Datenschutz">
        <h2 className="text-base">Datenschutz &amp; lokale Daten</h2>
        <p className="text-sm text-muted">
          Gespeichert: {stats.requests} Anfrage(n), {stats.observations} Preisbeobachtung(en). Alles liegt in der lokalen SQLite-Datei; hochgeladene Fotos/PDFs verlassen den Browser nicht. Keine Konten, keine Tracker.
        </p>
        <Button variant="secondary" onClick={exportData} className="self-start">
          <Download size={15} aria-hidden /> Alle Daten exportieren (JSON)
        </Button>
        <div className="space-y-2 rounded-md border border-err/30 bg-err-soft p-3">
          <p className="text-sm font-medium text-err">Alle Nutzerdaten löschen (Anfragen, Angebote, Beobachtungen, eigene Lieferanten, Einstellungen)</p>
          <Field label="Zur Bestätigung LÖSCHEN eingeben" htmlFor="wipe">
            <Input id="wipe" value={confirmText} onChange={(e) => setConfirmText(e.target.value)} className="max-w-xs" />
          </Field>
          <Button variant="danger" onClick={wipe} disabled={confirmText !== "LÖSCHEN"}>
            <Trash2 size={15} aria-hidden /> Endgültig löschen
          </Button>
        </div>
      </Card>

      <Card className="space-y-2 p-4" aria-label="Pro-Version">
        <h2 className="text-base">Pro-Version (in Vorbereitung)</h2>
        <Notice tone="neutral">
          Geplant: Firmenkonten, private Einkaufspreise, freigegebene Händlerschnittstellen, Favoriten, gespeicherte Suchen, Preisverlauf, Benachrichtigungen. Testpreis {PRO_TEST_PRICE_EUR_NET_MONTH} EUR netto/Monat – im MVP <strong>ohne Funktion und ohne Abrechnung</strong>. Es gibt keine Benutzerverwaltung und keine verbundenen Händlerkonten.
        </Notice>
        <p className="text-xs text-muted">Feature-Flag FEATURE_PRO: {flags.pro ? "an (ohne Wirkung)" : "aus"}</p>
      </Card>
    </div>
  );
}
