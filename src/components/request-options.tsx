"use client";

import { useId, useState } from "react";
import { formatCoords, LOCATION_SOURCE_LABEL } from "@/domain/geo";
import { LocationDialog } from "./radar/location-dialog";
import type { Delivery } from "@/domain/request";
import { EU_COUNTRIES } from "@/domain/request";
import type { DataMode } from "@/domain/offer/types";
import { countryLabel } from "@/domain/supplier";
import { Button, Field, Input, Select, cx } from "./ui";

export function DeliveryFields({ value, onChange }: { value: Delivery; onChange: (d: Delivery) => void }) {
  const id = useId();
  const [locDlg, setLocDlg] = useState(false);
  // Ein Standort gehört zu genau einer Adresse: PLZ- oder Länderwechsel verwirft ihn.
  const change = (patch: Partial<Delivery>, resetLocation: boolean) => onChange({ ...value, ...patch, ...(resetLocation ? { location: null } : {}) });
  return (
    <fieldset className="space-y-2">
      <legend className="text-sm font-semibold">Lieferort</legend>
      <div className="grid grid-cols-[96px_1fr] gap-2">
        <Field label="PLZ" htmlFor={`${id}-p`}>
          <Input id={`${id}-p`} value={value.postcode} inputMode="numeric" onChange={(e) => change({ postcode: e.target.value }, true)} className="num" />
        </Field>
        <Field label="Ort" htmlFor={`${id}-c`}>
          <Input id={`${id}-c`} value={value.city} onChange={(e) => change({ city: e.target.value }, false)} />
        </Field>
      </div>
      <Field label="Land" htmlFor={`${id}-l`}>
        <Select id={`${id}-l`} value={value.country} onChange={(e) => change({ country: e.target.value }, true)}>
          {EU_COUNTRIES.map((c) => (
            <option key={c} value={c}>
              {countryLabel(c)}
            </option>
          ))}
        </Select>
      </Field>
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted">
        <span>
          Radar-Standort:{" "}
          {value.location ? `${value.location.label || formatCoords(value.location)} · ${LOCATION_SOURCE_LABEL[value.location.source]}` : "nicht festgelegt"}
        </span>
        <Button size="sm" variant="ghost" onClick={() => setLocDlg(true)}>{value.location ? "ändern" : "festlegen"}</Button>
      </div>
      {locDlg && (
        <LocationDialog
          open
          onClose={() => setLocDlg(false)}
          title="Standort des Lieferorts"
          initial={value.location}
          defaultLabel={`${value.postcode} ${value.city}`.trim()}
          allowGeolocation
          onSave={(l) => onChange({ ...value, location: l })}
        />
      )}
    </fieldset>
  );
}

const MODES: Array<{ value: DataMode; title: string; text: string; disabled?: boolean }> = [
  { value: "DEMO", title: "Demo", text: "Synthetische Werte fiktiver Händler – zum Ausprobieren." },
  { value: "MANUAL", title: "Eigene Angebote", text: "Echte Preise aus Ihren Angeboten, Warenkörben oder CSV erfassen." },
  { value: "RESEARCH", title: "Recherche", text: "Öffentliche Händlerdaten – derzeit kein Adapter freigegeben.", disabled: false },
];

export function ModePicker({ value, onChange, allowResearch = false }: { value: DataMode; onChange: (m: DataMode) => void; allowResearch?: boolean }) {
  const name = useId();
  return (
    <fieldset className="space-y-2">
      <legend className="text-sm font-semibold">Datenmodus</legend>
      {MODES.map((m) => {
        const disabled = m.value === "RESEARCH" && !allowResearch;
        return (
          <label
            key={m.value}
            className={cx(
              "flex cursor-pointer items-start gap-2 rounded-md border px-3 py-2",
              value === m.value ? "border-petrol bg-petrol-soft" : "border-line bg-white",
              disabled && "cursor-not-allowed opacity-60",
            )}
          >
            <input type="radio" name={name} value={m.value} checked={value === m.value} disabled={disabled} onChange={() => onChange(m.value)} className="mt-1 accent-petrol" />
            <span>
              <span className="block text-sm font-medium">{m.title}</span>
              <span className="block text-xs text-muted">{disabled ? "Kein Händleradapter freigegeben – Status im Vergleich einsehbar." : m.text}</span>
            </span>
          </label>
        );
      })}
    </fieldset>
  );
}
