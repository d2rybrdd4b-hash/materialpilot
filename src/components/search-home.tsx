"use client";

import Image from "next/image";
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import Link from "next/link";
import { ArrowRight, ListPlus, Pencil, Tags, Map as MapIcon, ListChecks } from "lucide-react";
import { parseLine } from "@/domain/material/parse";
import { confirmLine, validateLine } from "@/domain/material/validate";
import { emptyLine, GROUP_LABEL, SHAPE_LABEL, SHAPES, type DemandLine, type MaterialGroup, type Shape } from "@/domain/material/types";
import { gradeById } from "@/domain/material/catalog";
import { dimsLabel } from "@/domain/material/geometry";
import { specFromLine } from "@/domain/matching/match";
import type { Delivery, Settings } from "@/domain/request";
import type { DataMode } from "@/domain/offer/types";
import { EHG_ID } from "@/domain/supplier";
import { AssetIcon, Badge, Button, Card, Checkbox, Field, Input, Notice, Select, cx } from "./ui";
import { IssueList, LineEditor, RecognitionBadge } from "./line-editor";
import { lineTitle, newId, qtyLabel, toDecString } from "./format";
import { DeliveryFields, ModePicker } from "./request-options";
import { appendDraft } from "./draft";
import { asset, compareHref } from "./paths";

const CATEGORIES: Array<{ group: MaterialGroup; img: string }> = [
  { group: "STEEL", img: asset("/assets/photos/steel.webp") },
  { group: "STAINLESS", img: asset("/assets/photos/stainless.webp") },
  { group: "ALUMINIUM", img: asset("/assets/photos/aluminium.webp") },
  { group: "CAST", img: asset("/assets/photos/cast-iron.webp") },
];
const SHAPE_ICON: Record<Shape, string> = { ROUND: "round", SQUARE: "square", FLAT: "flat", TUBE: "pipe", HEX: "hex", PLATE: "plate" };

