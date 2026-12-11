"use client";

import { useState } from "react";
import { Trash2 } from "lucide-react";
import type { DemandLine } from "@/domain/material/types";
import { REQUIRED_DIMS, DIM_LABEL } from "@/domain/material/geometry";
import { GRADES } from "@/domain/material/catalog";
import { specFromLine, matchOffer } from "@/domain/matching/match";
import { calcPosition } from "@/domain/pricing/position";
import {
  CUTTING_STATUS, PRICE_UNITS, PRICE_UNIT_LABEL, SALE_MODES, SALE_MODE_LABEL, STOCK_LABEL, STOCK_STATUS, URL_QUALITY, URL_QUALITY_LABEL, MATCH_LABEL,
  OfferSchema, type Offer,
} from "@/domain/offer/types";
import type { Supplier } from "@/domain/supplier";
import { safeExternalUrl } from "@/domain/links";
import { formatEur, formatNum } from "@/domain/money";
import { Button, Checkbox, Dialog, Field, Input, Notice, Select, Textarea, Badge } from "../ui";
import { decToInput, lineTitle, newId, toDecString, toNumber } from "../format";

const CUT_LABEL: Record<(typeof CUTTING_STATUS)[number], string> = {
  INCLUDED: "im Preis enthalten",
  PER_CUT: "je Schnitt berechnet",
  NONE: "kein Zuschnitt",
  UNKNOWN: "unbekannt",
};

interface Form {
  exact: boolean;
  gradeId: string;
  condition: string;
  tolerance: string;
  certificate: string;
  dims: Record<string, string>;
  price: string;
  priceUnit: Offer["priceUnit"];
  currency: string;
  fxRate: string;
  fxSource: string;
  fxDate: string;
  taxBasis: Offer["taxBasis"];
  vat: string;
  saleMode: Offer["saleMode"];
  barLength: string;
  kerf: string;
  cutting: Offer["cutting"];
  cutCost: string;
  minQty: string;
  minQtyUnit: "m" | "kg" | "piece";
  billingKgPerM: string;
  billingKgPerPiece: string;
  extras: Array<{ label: string; amount: string }>;
  stock: Offer["stockStatus"];
  stockText: string;
  ship: string;
  leadDays: string;
  url: string;
  urlQuality: string;
  validUntil: string;
  evidence: string;
  notes: string;
  title: string;
}

function toForm(line: DemandLine, o: Offer | null): Form {
  const spec = o?.offered ?? specFromLine(line);
  const exact = o ? matchOffer(line, o.offered).status === "EXACT" : true;
  return {
    exact,
    gradeId: spec.gradeId ?? "",
    condition: spec.condition ?? "",
    tolerance: spec.tolerance ?? "",
    certificate: spec.certificate ?? "",
    dims: Object.fromEntries(Object.entries(spec.dims).map(([k, v]) => [k, String(v).replace(".", ",")])),
    price: decToInput(o?.priceAmount),
    priceUnit: o?.priceUnit ?? "M",
    currency: o?.currency ?? "EUR",
    fxRate: decToInput(o?.fx?.eurPerUnit),
    fxSource: o?.fx?.source ?? "",
    fxDate: o?.fx?.date ?? "",
    taxBasis: o?.taxBasis ?? "NET",
    vat: decToInput(o?.vatRatePercent) || "19",
    saleMode: o?.saleMode ?? (line.shape === "PLATE" ? "PIECE" : "CUT_TO_LENGTH"),
    barLength: o?.barLengthMm ? String(o.barLengthMm) : "",
    kerf: o?.kerfMm !== null && o?.kerfMm !== undefined ? String(o.kerfMm) : "",
    cutting: o?.cutting ?? "UNKNOWN",
    cutCost: decToInput(o?.cutCostPerCut),
    minQty: decToInput(o?.minQty?.value),
    minQtyUnit: o?.minQty?.unit ?? "m",
    billingKgPerM: decToInput(o?.billingKgPerM),
    billingKgPerPiece: decToInput(o?.billingKgPerPiece),
    extras: o?.positionCosts.map((c) => ({ label: c.label, amount: decToInput(c.amount) })) ?? [],
    stock: o?.stockStatus ?? "UNKNOWN",
    stockText: o?.stockQtyText ?? "",
    ship: o?.shipReadiness ?? "",
    leadDays: o?.leadTimeDays !== null && o?.leadTimeDays !== undefined ? String(o.leadTimeDays) : "",
    url: o?.url ?? "",
    urlQuality: o?.urlQuality ?? "EXACT_PRODUCT",
    validUntil: o?.validUntil ?? "",
    evidence: o?.evidence ?? "",
    notes: o?.notes ?? "",
    title: o?.originalTitle ?? "",
  };
}

