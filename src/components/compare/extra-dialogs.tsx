"use client";

import { useMemo, useState } from "react";
import type { Supplier } from "@/domain/supplier";
import { countryLabel, EHG_ID } from "@/domain/supplier";
import { EU_COUNTRIES } from "@/domain/request";
import { OFFER_CSV_TEMPLATE } from "@/domain/csv";
import { Button, Dialog, Field, Input, Notice, Select, Textarea } from "../ui";
import { downloadText } from "../format";

export function AddSupplierDialog({ open, onClose, suppliers, shown, onPick, onCreated }: {
  open: boolean;
  onClose: () => void;
  suppliers: Supplier[];
  shown: Set<string>;
  onPick: (id: string) => void;
  onCreated: (s: Supplier) => void;
}) {
  const [q, setQ] = useState("");
  const [name, setName] = useState("");
  const [country, setCountry] = useState("DE");
  const [url, setUrl] = useState("");
  const [err, setErr] = useState<string | null>(null);
  const list = useMemo(
    () => suppliers.filter((s) => !s.isDemo && s.id !== EHG_ID && !shown.has(s.id) && s.name.toLowerCase().includes(q.toLowerCase())),
    [suppliers, shown, q],
  );

  async function create() {
    setErr(null);
    const res = await fetch("/api/suppliers", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ name, country, url: url || null }) });
    const b = await res.json();
    if (!res.ok) return setErr(b.error ?? "Fehler");
    onCreated(b);
    onClose();
  }

  return (
    <Dialog open={open} onClose={onClose} title="Lieferant zum Vergleich hinzufügen">
      <div className="space-y-4">
        <Field label="Aus Lieferantenliste suchen" htmlFor="sup-q">
          <Input id="sup-q" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Name" />
        </Field>
        <ul className="max-h-60 divide-y divide-line overflow-y-auto rounded-md border border-line">
          {list.map((s) => (
            <li key={s.id} className="flex items-center justify-between gap-2 px-3 py-2 text-sm">
              <span>
                {s.name} <span className="text-muted">· {countryLabel(s.country)}</span>
              </span>
              <Button size="sm" onClick={() => { onPick(s.id); onClose(); }}>Hinzufügen</Button>
            </li>
          ))}
          {list.length === 0 && <li className="px-3 py-2 text-sm text-muted">Keine Treffer.</li>}
        </ul>
        <fieldset className="space-y-2 rounded-md border border-line p-3">
          <legend className="px-1 text-sm font-medium">Neuen Lieferanten anlegen</legend>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-[1fr_140px]">
            <Field label="Name" htmlFor="sup-n"><Input id="sup-n" value={name} onChange={(e) => setName(e.target.value)} /></Field>
            <Field label="Land" htmlFor="sup-c">
              <Select id="sup-c" value={country} onChange={(e) => setCountry(e.target.value)}>
                {EU_COUNTRIES.map((c) => <option key={c} value={c}>{countryLabel(c)}</option>)}
              </Select>
            </Field>
          </div>
          <Field label="Shop-URL (optional, https)" htmlFor="sup-u"><Input id="sup-u" type="url" value={url} onChange={(e) => setUrl(e.target.value)} /></Field>
          {err && <Notice tone="err">{err}</Notice>}
          <Button onClick={create} disabled={name.trim().length < 2}>Anlegen und hinzufügen</Button>
        </fieldset>
      </div>
    </Dialog>
  );
}

export function CsvOfferDialog({ open, onClose, requestId, onImported }: { open: boolean; onClose: () => void; requestId: string; onImported: () => void }) {
  const [text, setText] = useState("");
  const [result, setResult] = useState<{ imported: number; errors: string[] } | null>(null);
  const [busy, setBusy] = useState(false);

  async function importNow() {
    setBusy(true);
    const res = await fetch(`/api/requests/${requestId}/offers`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ csv: text }) });
    const b = await res.json();
    setBusy(false);
    if (!res.ok) return setResult({ imported: 0, errors: [b.error ?? "Import fehlgeschlagen"] });
    setResult(b);
    if (b.imported > 0) onImported();
  }

  return (
    <Dialog open={open} onClose={onClose} title="Angebote per CSV importieren" wide>
      <div className="space-y-3 text-sm">
        <p className="text-muted">
          Kopfzeile erforderlich. <code>position</code> = Nummer der Bedarfsposition (1, 2, …), <code>lieferant</code> = Name oder ID. Leerer Preis bleibt „unbekannt“. Steuer: netto/brutto (mit <code>ust</code>).
        </p>
        <Button size="sm" variant="ghost" onClick={() => downloadText("materialpilot-angebote-vorlage.csv", OFFER_CSV_TEMPLATE)}>Vorlage herunterladen</Button>
        <input
          type="file"
          accept=".csv,text/csv,text/plain"
          aria-label="CSV-Datei wählen"
          onChange={async (e) => {
            const f = e.target.files?.[0];
            if (!f) return;
            if (f.size > 500_000) return setResult({ imported: 0, errors: ["Datei größer als 500 kB"] });
            setText(await f.text());
          }}
          className="block text-sm"
        />
        <Field label="CSV-Inhalt" htmlFor="csv-offers">
          <Textarea id="csv-offers" rows={8} value={text} onChange={(e) => setText(e.target.value)} className="font-mono text-xs" />
        </Field>
        {result && (
          <Notice tone={result.errors.length ? "warn" : "ok"} title={`${result.imported} Angebot(e) importiert`}>
            {result.errors.length > 0 && <ul className="list-disc pl-4">{result.errors.map((e, i) => <li key={i}>{e}</li>)}</ul>}
          </Notice>
        )}
        <div className="flex justify-end gap-2">
          <Button variant="ghost" onClick={onClose}>Schließen</Button>
          <Button variant="primary" onClick={importNow} disabled={busy || !text.trim()}>Importieren</Button>
        </div>
      </div>
    </Dialog>
  );
}
