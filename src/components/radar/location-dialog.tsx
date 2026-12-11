"use client";

import { useState } from "react";
import { LocateFixed, Trash2 } from "lucide-react";
import { formatCoords, parseCoordinates, type GeoLocation } from "@/domain/geo";
import { Button, Dialog, Field, Input, Notice } from "../ui";

/**
 * Standort festlegen: Browser-Standort, Koordinaten oder eingefügter Kartenlink (Google Maps, OpenStreetMap, geo:).
 * Es findet keine Adresssuche über externe Dienste statt.
 */
export function LocationDialog({
  open, onClose, title, initial, defaultLabel, allowGeolocation, onSave, onRemove,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  initial: GeoLocation | null;
  defaultLabel: string;
  allowGeolocation: boolean;
  onSave: (loc: { lat: number; lon: number; label: string; source: "USER" | "GEOLOCATION" }) => Promise<void> | void;
  onRemove?: () => Promise<void> | void;
}) {
  const [text, setText] = useState(initial ? formatCoords(initial) : "");
  const [label, setLabel] = useState(initial?.label || defaultLabel);
  const [geoState, setGeoState] = useState<"idle" | "busy" | "error">("idle");
  const [geoMsg, setGeoMsg] = useState("");
  const [source, setSource] = useState<"USER" | "GEOLOCATION">("USER");
  const [busy, setBusy] = useState(false);
  const parsed = parseCoordinates(text);

  function locate() {
    if (!("geolocation" in navigator)) {
      setGeoState("error");
      setGeoMsg("Ihr Browser unterstützt keine Standortabfrage.");
      return;
    }
    setGeoState("busy");
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setText(formatCoords({ lat: pos.coords.latitude, lon: pos.coords.longitude }));
        setSource("GEOLOCATION");
        setGeoState("idle");
        setGeoMsg(`Genauigkeit ca. ${Math.round(pos.coords.accuracy)} m`);
      },
      (err) => {
        setGeoState("error");
        setGeoMsg(err.code === err.PERMISSION_DENIED ? "Standortfreigabe abgelehnt." : "Standort konnte nicht ermittelt werden.");
      },
      { enableHighAccuracy: false, timeout: 10_000, maximumAge: 300_000 },
    );
  }

  async function save() {
    if (!parsed) return;
    setBusy(true);
    try {
      await onSave({ ...parsed, label: label.trim(), source });
      onClose();
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog open={open} onClose={onClose} title={title}>
      <div className="space-y-4">
        {allowGeolocation && (
          <div className="space-y-1">
            <Button onClick={locate} disabled={geoState === "busy"}>
              <LocateFixed size={16} aria-hidden /> {geoState === "busy" ? "Ermittle Standort …" : "Meinen Standort verwenden"}
            </Button>
            {geoMsg && <p className={geoState === "error" ? "text-xs text-err" : "text-xs text-muted"}>{geoMsg}</p>}
          </div>
        )}
        <Field
          label="Koordinaten oder Kartenlink"
          htmlFor="loc-coords"
          hint="z. B. „47.70, 10.60“ oder einen Link aus Google Maps / OpenStreetMap einfügen (Rechtsklick auf den Ort → Koordinaten kopieren)."
          error={text.trim() && !parsed ? "Keine gültigen Koordinaten erkannt." : null}
        >
          <Input
            id="loc-coords"
            value={text}
            onChange={(e) => {
              setText(e.target.value);
              setSource("USER");
            }}
            placeholder="47.70, 10.60"
            inputMode="text"
            autoComplete="off"
          />
        </Field>
        {parsed && <p className="text-xs text-muted">Erkannt: Breite {parsed.lat.toFixed(5)}, Länge {parsed.lon.toFixed(5)}</p>}
        <Field label="Bezeichnung" htmlFor="loc-label">
          <Input id="loc-label" value={label} onChange={(e) => setLabel(e.target.value)} maxLength={120} />
        </Field>
        <Notice tone="info">Entfernungen im Radar sind Luftlinie, keine Straßenkilometer. Es werden keine Adressen an externe Dienste gesendet.</Notice>
        <div className="flex flex-wrap justify-between gap-2">
          {onRemove && initial?.source === "USER" ? (
            <Button variant="danger" onClick={async () => { await onRemove(); onClose(); }}>
              <Trash2 size={15} aria-hidden /> Eigenen Standort entfernen
            </Button>
          ) : <span />}
          <div className="flex gap-2">
            <Button onClick={onClose}>Abbrechen</Button>
            <Button variant="primary" onClick={save} disabled={!parsed || busy}>Standort speichern</Button>
          </div>
        </div>
      </div>
    </Dialog>
  );
}