function build(line: DemandLine, supplierId: string, f: Form, prev: Offer | null): { offer: Offer | null; errors: string[] } {
  const errors: string[] = [];
  const dec = (s: string, label: string) => {
    if (!s.trim()) return null;
    const v = toDecString(s);
    if (v === null) errors.push(`${label}: keine gültige Zahl`);
    return v;
  };
  const price = dec(f.price, "Preis");
  const url = f.url.trim();
  const safe = url ? safeExternalUrl(url) : null;
  if (url && !safe) errors.push("Link: nur https-Adressen ohne Zugangsdaten");
  const dims: Record<string, number> = {};
  for (const [k, v] of Object.entries(f.dims)) {
    const n = toNumber(v);
    if (n) dims[k] = n;
  }
  const offered = f.exact
    ? specFromLine(line)
    : { ...specFromLine(line), gradeId: f.gradeId || null, condition: f.condition.trim() || null, tolerance: f.tolerance.trim() || null, certificate: f.certificate || null, dims };
  const fxRate = f.currency !== "EUR" ? dec(f.fxRate, "Kurs") : null;
  const minQty = dec(f.minQty, "Mindestmenge");
  const lead = f.leadDays.trim() ? Number(f.leadDays) : null;
  if (lead !== null && (!Number.isInteger(lead) || lead < 0)) errors.push("Lieferzeit: ganze Tage");
  const extras = f.extras.filter((e) => e.label.trim() || e.amount.trim()).map((e) => ({ label: e.label.trim() || "Zuschlag", amount: dec(e.amount, `Zuschlag ${e.label}`) ?? "" }));
  const parsed = OfferSchema.safeParse({
    id: prev?.id ?? newId(),
    demandLineId: line.id,
    supplierId,
    originalTitle: f.title.trim(),
    url: safe?.href ?? null,
    urlQuality: safe ? f.urlQuality : null,
    offered,
    priceAmount: price,
    priceUnit: f.priceUnit,
    currency: f.currency,
    fx: f.currency !== "EUR" && fxRate ? { eurPerUnit: fxRate, source: f.fxSource.trim() || "Nutzereingabe", date: f.fxDate || new Date().toISOString().slice(0, 10) } : null,
    taxBasis: f.taxBasis,
    vatRatePercent: f.taxBasis === "GROSS" ? dec(f.vat, "USt") : null,
    saleMode: f.saleMode,
    barLengthMm: toNumber(f.barLength),
    kerfMm: f.kerf.trim() ? toNumber(f.kerf) : null,
    cutting: f.saleMode === "WHOLE_BAR" && f.cutting === "UNKNOWN" ? "NONE" : f.cutting,
    cutCostPerCut: f.cutting === "PER_CUT" ? dec(f.cutCost, "Schnittkosten") : null,
    minQty: minQty ? { value: minQty, unit: f.minQtyUnit } : null,
    billingKgPerM: dec(f.billingKgPerM, "Abrechnungsgewicht"),
    billingKgPerPiece: dec(f.billingKgPerPiece, "Abrechnungsgewicht je Stück"),
    positionCosts: extras.filter((e) => e.amount),
    stockStatus: f.stock,
    stockQtyText: f.stockText.trim() || null,
    shipReadiness: f.ship.trim() || null,
    leadTimeDays: lead,
    source: "MANUAL",
    fetchedAt: prev?.fetchedAt ?? new Date().toISOString(),
    validUntil: f.validUntil || null,
    evidence: f.evidence.trim().slice(0, 1000),
    verification: "VERIFIED_BY_USER",
    notes: f.notes.trim().slice(0, 1000),
  });
  if (!parsed.success) errors.push(...parsed.error.issues.slice(0, 3).map((i) => `${i.path.join(".")}: ${i.message}`));
  return { offer: errors.length === 0 && parsed.success ? parsed.data : null, errors };
}