export function SearchHome({ settings }: { settings: Settings }) {
  const router = useRouter();
  const [text, setText] = useState("");
  const [line, setLine] = useState<DemandLine | null>(null);
  const [editing, setEditing] = useState(false);
  const [group, setGroup] = useState<MaterialGroup | null>(null);
  const [delivery, setDelivery] = useState<Delivery>(settings.delivery);
  const [mode, setMode] = useState<DataMode>(settings.dataMode === "RESEARCH" ? "DEMO" : settings.dataMode);
  const [ehg, setEhg] = useState({ amount: "", unit: "M" as "M" | "KG" | "100KG", tax: "NET" as "NET" | "GROSS" });
  const [checked, setChecked] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  const current = useMemo(() => line ?? (text.trim() ? parseLine(text, "draft") : null), [line, text]);

  const startStructured = (patch: Partial<DemandLine> = {}) => {
    const base = current ?? emptyLine(newId());
    setLine(validateLine({ ...base, ...patch }));
    setEditing(true);
  };

  const ready = current && current.recognition !== "ERROR" && (current.recognition === "CONFIRMED" || checked);

  async function compare() {
    if (!current) return;
    setErr(null);
    if (current.recognition === "ERROR") return setErr("Bitte zuerst die markierten Angaben ergänzen.");
    if (current.recognition === "UNCERTAIN" && !checked) return setErr("Bitte bestätigen, dass Sie die erkannten Angaben geprüft haben.");
    const ehgAmount = toDecString(ehg.amount);
    if (mode === "MANUAL" && ehg.amount && !ehgAmount) return setErr("EHG-Referenzpreis ist keine gültige Zahl.");
    setBusy(true);
    try {
      const l = confirmLine({ ...current, id: current.id === "draft" ? newId() : current.id });
      const res = await fetch("/api/requests", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: lineTitle(l), dataMode: mode, delivery, lines: [l] }),
      });
      const body = await res.json();
      if (!res.ok) throw new Error(body.error ?? "Speichern fehlgeschlagen");
      if (mode === "MANUAL" && ehgAmount) {
        await fetch(`/api/requests/${body.id}/offers`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            offer: {
              id: newId(), demandLineId: l.id, supplierId: EHG_ID, offered: specFromLine(l), priceAmount: ehgAmount, priceUnit: ehg.unit,
              taxBasis: ehg.tax, vatRatePercent: ehg.tax === "GROSS" ? "19" : null, saleMode: "CUT_TO_LENGTH", cutting: "UNKNOWN",
              source: "MANUAL", fetchedAt: new Date().toISOString(), evidence: "EHG-Referenzpreis bei Suche eingegeben", verification: "VERIFIED_BY_USER",
            },
          }),
        });
      }
      router.push(compareHref(body.id, mode === "DEMO"));
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Fehler");
      setBusy(false);
    }
  }

  function addToList() {
    if (!current) return;
    appendDraft(validateLine({ ...current, id: newId() }));
    router.push("/sammelbestellung");
  }

  return (
    <div className="space-y-6">
      <section className="relative overflow-hidden rounded-lg bg-night text-white">
        <Image src={asset("/assets/photos/hero-warehouse.webp")} alt="" fill priority sizes="(max-width: 1280px) 100vw, 1280px" className="object-cover object-right opacity-45" />
        <div className="absolute inset-0 bg-gradient-to-r from-night via-night/85 to-night/30" aria-hidden />
        <div className="relative space-y-4 px-5 py-6 sm:px-8 sm:py-8">
          <div>
            <h1 className="text-xl font-bold text-white sm:text-3xl">Dein Material. Dein Preisvorteil.</h1>
            <p className="mt-1 max-w-2xl text-sm text-white/80">Vergleichen. Beim Händler bestellen.</p>
          </div>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              compare();
            }}
            className="flex max-w-3xl flex-col gap-2 sm:flex-row"
          >
            <label htmlFor="q" className="sr-only">
              Material suchen (Freitext)
            </label>
            <Input
              id="q"
              value={text}
              onChange={(e) => {
                setText(e.target.value);
                setLine(null);
                setEditing(false);
                setChecked(false);
              }}
              placeholder="z. B. 16MnCr5 rund 80, 6 m"
              autoComplete="off"
              className="min-h-12 border-white/20 text-base"
            />
            <Button type="submit" variant="primary" size="lg" disabled={busy || !current} className="whitespace-nowrap border-[#9BCBC7]/40 sm:w-auto">
              Preise vergleichen <ArrowRight size={18} aria-hidden />
            </Button>
          </form>
          <p className="text-xs text-white/70">
            <span className="hidden sm:inline">Beispiele:{" "}
            {["16MnCr5 rund 80, 6 m", "42CrMo4+QT Ø30 4 x 3 m", "GG25 Ø160 2,4 m", "Flach 50x10 S235JR 4x 2000mm"].map((ex, i) => (
              <button key={ex} type="button" className="mx-0.5 underline decoration-white/40 hover:text-white" onClick={() => { setText(ex); setLine(null); setChecked(false); }}>
                {ex}
                {i < 3 ? "," : ""}
              </button>
            ))}
            {" "}·{" "}</span>
            <button type="button" className="underline decoration-white/40 hover:text-white" onClick={() => startStructured()}>
              strukturiert eingeben
            </button>
          </p>
        </div>
      </section>

      {/* Schnellzugriff: Icons statt Text */}
      <nav aria-label="Schnellzugriff" className="grid grid-cols-3 gap-2 sm:gap-3">
        {[
          { href: text.trim() ? `/preise?q=${encodeURIComponent(text.trim())}` : "/preise", icon: Tags, label: "Shop-Preise", sub: "lesen & bestellen" },
          { href: "/preise#karte", icon: MapIcon, label: "Karte", sub: "Händler in der Nähe" },
          { href: "/sammelbestellung", icon: ListChecks, label: "Liste", sub: "mehrere Positionen" },
        ].map((t) => (
          <Link key={t.label} href={t.href} className="group flex flex-col items-center gap-1 rounded-xl bg-white p-3 text-center ring-1 ring-line hover:ring-petrol sm:flex-row sm:gap-3 sm:p-4 sm:text-left" data-testid={`tile-${t.label}`}>
            <span className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-petrol-soft text-petrol group-hover:bg-petrol group-hover:text-white"><t.icon size={22} aria-hidden /></span>
            <span>
              <span className="block text-sm font-semibold sm:text-base">{t.label}</span>
              <span className="hidden text-xs text-muted sm:block">{t.sub}</span>
            </span>
          </Link>
        ))}
      </nav>

      {current && (
        <Card className="p-4 sm:p-5" aria-label="Erkannte Position" data-testid="parse-preview">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-lg">{lineTitle(current)}</h2>
                <RecognitionBadge line={current} />
                {current.gradeCandidate && <Badge tone="warn">Werkstoff nur Vorschlag</Badge>}
              </div>
              <dl className="flex flex-wrap gap-x-5 gap-y-1 text-sm text-muted">
                <div><dt className="inline">Werkstoff: </dt><dd className="inline text-graphite">{gradeById(current.gradeId)?.name ?? "?"}{current.materialNumber ? ` (${current.materialNumber})` : ""}</dd></div>
                <div><dt className="inline">Abmessung: </dt><dd className="inline text-graphite">{current.shape ? `${SHAPE_LABEL[current.shape]} ${dimsLabel(current.shape, current.dims)}` : "?"}</dd></div>
                <div><dt className="inline">Menge: </dt><dd className="inline text-graphite">{qtyLabel(current)}</dd></div>
                {current.condition && <div><dt className="inline">Zustand: </dt><dd className="inline text-graphite">{current.condition}</dd></div>}
              </dl>
            </div>
            {!editing && (
              <Button variant="secondary" size="sm" onClick={() => startStructured()}>
                <Pencil size={14} aria-hidden /> Angaben bearbeiten
              </Button>
            )}
          </div>
          <div className="mt-3">
            <IssueList line={current} />
          </div>
          {editing && line && (
            <div className="mt-4 border-t border-line pt-4">
              <LineEditor line={line} onChange={setLine} groupFilter={group} />
            </div>
          )}
          {current.recognition === "UNCERTAIN" && (
            <div className="mt-4 rounded-md bg-warn-soft px-3 py-2">
              <Checkbox checked={checked} onChange={setChecked} label="Ich habe die erkannten Angaben geprüft und möchte damit vergleichen." />
            </div>
          )}
        </Card>
      )}

      <div className="grid gap-6 lg:grid-cols-[1fr_380px]">
        <div className="space-y-6">
          <section aria-labelledby="cat-h">
            <h2 id="cat-h" className="mb-3 text-base">Materialgruppe</h2>
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              {CATEGORIES.map((c) => (
                <button
                  key={c.group}
                  type="button"
                  aria-pressed={group === c.group}
                  onClick={() => {
                    const next = group === c.group ? null : c.group;
                    setGroup(next);
                    const g = gradeById(current?.gradeId);
                    startStructured(next && g && g.group !== next ? { gradeId: null } : {});
                  }}
                  className={cx("group overflow-hidden rounded-lg border bg-white text-left transition-colors", group === c.group ? "border-petrol ring-2 ring-petrol/30" : "border-line hover:border-petrol")}
                >
                  <div className="relative aspect-[16/9] bg-paper">
                    <Image src={c.img} alt="" fill sizes="(max-width: 640px) 50vw, 200px" className="object-cover" />
                  </div>
                  <span className="block px-3 py-2 text-sm font-medium">{GROUP_LABEL[c.group]}</span>
                </button>
              ))}
            </div>
          </section>
          <section aria-labelledby="shape-h">
            <h2 id="shape-h" className="mb-3 text-base">Form</h2>
            <div className="grid grid-cols-3 gap-2 sm:grid-cols-6">
              {SHAPES.map((s) => (
                <button
                  key={s}
                  type="button"
                  aria-pressed={current?.shape === s}
                  onClick={() => startStructured({ shape: s, dims: current?.shape === s ? current.dims : {} })}
                  className={cx("flex flex-col items-center gap-1.5 rounded-lg border bg-white px-2 py-3 text-sm", current?.shape === s ? "border-petrol text-petrol-dark ring-2 ring-petrol/30" : "border-line text-graphite hover:border-petrol")}
                >
                  <AssetIcon name={SHAPE_ICON[s]} size={30} />
                  {SHAPE_LABEL[s]}
                </button>
              ))}
            </div>
          </section>
        </div>

        <Card className="space-y-4 p-4" aria-label="Lieferort und Datenmodus">
          <DeliveryFields value={delivery} onChange={setDelivery} />
          <p className="text-xs text-muted">Suchgebiet: {settings.searchArea.join(", ")} (änderbar in den Einstellungen)</p>
          <ModePicker value={mode} onChange={setMode} />
          {mode === "MANUAL" && (
            <fieldset className="space-y-2 rounded-md border border-line p-3">
              <legend className="px-1 text-sm font-medium">EHG-Referenzpreis (optional)</legend>
              <div className="grid grid-cols-3 gap-2">
                <Field label="Preis" htmlFor="ehg-a" className="col-span-1">
                  <Input id="ehg-a" inputMode="decimal" value={ehg.amount} onChange={(e) => setEhg({ ...ehg, amount: e.target.value })} placeholder="z. B. 45,90" className="num" />
                </Field>
                <Field label="Einheit" htmlFor="ehg-u">
                  <Select id="ehg-u" value={ehg.unit} onChange={(e) => setEhg({ ...ehg, unit: e.target.value as typeof ehg.unit })}>
                    <option value="M">€/m</option>
                    <option value="KG">€/kg</option>
                    <option value="100KG">€/100 kg</option>
                  </Select>
                </Field>
                <Field label="Basis" htmlFor="ehg-t">
                  <Select id="ehg-t" value={ehg.tax} onChange={(e) => setEhg({ ...ehg, tax: e.target.value as typeof ehg.tax })}>
                    <option value="NET">netto</option>
                    <option value="GROSS">brutto (19 %)</option>
                  </Select>
                </Field>
              </div>
              <p className="text-xs text-muted">Eigener Preis aus Angebot oder Warenkorb. Abnahme, Zuschnitt und Fracht ergänzen Sie im Vergleich.</p>
            </fieldset>
          )}
          {err && <Notice tone="err">{err}</Notice>}
          <div className="flex flex-col gap-2">
            <Button variant="primary" size="lg" onClick={compare} disabled={busy || !ready}>
              Preise vergleichen <ArrowRight size={18} aria-hidden />
            </Button>
            <Button variant="secondary" onClick={addToList} disabled={!current}>
              <ListPlus size={16} aria-hidden /> Zur Sammelbestellung hinzufügen
            </Button>
          </div>
        </Card>
      </div>
    </div>
  );
}
