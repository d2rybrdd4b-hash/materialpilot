"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { ArrowRight, Copy, FileUp, Pencil, Plus, Trash2, ChevronUp } from "lucide-react";
import { parseLines } from "@/domain/material/parse";
import { confirmLine, validateLine } from "@/domain/material/validate";
import { demandFromCsv } from "@/domain/csv";
import { emptyLine, type DemandLine } from "@/domain/material/types";
import type { Delivery, Settings } from "@/domain/request";
import type { DataMode } from "@/domain/offer/types";
import { Badge, Button, Card, Checkbox, Field, Input, Notice, Tabs, Textarea } from "./ui";
import { IssueList, LineEditor, RecognitionBadge } from "./line-editor";
import { lineTitle, newId, qtyLabel } from "./format";
import { clearDraft, loadDraft, saveDraft } from "./draft";
import { DeliveryFields, ModePicker } from "./request-options";
import { compareHref } from "./paths";

const MAX_UPLOAD = 10 * 1024 * 1024;
const IMG_TYPES = ["image/png", "image/jpeg"];

type ImportTab = "text" | "csv" | "file";

export function BulkOrder({ settings, editId }: { settings: Settings; editId: string | null }) {
  const router = useRouter();
  const [lines, setLines] = useState<DemandLine[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [open, setOpen] = useState<string | null>(null);
  const [tab, setTab] = useState<ImportTab>("text");
  const [importText, setImportText] = useState("");
  const [preview, setPreview] = useState<DemandLine[] | null>(null);
  const [file, setFile] = useState<{ url: string; type: string; name: string } | null>(null);
  const [fileErr, setFileErr] = useState<string | null>(null);
  const [name, setName] = useState("Sammelbestellung");
  const [delivery, setDelivery] = useState<Delivery>(settings.delivery);
  const [mode, setMode] = useState<DataMode>(settings.dataMode === "RESEARCH" ? "DEMO" : settings.dataMode);
  const [confirmed, setConfirmed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const csvRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    // Laden aus localStorage bzw. bestehender Anfrage (einmalig nach dem Mount)
    let cancelled = false;
    (async () => {
      if (editId) {
        const res = await fetch(`/api/requests/${editId}`);
        if (res.ok) {
          const b = await res.json();
          if (!cancelled) {
            setLines(b.request.lines);
            setName(b.request.name);
            setDelivery(b.request.delivery);
            setMode(b.request.dataMode);
          }
        }
      } else if (!cancelled) setLines(loadDraft());
      if (!cancelled) setLoaded(true);
    })();
    return () => {
      cancelled = true;
    };
  }, [editId]);

  useEffect(() => {
    if (loaded && !editId) saveDraft(lines);
  }, [lines, loaded, editId]);

  useEffect(() => () => {
    if (file) URL.revokeObjectURL(file.url);
  }, [file]);

  const update = (next: DemandLine[]) => {
    setLines(next);
    setConfirmed(false);
  };
  const replace = (l: DemandLine) => update(lines.map((x) => (x.id === l.id ? l : x)));

  function recognize() {
    const parsed = parseLines(importText, () => newId());
    setPreview(parsed);
  }

  async function onCsv(f: File | undefined) {
    setFileErr(null);
    if (!f) return;
    if (f.size > 1024 * 1024) return setFileErr("CSV-Datei ist größer als 1 MB.");
    if (!/\.(csv|txt)$/i.test(f.name)) return setFileErr("Bitte eine .csv- oder .txt-Datei wählen.");
    const text = await f.text();
    setPreview(demandFromCsv(text, () => newId()));
  }

  function onFile(f: File | undefined) {
    setFileErr(null);
    if (!f) return;
    if (f.size > MAX_UPLOAD) return setFileErr("Datei ist größer als 10 MB.");
    if (![...IMG_TYPES, "application/pdf"].includes(f.type)) return setFileErr("Nur PNG, JPEG oder PDF erlaubt.");
    if (file) URL.revokeObjectURL(file.url);
    setFile({ url: URL.createObjectURL(f), type: f.type, name: f.name });
  }

  async function submit() {
    setErr(null);
    if (lines.length === 0) return setErr("Bitte mindestens eine Position anlegen.");
    if (lines.some((l) => l.recognition === "ERROR")) return setErr("Bitte zuerst alle als unvollständig markierten Positionen korrigieren.");
    if (!confirmed) return setErr("Bitte bestätigen Sie die Prüfung aller Positionen.");
    setBusy(true);
    try {
      const body = JSON.stringify({ name, dataMode: mode, delivery, lines: lines.map(confirmLine) });
      const res = await fetch(editId ? `/api/requests/${editId}` : "/api/requests", { method: editId ? "PUT" : "POST", headers: { "Content-Type": "application/json" }, body });
      const b = await res.json();
      if (!res.ok) throw new Error(b.error ?? "Speichern fehlgeschlagen");
      if (!editId) clearDraft();
      router.push(compareHref(b.id, mode === "DEMO"));
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Fehler");
      setBusy(false);
    }
  }

  const errors = lines.filter((l) => l.recognition === "ERROR").length;
  const uncertain = lines.filter((l) => l.recognition === "UNCERTAIN").length;

  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl">{editId ? "Anfrage bearbeiten" : "Sammelbestellung"}</h1>
          <p className="text-sm text-muted">Mehrere Positionen erfassen, prüfen und gemeinsam vergleichen. Eine Position wird im MVP immer komplett einem Händler zugeordnet.</p>
        </div>
        <div className="flex gap-2">
          <Badge tone="neutral">{lines.length} Positionen</Badge>
          {errors > 0 && <Badge tone="err">{errors} unvollständig</Badge>}
          {uncertain > 0 && <Badge tone="warn">{uncertain} unsicher</Badge>}
        </div>
      </header>

      <Card aria-label="Positionen">
        <div className="hidden grid-cols-[48px_1.4fr_1fr_1fr_130px_150px] gap-3 border-b border-line px-4 py-2 text-xs font-semibold uppercase tracking-wide text-muted md:grid">
          <span>Pos.</span>
          <span>Material</span>
          <span>Menge / Länge</span>
          <span>Eigenschaften</span>
          <span>Status</span>
          <span className="text-right">Aktionen</span>
        </div>
        {lines.length === 0 && <p className="px-4 py-6 text-sm text-muted">{loaded ? "Noch keine Positionen. Fügen Sie eine Zeile hinzu oder importieren Sie eine Liste." : "Lade …"}</p>}
        <ol>
          {lines.map((l, i) => (
            <li key={l.id} className="border-b border-line last:border-0" data-testid="bulk-line">
              <div className="grid grid-cols-[36px_1fr] gap-x-3 gap-y-1 px-4 py-3 md:grid-cols-[48px_1.4fr_1fr_1fr_130px_150px] md:items-center">
                <span className="num text-sm text-muted">{i + 1}</span>
                <div className="min-w-0">
                  <p className="font-medium">{lineTitle(l)}</p>
                  {l.originalText && <p className="truncate text-xs text-muted" title={l.originalText}>„{l.originalText}“</p>}
                </div>
                <span className="col-start-2 text-sm md:col-start-auto">{qtyLabel(l)}</span>
                <span className="col-start-2 text-sm text-muted md:col-start-auto">
                  {[l.condition, l.tolerance, l.certificate && `Zeugnis ${l.certificate}`, l.lengthRequired === "YES" && "Länge zwingend"].filter(Boolean).join(" · ") || "–"}
                </span>
                <span className="col-start-2 md:col-start-auto">
                  <RecognitionBadge line={l} />
                </span>
                <div className="col-start-2 flex gap-1 md:col-start-auto md:justify-end">
                  <Button size="sm" variant="ghost" onClick={() => setOpen(open === l.id ? null : l.id)} aria-expanded={open === l.id} aria-label={`Position ${i + 1} bearbeiten`}>
                    {open === l.id ? <ChevronUp size={15} aria-hidden /> : <Pencil size={15} aria-hidden />}
                  </Button>
                  <Button size="sm" variant="ghost" onClick={() => update([...lines.slice(0, i + 1), { ...l, id: newId() }, ...lines.slice(i + 1)])} aria-label={`Position ${i + 1} duplizieren`}>
                    <Copy size={15} aria-hidden />
                  </Button>
                  <Button size="sm" variant="ghost" onClick={() => update(lines.filter((x) => x.id !== l.id))} aria-label={`Position ${i + 1} löschen`}>
                    <Trash2 size={15} aria-hidden />
                  </Button>
                </div>
              </div>
              {(open === l.id || l.recognition !== "CONFIRMED") && (
                <div className="px-4 pb-3 md:pl-[76px]">
                  <IssueList line={l} compact={open !== l.id} />
                </div>
              )}
              {open === l.id && (
                <div className="border-t border-line bg-paper/50 px-4 py-4">
                  <LineEditor line={l} onChange={replace} />
                </div>
              )}
            </li>
          ))}
        </ol>
        <div className="border-t border-line px-4 py-3">
          <Button
            size="sm"
            onClick={() => {
              const l = validateLine(emptyLine(newId()));
              update([...lines, l]);
              setOpen(l.id);
            }}
          >
            <Plus size={15} aria-hidden /> Position hinzufügen
          </Button>
        </div>
      </Card>

      <Card className="p-4" aria-label="Import">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-base">Positionen importieren</h2>
          <Tabs
            label="Importart"
            value={tab}
            onChange={(t) => {
              setTab(t);
              setPreview(null);
            }}
            items={[
              { value: "text", label: "Text" },
              { value: "csv", label: "CSV" },
              { value: "file", label: "Foto / PDF" },
            ]}
          />
        </div>
        {tab === "text" && (
          <div className="space-y-2">
            <Field label="Eine Position pro Zeile" htmlFor="imp-text" hint="Dezimalkomma, Ø, x/×, alte Bezeichnungen (GG25) und Begriffe wie kulatina/płaskownik werden erkannt.">
              <Textarea id="imp-text" rows={5} value={importText} onChange={(e) => setImportText(e.target.value)} placeholder={"16MnCr5 rund 80, 6 m\n16MnCr5 Ø120 3 m\nGG25 Ø160 2,4 m\n42CrMo4+QT Ø30 12 m"} />
            </Field>
            <Button onClick={recognize} disabled={!importText.trim()}>
              Erkennen
            </Button>
          </div>
        )}
        {tab === "csv" && (
          <div className="space-y-2 text-sm">
            <p className="text-muted">
              Spalten mit Kopfzeile: <code>werkstoff;form;abmessung;menge;einheit;einzellaenge_mm;zustand;notiz</code> – oder ohne Kopfzeile (jede Zeile als Freitext). Trennzeichen ; oder ,
            </p>
            <input ref={csvRef} type="file" accept=".csv,.txt,text/csv,text/plain" className="sr-only" id="csv-file" onChange={(e) => onCsv(e.target.files?.[0])} />
            <Button onClick={() => csvRef.current?.click()}>
              <FileUp size={16} aria-hidden /> CSV-Datei wählen
            </Button>
          </div>
        )}
        {tab === "file" && (
          <div className="space-y-3">
            <Notice tone="info" title="Keine automatische Texterkennung im MVP">
              Die Datei wird nur in Ihrem Browser angezeigt und <strong>nicht hochgeladen</strong>. Bitte tippen Sie die Positionen rechts ab (eine pro Zeile) – die Erkennung prüft jede Zeile.
            </Notice>
            <div className="grid gap-3 lg:grid-cols-2">
              <div className="space-y-2">
                <label htmlFor="img-file" className="text-sm font-medium">
                  Foto (PNG/JPEG) oder PDF, max. 10 MB
                </label>
                <input id="img-file" type="file" accept="image/png,image/jpeg,application/pdf" onChange={(e) => onFile(e.target.files?.[0])} className="block w-full text-sm" />
                {file && (
                  <div className="overflow-hidden rounded-md border border-line bg-paper">
                    {file.type === "application/pdf" ? (
                      <object data={file.url} type="application/pdf" className="h-[420px] w-full" aria-label={`Vorschau ${file.name}`}>
                        <p className="p-3 text-sm">PDF-Vorschau nicht verfügbar – bitte die Datei separat öffnen.</p>
                      </object>
                    ) : (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={file.url} alt={`Vorschau ${file.name}`} className="max-h-[420px] w-full object-contain" />
                    )}
                  </div>
                )}
              </div>
              <div className="space-y-2">
                <Field label="Positionen abtippen" htmlFor="imp-file-text">
                  <Textarea id="imp-file-text" rows={10} value={importText} onChange={(e) => setImportText(e.target.value)} placeholder="Eine Position pro Zeile" />
                </Field>
                <Button onClick={recognize} disabled={!importText.trim()}>
                  Erkennen
                </Button>
              </div>
            </div>
          </div>
        )}
        {fileErr && <Notice tone="err" className="mt-3">{fileErr}</Notice>}
        {preview && (
          <div className="mt-4 space-y-2 rounded-md border border-line p-3" data-testid="import-preview">
            <h3 className="text-sm font-semibold">Vorschau: {preview.length} erkannte Position(en)</h3>
            <ul className="space-y-2">
              {preview.map((l) => (
                <li key={l.id} className="rounded border border-line bg-paper/50 px-3 py-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-medium">{lineTitle(l)}</span>
                    <span className="text-sm text-muted">{qtyLabel(l)}</span>
                    <RecognitionBadge line={l} />
                  </div>
                  <p className="text-xs text-muted">„{l.originalText}“</p>
                  <IssueList line={l} compact />
                </li>
              ))}
            </ul>
            <div className="flex gap-2">
              <Button
                variant="primary"
                onClick={() => {
                  update([...lines, ...preview]);
                  setPreview(null);
                  setImportText("");
                }}
                disabled={preview.length === 0}
              >
                Übernehmen und einzeln prüfen
              </Button>
              <Button variant="ghost" onClick={() => setPreview(null)}>
                Verwerfen
              </Button>
            </div>
          </div>
        )}
      </Card>

      <Card className="grid gap-5 p-4 lg:grid-cols-3" aria-label="Vergleich starten">
        <div className="space-y-3">
          <Field label="Bezeichnung der Anfrage" htmlFor="req-name">
            <Input id="req-name" value={name} onChange={(e) => setName(e.target.value)} maxLength={120} />
          </Field>
          <DeliveryFields value={delivery} onChange={setDelivery} />
        </div>
        <ModePicker value={mode} onChange={setMode} />
        <div className="flex flex-col justify-end gap-3">
          <div className="rounded-md bg-warn-soft px-3 py-2">
            <Checkbox
              checked={confirmed}
              onChange={setConfirmed}
              label="Ich habe alle Positionen geprüft"
              description="Werkstoff, Abmessung, Menge, Einzellänge und Zustand. Unsichere Erkennungen werden erst nach Ihrer Bestätigung verwendet."
            />
          </div>
          {err && <Notice tone="err">{err}</Notice>}
          <Button variant="primary" size="lg" onClick={submit} disabled={busy || lines.length === 0 || errors > 0 || !confirmed}>
            {editId ? "Speichern und vergleichen" : "Preise vergleichen"} <ArrowRight size={18} aria-hidden />
          </Button>
        </div>
      </Card>
    </div>
  );
}