export function OfferDialog({
  open, onClose, line, supplier, offer, requestId, onSaved, onDeleted,
}: {
  open: boolean;
  onClose: () => void;
  line: DemandLine;
  supplier: Supplier;
  offer: Offer | null;
  requestId: string;
  onSaved: (o: Offer) => void;
  onDeleted: (id: string) => void;
}) {
  const [f, setF] = useState<Form>(() => toForm(line, offer));
  const [errors, setErrors] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [verifyMsg, setVerifyMsg] = useState<string | null>(null);
  const set = <K extends keyof Form>(k: K, v: Form[K]) => setF((p) => ({ ...p, [k]: v }));

  const preview = build(line, supplier.id, f, offer);
  const calc = preview.offer ? calcPosition(line, preview.offer) : null;
  const match = preview.offer ? matchOffer(line, preview.offer.offered) : null;

  async function save() {
    const { offer: o, errors: e } = build(line, supplier.id, f, offer);
    setErrors(e);
    if (!o) return;
    setBusy(true);
    const res = await fetch(`/api/requests/${requestId}/offers`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ offer: o }) });
    const b = await res.json();
    setBusy(false);
    if (!res.ok) return setErrors([b.error ?? "Speichern fehlgeschlagen", ...(b.details ?? []).map((d: { path: string; message: string }) => `${d.path}: ${d.message}`)]);
    onSaved(b);
    onClose();
  }

  async function remove() {
    if (!offer) return;
    setBusy(true);
    await fetch(`/api/requests/${requestId}/offers/${offer.id}`, { method: "DELETE" });
    setBusy(false);
    onDeleted(offer.id);
    onClose();
  }

  async function verify() {
    setVerifyMsg("Prüfe …");
    const res = await fetch("/api/verify-product", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ supplierId: supplier.id, url: f.url }) });
    const b = await res.json();
    if (!res.ok) return setVerifyMsg(b.error ?? "Prüfung fehlgeschlagen");
    if (b.ok) {
      setVerifyMsg(`${b.message} Gefunden: ${b.title ?? "?"} – ${b.priceAmount} ${b.priceCurrency ?? ""} (Einheit ${b.priceUnitCode ?? "?"}, ${b.taxIncluded === true ? "brutto" : b.taxIncluded === false ? "netto" : "Steuer unklar"}). Werte bitte selbst übernehmen.`);
    } else setVerifyMsg(b.message);
  }

  const uid = `od-${line.id}-${supplier.id}`;
  return (
    <Dialog open={open} onClose={onClose} title={`${offer ? "Angebot bearbeiten" : "Angebot erfassen"}: ${supplier.name}`} wide>
      <div className="space-y-5">
        <p className="text-sm">
          Position: <strong>{lineTitle(line)}</strong>
        </p>

        <section className="space-y-2">
          <Checkbox
            checked={f.exact}
            onChange={(v) => set("exact", v)}
            label="Angebot entspricht exakt der Anforderung"
            description="Werkstoff, Abmessung, Lieferzustand, Toleranz und Zeugnis laut Angebot geprüft."
          />
          {!f.exact && (
            <div className="grid grid-cols-2 gap-3 rounded-md border border-line p-3 sm:grid-cols-3">
              <Field label="Angebotener Werkstoff" htmlFor={`${uid}-g`}>
                <Select id={`${uid}-g`} value={f.gradeId} onChange={(e) => set("gradeId", e.target.value)}>
                  <option value="">nicht angegeben</option>
                  {GRADES.map((g) => (
                    <option key={g.id} value={g.id}>{g.name}</option>
                  ))}
                </Select>
              </Field>
              {line.shape && REQUIRED_DIMS[line.shape].map((k) => (
                <Field key={k} label={`${DIM_LABEL[k]} (mm)`} htmlFor={`${uid}-d${k}`}>
                  <Input id={`${uid}-d${k}`} inputMode="decimal" value={f.dims[k] ?? ""} onChange={(e) => set("dims", { ...f.dims, [k]: e.target.value })} />
                </Field>
              ))}
              <Field label="Lieferzustand" htmlFor={`${uid}-c`}>
                <Input id={`${uid}-c`} value={f.condition} onChange={(e) => set("condition", e.target.value)} placeholder="leer = nicht angegeben" />
              </Field>
              <Field label="Toleranz" htmlFor={`${uid}-t`}>
                <Input id={`${uid}-t`} value={f.tolerance} onChange={(e) => set("tolerance", e.target.value)} />
              </Field>
              <Field label="Zeugnis" htmlFor={`${uid}-z`}>
                <Select id={`${uid}-z`} value={f.certificate} onChange={(e) => set("certificate", e.target.value)}>
                  <option value="">nicht angegeben</option>
                  <option value="2.2">2.2</option>
                  <option value="3.1">3.1</option>
                  <option value="3.2">3.2</option>
                </Select>
              </Field>
            </div>
          )}
        </section>

        <section className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          <Field label="Preis" htmlFor={`${uid}-p`} className="col-span-2 sm:col-span-1">
            <Input id={`${uid}-p`} inputMode="decimal" value={f.price} onChange={(e) => set("price", e.target.value)} placeholder="leer = unbekannt" className="num" />
          </Field>
          <Field label="Preiseinheit" htmlFor={`${uid}-u`}>
            <Select id={`${uid}-u`} value={f.priceUnit ?? "M"} onChange={(e) => set("priceUnit", e.target.value as Form["priceUnit"])}>
              {PRICE_UNITS.map((u) => (
                <option key={u} value={u}>{PRICE_UNIT_LABEL[u]}</option>
              ))}
            </Select>
          </Field>
          <Field label="Netto/Brutto" htmlFor={`${uid}-tax`}>
            <Select id={`${uid}-tax`} value={f.taxBasis} onChange={(e) => set("taxBasis", e.target.value as Form["taxBasis"])}>
              <option value="NET">netto</option>
              <option value="GROSS">brutto</option>
              <option value="UNKNOWN">unklar</option>
            </Select>
          </Field>
          {f.taxBasis === "GROSS" ? (
            <Field label="USt-Satz %" htmlFor={`${uid}-vat`}>
              <Input id={`${uid}-vat`} inputMode="decimal" value={f.vat} onChange={(e) => set("vat", e.target.value)} />
            </Field>
          ) : (
            <Field label="Währung" htmlFor={`${uid}-cur`}>
              <Select id={`${uid}-cur`} value={f.currency} onChange={(e) => set("currency", e.target.value)}>
                {["EUR", "CZK", "PLN", "CHF", "HUF"].map((c) => (
                  <option key={c} value={c}>{c}</option>
                ))}
              </Select>
            </Field>
          )}
          {f.taxBasis === "GROSS" && (
            <Field label="Währung" htmlFor={`${uid}-cur2`}>
              <Select id={`${uid}-cur2`} value={f.currency} onChange={(e) => set("currency", e.target.value)}>
                {["EUR", "CZK", "PLN", "CHF", "HUF"].map((c) => (
                  <option key={c} value={c}>{c}</option>
                ))}
              </Select>
            </Field>
          )}
          {f.currency !== "EUR" && (
            <>
              <Field label={`Kurs: EUR je 1 ${f.currency}`} htmlFor={`${uid}-fx`} hint="Ohne Kurs kein vergleichbarer EUR-Preis">
                <Input id={`${uid}-fx`} inputMode="decimal" value={f.fxRate} onChange={(e) => set("fxRate", e.target.value)} />
              </Field>
              <Field label="Kursquelle" htmlFor={`${uid}-fxs`}>
                <Input id={`${uid}-fxs`} value={f.fxSource} onChange={(e) => set("fxSource", e.target.value)} placeholder="z. B. Bankkurs" />
              </Field>
              <Field label="Kursdatum" htmlFor={`${uid}-fxd`}>
                <Input id={`${uid}-fxd`} type="date" value={f.fxDate} onChange={(e) => set("fxDate", e.target.value)} />
              </Field>
            </>
          )}
        </section>

        <section className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          <Field label="Abnahme" htmlFor={`${uid}-sm`}>
            <Select id={`${uid}-sm`} value={f.saleMode} onChange={(e) => set("saleMode", e.target.value as Form["saleMode"])}>
              {SALE_MODES.map((s) => (
                <option key={s} value={s}>{SALE_MODE_LABEL[s]}</option>
              ))}
            </Select>
          </Field>
          {line.shape !== "PLATE" && (
            <Field label={f.saleMode === "WHOLE_BAR" ? "Stangenlänge (mm)" : "max. Lagerlänge (mm)"} htmlFor={`${uid}-bl`}>
              <Input id={`${uid}-bl`} inputMode="numeric" value={f.barLength} onChange={(e) => set("barLength", e.target.value)} placeholder="z. B. 6000" />
            </Field>
          )}
          {f.saleMode !== "WHOLE_BAR" && (
            <Field label="Zuschnitt" htmlFor={`${uid}-cut`}>
              <Select id={`${uid}-cut`} value={f.cutting} onChange={(e) => set("cutting", e.target.value as Form["cutting"])}>
                {CUTTING_STATUS.map((c) => (
                  <option key={c} value={c}>{CUT_LABEL[c]}</option>
                ))}
              </Select>
            </Field>
          )}
          {f.cutting === "PER_CUT" && (
            <Field label="€ je Schnitt (netto)" htmlFor={`${uid}-cc`}>
              <Input id={`${uid}-cc`} inputMode="decimal" value={f.cutCost} onChange={(e) => set("cutCost", e.target.value)} />
            </Field>
          )}
          <Field label="Schnittbreite (mm)" htmlFor={`${uid}-kerf`} hint="leer = unbekannt">
            <Input id={`${uid}-kerf`} inputMode="decimal" value={f.kerf} onChange={(e) => set("kerf", e.target.value)} />
          </Field>
          <Field label="Mindestmenge" htmlFor={`${uid}-mq`}>
            <div className="flex gap-1">
              <Input id={`${uid}-mq`} inputMode="decimal" value={f.minQty} onChange={(e) => set("minQty", e.target.value)} />
              <Select aria-label="Einheit Mindestmenge" value={f.minQtyUnit} onChange={(e) => set("minQtyUnit", e.target.value as Form["minQtyUnit"])} className="w-20">
                <option value="m">m</option>
                <option value="kg">kg</option>
                <option value="piece">Stk</option>
              </Select>
            </div>
          </Field>
          {line.shape === "PLATE" ? (
            <Field label="Abrechnungsgewicht kg/Stk" htmlFor={`${uid}-bw`} hint="Vorrang vor theoretischem Gewicht">
              <Input id={`${uid}-bw`} inputMode="decimal" value={f.billingKgPerPiece} onChange={(e) => set("billingKgPerPiece", e.target.value)} />
            </Field>
          ) : (
            <Field label="Abrechnungsgewicht kg/m" htmlFor={`${uid}-bw`} hint="Vorrang vor theoretischem Gewicht">
              <Input id={`${uid}-bw`} inputMode="decimal" value={f.billingKgPerM} onChange={(e) => set("billingKgPerM", e.target.value)} />
            </Field>
          )}
        </section>

        <section className="space-y-2">
          <p className="text-sm font-medium">Positionsbezogene Zuschläge (bestätigt, netto)</p>
          {f.extras.map((x, i) => (
            <div key={i} className="flex gap-2">
              <Input aria-label="Bezeichnung Zuschlag" value={x.label} onChange={(e) => set("extras", f.extras.map((y, j) => (j === i ? { ...y, label: e.target.value } : y)))} placeholder="z. B. Legierungszuschlag" />
              <Input aria-label="Betrag Zuschlag" inputMode="decimal" value={x.amount} onChange={(e) => set("extras", f.extras.map((y, j) => (j === i ? { ...y, amount: e.target.value } : y)))} className="w-32" placeholder="€" />
              <Button size="sm" variant="ghost" aria-label="Zuschlag entfernen" onClick={() => set("extras", f.extras.filter((_, j) => j !== i))}>
                <Trash2 size={14} aria-hidden />
              </Button>
            </div>
          ))}
          <Button size="sm" variant="ghost" onClick={() => set("extras", [...f.extras, { label: "", amount: "" }])}>+ Zuschlag</Button>
        </section>

        <section className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          <Field label="Bestand" htmlFor={`${uid}-st`}>
            <Select id={`${uid}-st`} value={f.stock} onChange={(e) => set("stock", e.target.value as Form["stock"])}>
              {STOCK_STATUS.map((s) => (
                <option key={s} value={s}>{STOCK_LABEL[s]}</option>
              ))}
            </Select>
          </Field>
          <Field label="Bestand (Text)" htmlFor={`${uid}-stt`}>
            <Input id={`${uid}-stt`} value={f.stockText} onChange={(e) => set("stockText", e.target.value)} placeholder="z. B. 12 m lagernd" />
          </Field>
          <Field label="Versandbereitschaft" htmlFor={`${uid}-ship`}>
            <Input id={`${uid}-ship`} value={f.ship} onChange={(e) => set("ship", e.target.value)} placeholder="laut Händler" />
          </Field>
          <Field label="Lieferzeit (Tage)" htmlFor={`${uid}-lead`} hint="nur wenn bestätigt">
            <Input id={`${uid}-lead`} inputMode="numeric" value={f.leadDays} onChange={(e) => set("leadDays", e.target.value)} />
          </Field>
        </section>

        <section className="grid grid-cols-1 gap-3 sm:grid-cols-[1fr_180px]">
          <Field label="Produktlink beim Händler" htmlFor={`${uid}-url`} hint="https-Link zum Artikel, zur Maßpreisliste oder Kategorie">
            <Input id={`${uid}-url`} type="url" value={f.url} onChange={(e) => set("url", e.target.value)} placeholder="https://…" />
          </Field>
          <Field label="Linktyp" htmlFor={`${uid}-uq`}>
            <Select id={`${uid}-uq`} value={f.urlQuality} onChange={(e) => set("urlQuality", e.target.value)}>
              {URL_QUALITY.map((q) => (
                <option key={q} value={q}>{URL_QUALITY_LABEL[q]}</option>
              ))}
            </Select>
          </Field>
          {f.url && (
            <div className="sm:col-span-2">
              <Button size="sm" variant="ghost" onClick={verify}>Produktlink automatisch prüfen (nur freigegebene Händler)</Button>
              {verifyMsg && <p className="mt-1 text-xs text-muted" role="status">{verifyMsg}</p>}
            </div>
          )}
          <Field label="Artikelbezeichnung laut Händler" htmlFor={`${uid}-title`}>
            <Input id={`${uid}-title`} value={f.title} onChange={(e) => set("title", e.target.value)} />
          </Field>
          <Field label="Gültig bis" htmlFor={`${uid}-valid`}>
            <Input id={`${uid}-valid`} type="date" value={f.validUntil} onChange={(e) => set("validUntil", e.target.value)} />
          </Field>
          <Field label="Beleg (z. B. Angebotsnummer, Datum)" htmlFor={`${uid}-ev`} className="sm:col-span-2">
            <Input id={`${uid}-ev`} value={f.evidence} onChange={(e) => set("evidence", e.target.value)} />
          </Field>
          <Field label="Notiz" htmlFor={`${uid}-n`} className="sm:col-span-2">
            <Textarea id={`${uid}-n`} rows={2} value={f.notes} onChange={(e) => set("notes", e.target.value)} />
          </Field>
        </section>

        <section className="rounded-md border border-line bg-paper/60 p-3 text-sm" aria-live="polite">
          <p className="font-semibold">Vorschau</p>
          {calc ? (
            <div className="num space-y-1">
              <p>
                Positionspreis: <strong>{calc.total ? formatEur(calc.total) : "nicht bestimmbar"}</strong>
                {calc.eurPerKg && ` · ${formatNum(calc.eurPerKg, 2)} €/kg`}
                {calc.eurPerM && ` · ${formatNum(calc.eurPerM, 2)} €/m`}
                {match && <Badge tone={match.status === "EXACT" ? "ok" : match.status === "MISMATCH" ? "err" : "warn"} className="ml-2">{MATCH_LABEL[match.status]}</Badge>}
              </p>
              {calc.issues.map((i, k) => (
                <p key={k} className={i.severity === "error" ? "text-err" : "text-warn"}>{i.message}</p>
              ))}
            </div>
          ) : (
            <p className="text-muted">Eingaben unvollständig.</p>
          )}
        </section>

        {errors.length > 0 && (
          <Notice tone="err" title="Bitte korrigieren">
            <ul className="list-disc pl-4">{errors.map((e, i) => <li key={i}>{e}</li>)}</ul>
          </Notice>
        )}
        <div className="flex flex-wrap justify-between gap-2">
          {offer ? (
            <Button variant="danger" onClick={remove} disabled={busy}>
              <Trash2 size={14} aria-hidden /> Angebot löschen
            </Button>
          ) : <span />}
          <div className="flex gap-2">
            <Button variant="ghost" onClick={onClose}>Abbrechen</Button>
            <Button variant="primary" onClick={save} disabled={busy}>Speichern</Button>
          </div>
        </div>
      </div>
    </Dialog>
  );
}
