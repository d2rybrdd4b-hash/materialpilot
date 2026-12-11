"use client";

import { useState } from "react";
import type { GeoLocation } from "@/domain/geo";
import type { Settings } from "@/domain/request";
import type { Supplier } from "@/domain/supplier";
import { SupplierList } from "./supplier-list";
import { RadarView } from "./radar/radar-view";
import { Checkbox, Tabs } from "./ui";

const EMPTY = new Map();

/** Lieferantenverzeichnis als Liste oder Radar (ohne Preise – Preise gibt es nur im Vergleich). */
export function SupplierDirectory({ suppliers: initial, settings: initialSettings }: { suppliers: Supplier[]; settings: Settings }) {
  const [view, setView] = useState<"list" | "radar">("list");
  const [suppliers, setSuppliers] = useState(initial);
  const [settings, setSettings] = useState(initialSettings);
  const [showDemo, setShowDemo] = useState(false);

  async function saveOrigin(loc: GeoLocation) {
    const next = { ...settings, delivery: { ...settings.delivery, location: loc } };
    const res = await fetch("/api/settings", { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify(next) });
    if (res.ok) setSettings(next);
  }

  async function saveSupplierLocation(id: string, loc: { lat: number; lon: number; label: string } | null) {
    const res = await fetch(`/api/suppliers/${id}/location`, {
      method: loc ? "PUT" : "DELETE",
      headers: { "Content-Type": "application/json" },
      body: loc ? JSON.stringify(loc) : undefined,
    });
    if (res.ok) {
      const updated = (await res.json()) as Supplier;
      setSuppliers((prev) => prev.map((s) => (s.id === id ? updated : s)));
    }
  }

  return (
    <div className="space-y-4">
      <Tabs label="Darstellung" value={view} onChange={setView} items={[{ value: "list", label: "Liste" }, { value: "radar", label: "Radar" }]} />
      {view === "list" ? (
        <SupplierList suppliers={suppliers} />
      ) : (
        <>
          <Checkbox checked={showDemo} onChange={setShowDemo} label="Fiktive Demo-Händler einblenden" />
          <RadarView
            origin={settings.delivery.location}
            originLabel={`${settings.delivery.postcode} ${settings.delivery.city} (Standard-Lieferort)`}
            suppliers={suppliers.filter((s) => showDemo || !s.isDemo)}
            totals={EMPTY}
            quotes={EMPTY}
            showPrices={false}
            onSaveOrigin={saveOrigin}
            onSaveSupplierLocation={(id, l) => saveSupplierLocation(id, l)}
            onRemoveSupplierLocation={(id) => saveSupplierLocation(id, null)}
          />
        </>
      )}
    </div>
  );
}
