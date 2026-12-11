"use client";

import { useState } from "react";
import { Trash2 } from "lucide-react";
import { FREIGHT_LABEL, FREIGHT_STATUS, SupplierQuoteSchema, type SupplierQuote, type FreightGroup } from "@/domain/offer/types";
import type { Supplier } from "@/domain/supplier";
import { Button, Dialog, Field, Input, Notice, Select, Textarea } from "../ui";
import { decToInput, toDecString } from "../format";

type Row = { label: string; status: FreightGroup["status"]; amount: string; source: string; tariffDate: string };

export function QuoteDialog({ open, onClose, supplier, quote, requestId, delivery, onSaved }: {
  open: boolean;
  onClose: () => void;
  supplier: Supplier;
  quote: SupplierQuote | null;
  requestId: string;
  delivery: string;
  onSaved: (q: SupplierQuote) => void;
}) {
  const [rows, setRows] = useState<Row[]>(
    (quote?.freight ?? [{ label: "Versand", status: "UNKNOWN", amount: null, source: "", tariffDate: null }]).map((g) => ({
      label: g.label, status: g.status, amount: decToInput(g.amount), source: g.source, tariffDate: g.tariffDate ?? "",
    })),
  );
  const [packaging, setPackaging] = useState(decToInput(quote?.packaging));
  const [surcharges, setSurcharges] = useState((quote?.surcharges ?? []).map((s) => ({ label: s.label, amount: decToInput(s.amount) })));
  const [mov, setMov] = useState(decToInput(quote?.minOrderValue));
  const [movSur, setMovSur] = useState(decToInput(quote?.minOrderSurcharge));
  const [delivers, setDelivers] = useState<SupplierQuote["deliversToDestination"]>(quote?.deliversToDestination ?? "UNCONFIRMED");
  const [pickup, setPickup] = useState<SupplierQuote["pickup"]>(quote?.pickup ?? "UNCONFIRMED");
  const [note, setNote] = useState(quote?.note ?? "");
  const [errors, setErrors] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);

  async function save() {
    const errs: string[] = [];
    const dec = (s: string, l: string) => {
      if (!s.trim()) return null;
      const v = toDecString(s);
      if (v === null) errs.push(`${l}: keine gültige Zahl`);
      return v;
    };
    const freight = rows.map((r) => {
      const amount = dec(r.amount, `Fracht ${r.label}`);
      if ((r.status === "CONFIRMED" || r.status === "SCENARIO") && amount === null) errs.push(`${r.label}: Betrag fehlt`);
      if (r.status === "CONFIRMED" && !r.source.trim()) errs.push(`${r.label}: Quelle angeben (z. B. Angebot, Tarifliste)`);
      return { label: r.label.trim() || "Versand", status: r.status, amount: r.status === "UNKNOWN" || r.status === "FREE_CONFIRMED" ? null : amount, source: r.source.trim(), tariffDate: r.tariffDate || null };
    });
    const parsed = SupplierQuoteSchema.safeParse({
      supplierId: supplier.id,
      freight,
      packaging: dec(packaging, "Verpackung"),
      surcharges: surcharges.filter((s) => s.amount.trim()).map((s) => ({ label: s.label.trim() || "Zuschlag", amount: dec(s.amount, s.label) ?? "0" })),
      minOrderValue: dec(mov, "Mindestbestellwert"),
      minOrderSurcharge: dec(movSur, "Mindermengenzuschlag"),
      deliversToDestination: delivers,
      pickup,
      note: note.slice(0, 1000),
    });
    if (!parsed.success) errs.push("Eingaben ungültig");
    setErrors(errs);
    if (errs.length || !parsed.success) return;
    setBusy(true);
    const res = await fetch(`/api/requests/${requestId}/quotes/${supplier.id}`, { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify(parsed.data) });
    const b = await res.json();
    setBusy(false);
    if (!res.ok) return setErrors([b.error ?? "Speichern fehlgeschlagen"]);
    onSaved(b);
    onClose();
  }

  return (
    <Dialog open={open} onClose={onClose} title={`Fracht & Konditionen: ${supplier.name}`} wide>
      <div className="space-y-5">
        <Notice tone="info">
          Fracht gilt je Lieferant und Versandgruppe <strong>einmal</strong> für diese Anfrage. Ohne bestätigten Tarif bleibt sie „unbekannt“ – eine Schätzung wird nur als Szenario geführt, nie als Händlerpreis. Lieferort: {delivery}.
        </Notice>
        <section className="space-y-3">
          <h3 className="text-sm font-semibold">Versandgruppen</h3>
          {rows.map((r, i) => (
            <div key={i} className="grid grid-cols-2 gap-2 rounded-md border border-line p-3 sm:grid-cols-[1fr_170px_110px_1fr_140px_auto]">
              <Field label="Bezeichnung" htmlFor={`fr-l-${i}`}>
                <Input id={`fr-l-${i}`} value={r.label} onChange={(e) => setRows(rows.map((x, j) => (j === i ? { ...x, label: e.target.value } : x)))} />
              </Field>
              <Field label="Status" htmlFor={`fr-s-${i}`}>
                <Select id={`fr-s-${i}`} value={r.status} onChange={(e) => setRows(rows.map((x, j) => (j === i ? { ...x, status: e.target.value as Row["status"] } : x)))}>
                  {FREIGHT_STATUS.map((s) => <option key={s} value={s}>{FREIGHT_LABEL[s]}</option>)}
                </Select>
              </Field>
              <Field label="€ netto" htmlFor={`fr-a-${i}`}>
                <Input id={`fr-a-${i}`} inputMode="decimal" value={r.amount} disabled={r.status === "UNKNOWN" || r.status === "FREE_CONFIRMED"} onChange={(e) => setRows(rows.map((x, j) => (j === i ? { ...x, amount: e.target.value } : x)))} />
              </Field>
              <Field label="Quelle" htmlFor={`fr-q-${i}`}>
                <Input id={`fr-q-${i}`} value={r.source} onChange={(e) => setRows(rows.map((x, j) => (j === i ? { ...x, source: e.target.value } : x)))} placeholder="Angebot Nr., Tarifliste" />
              </Field>
              <Field label="Tarifdatum" htmlFor={`fr-d-${i}`}>
                <Input id={`fr-d-${i}`} type="date" value={r.tariffDate} onChange={(e) => setRows(rows.map((x, j) => (j === i ? { ...x, tariffDate: e.target.value } : x)))} />
              </Field>
              <div className="flex items-end">
                <Button size="sm" variant="ghost" aria-label="Versandgruppe entfernen" onClick={() => setRows(rows.filter((_, j) => j !== i))} disabled={rows.length === 1}>
                  <Trash2 size={14} aria-hidden />
                </Button>
              </div>
            </div>
          ))}
          <Button size="sm" variant="ghost" onClick={() => setRows([...rows, { label: "Weitere Versandgruppe (z. B. Überlänge)", status: "UNKNOWN", amount: "", source: "", tariffDate: "" }])}>
            + Versandgruppe
          </Button>
        </section>
        <section className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          <Field label="Verpackung € netto" htmlFor="q-pack">
            <Input id="q-pack" inputMode="decimal" value={packaging} onChange={(e) => setPackaging(e.target.value)} />
          </Field>
          <Field label="Mindestbestellwert €" htmlFor="q-mov">
            <Input id="q-mov" inputMode="decimal" value={mov} onChange={(e) => setMov(e.target.value)} />
          </Field>
          <Field label="Mindermengenzuschlag €" htmlFor="q-movs" hint="falls unterschritten">
            <Input id="q-movs" inputMode="decimal" value={movSur} onChange={(e) => setMovSur(e.target.value)} />
          </Field>
          <Field label="Lieferung an Lieferort" htmlFor="q-del">
            <Select id="q-del" value={delivers} onChange={(e) => setDelivers(e.target.value as typeof delivers)}>
              <option value="CONFIRMED">bestätigt</option>
              <option value="UNCONFIRMED">nicht bestätigt</option>
              <option value="NO">liefert nicht</option>
            </Select>
          </Field>
          <Field label="Selbstabholung" htmlFor="q-pickup" hint="Nur „bestätigt“ wird im Radar als Abholpreis (ohne Fracht) berechnet.">
            <Select id="q-pickup" value={pickup} onChange={(e) => setPickup(e.target.value as typeof pickup)}>
              <option value="CONFIRMED">bestätigt</option>
              <option value="UNCONFIRMED">nicht bestätigt</option>
              <option value="NO">keine Abholung</option>
            </Select>
          </Field>
        </section>
        <section className="space-y-2">
          <p className="text-sm font-semibold">Weitere bestätigte Zuschläge je Bestellung</p>
          {surcharges.map((s, i) => (
            <div key={i} className="flex gap-2">
              <Input aria-label="Bezeichnung" value={s.label} onChange={(e) => setSurcharges(surcharges.map((x, j) => (j === i ? { ...x, label: e.target.value } : x)))} />
              <Input aria-label="Betrag" inputMode="decimal" className="w-32" value={s.amount} onChange={(e) => setSurcharges(surcharges.map((x, j) => (j === i ? { ...x, amount: e.target.value } : x)))} />
              <Button size="sm" variant="ghost" aria-label="Entfernen" onClick={() => setSurcharges(surcharges.filter((_, j) => j !== i))}>
                <Trash2 size={14} aria-hidden />
              </Button>
            </div>
          ))}
          <Button size="sm" variant="ghost" onClick={() => setSurcharges([...surcharges, { label: "", amount: "" }])}>+ Zuschlag</Button>
        </section>
        <Field label="Notiz" htmlFor="q-note">
          <Textarea id="q-note" rows={2} value={note} onChange={(e) => setNote(e.target.value)} />
        </Field>
        {errors.length > 0 && (
          <Notice tone="err" title="Bitte korrigieren">
            <ul className="list-disc pl-4">{errors.map((e, i) => <li key={i}>{e}</li>)}</ul>
          </Notice>
        )}
        <div className="flex justify-end gap-2">
          <Button variant="ghost" onClick={onClose}>Abbrechen</Button>
          <Button variant="primary" onClick={save} disabled={busy}>Speichern</Button>
        </div>
      </div>
    </Dialog>
  );
}
