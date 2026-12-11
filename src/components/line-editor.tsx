"use client";

import { GRADES } from "@/domain/material/catalog";
import { DIM_LABEL, REQUIRED_DIMS, densityFor } from "@/domain/material/geometry";
import { demandMeasures, validateLine } from "@/domain/material/validate";
import { GROUP_LABEL, MATERIAL_GROUPS, PROCESSES, PROCESS_LABEL, SHAPES, SHAPE_LABEL, UNITS, type DemandLine, type Dims, type MaterialGroup } from "@/domain/material/types";
import { formatNum } from "@/domain/money";
import { Field, Input, Select, Badge, cx } from "./ui";
import { toNumber } from "./format";
import { useId, useState } from "react";

const CONDITIONS = ["+A", "+N", "+QT", "+AR", "+C", "+SH", "T6", "T651"];

export function RecognitionBadge({ line }: { line: DemandLine }) {
  if (line.recognition === "ERROR") return <Badge tone="err">unvollständig</Badge>;
  if (line.recognition === "UNCERTAIN") return <Badge tone="warn">unsicher – prüfen</Badge>;
  return <Badge tone="ok">vollständig</Badge>;
}

export function IssueList({ line, compact }: { line: DemandLine; compact?: boolean }) {
  const items = line.issues.filter((i) => !compact || i.severity !== "info");
  if (items.length === 0) return null;
  return (
    <ul className="space-y-0.5 text-xs">
      {items.map((i, k) => (
        <li key={k} className={i.severity === "error" ? "text-err" : i.severity === "warning" ? "text-warn" : "text-muted"}>
          <span className="font-semibold">{i.severity === "error" ? "Fehler: " : i.severity === "warning" ? "Hinweis: " : "Info: "}</span>
          {i.message}
        </li>
      ))}
    </ul>
  );
}

function NumField({ label, value, onChange, unit, id }: { label: string; value: number | null | undefined; onChange: (v: number | null) => void; unit?: string; id: string }) {
  const [text, setText] = useState(value ? String(value).replace(".", ",") : "");
  const [prev, setPrev] = useState(value);
  if (prev !== value) {
    setPrev(value);
    if ((toNumber(text) ?? null) !== (value ?? null)) setText(value ? String(value).replace(".", ",") : "");
  }
  return (
    <Field label={unit ? `${label} (${unit})` : label} htmlFor={id}>
      <Input
        id={id}
        inputMode="decimal"
        value={text}
        onChange={(e) => {
          setText(e.target.value);
          const n = toNumber(e.target.value);
          onChange(n !== null && n > 0 ? n : null);
        }}
        className="num"
      />
    </Field>
  );
}

/** Strukturierte Bearbeitung einer Bedarfsposition. Jede Änderung wird sofort validiert. */
export function LineEditor({ line, onChange, groupFilter }: { line: DemandLine; onChange: (l: DemandLine) => void; groupFilter?: MaterialGroup | null }) {
  const uid = useId();
  const set = (patch: Partial<DemandLine>) => onChange(validateLine({ ...line, ...patch }));
  const setDim = (k: keyof Dims, v: number | null) => {
    const dims = { ...line.dims };
    if (v === null) delete dims[k];
    else dims[k] = v;
    set({ dims });
  };
  const m = demandMeasures(line);
  const dens = densityFor(line.gradeId, line.densityOverride);
  const groups = groupFilter ? [groupFilter] : MATERIAL_GROUPS;

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Field label="Werkstoff" htmlFor={`${uid}-g`} hint={line.gradeText && line.gradeCandidate ? `aus „${line.gradeText}“ – Vorschlag` : undefined}>
          <Select id={`${uid}-g`} value={line.gradeId ?? ""} onChange={(e) => set({ gradeId: e.target.value || null, gradeCandidate: false })}>
            <option value="">– bitte wählen –</option>
            {groups.map((g) => (
              <optgroup key={g} label={GROUP_LABEL[g]}>
                {GRADES.filter((x) => x.group === g).map((x) => (
                  <option key={x.id} value={x.id}>
                    {x.name}
                    {x.number && x.number !== x.name ? ` / ${x.number}` : ""}
                  </option>
                ))}
              </optgroup>
            ))}
          </Select>
        </Field>
        <Field label="Form" htmlFor={`${uid}-s`}>
          <Select id={`${uid}-s`} value={line.shape ?? ""} onChange={(e) => set({ shape: (e.target.value || null) as DemandLine["shape"], dims: {} })}>
            <option value="">– bitte wählen –</option>
            {SHAPES.map((s) => (
              <option key={s} value={s}>
                {SHAPE_LABEL[s]}
              </option>
            ))}
          </Select>
        </Field>
        {line.shape &&
          REQUIRED_DIMS[line.shape].map((k) => (
            <NumField key={k} id={`${uid}-d-${k}`} label={DIM_LABEL[k]} unit="mm" value={line.dims[k]} onChange={(v) => setDim(k, v)} />
          ))}
      </div>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <NumField id={`${uid}-q`} label="Menge" value={line.quantity} onChange={(v) => set({ quantity: v, pieceCount: line.unit === "Stk" && v ? Math.round(v) : line.pieceCount })} />
        <Field label="Einheit" htmlFor={`${uid}-u`}>
          <Select id={`${uid}-u`} value={line.unit ?? ""} onChange={(e) => set({ unit: (e.target.value || null) as DemandLine["unit"] })}>
            <option value="">–</option>
            {UNITS.map((u) => (
              <option key={u} value={u}>
                {u}
              </option>
            ))}
          </Select>
        </Field>
        {line.shape !== "PLATE" && (
          <>
            <NumField id={`${uid}-pl`} label="Einzellänge" unit="mm" value={line.pieceLengthMm} onChange={(v) => set({ pieceLengthMm: v })} />
            <Field label="Länge zwingend?" htmlFor={`${uid}-lr`} hint="Durchgehende Einzellänge erforderlich">
              <Select id={`${uid}-lr`} value={line.lengthRequired} onChange={(e) => set({ lengthRequired: e.target.value as DemandLine["lengthRequired"] })}>
                <option value="UNKNOWN">unbekannt</option>
                <option value="YES">ja, Einzellänge zwingend</option>
                <option value="NO">nein, teilbar</option>
              </Select>
            </Field>
          </>
        )}
      </div>

      <details className="rounded-md border border-line bg-paper/60 px-3 py-2">
        <summary className="cursor-pointer text-sm font-medium">Technische Eigenschaften (Zustand, Verfahren, Toleranz, Zeugnis, Termin)</summary>
        <div className="mt-3 grid grid-cols-2 gap-3 lg:grid-cols-3">
          <Field label="Lieferzustand" htmlFor={`${uid}-c`}>
            <Input id={`${uid}-c`} list={`${uid}-cl`} value={line.condition ?? ""} onChange={(e) => set({ condition: e.target.value.trim() || null })} placeholder="z. B. +QT" />
            <datalist id={`${uid}-cl`}>
              {CONDITIONS.map((c) => (
                <option key={c} value={c} />
              ))}
            </datalist>
          </Field>
          <Field label="Verfahren" htmlFor={`${uid}-p`}>
            <Select id={`${uid}-p`} value={line.process ?? ""} onChange={(e) => set({ process: (e.target.value || null) as DemandLine["process"] })}>
              <option value="">egal / unbekannt</option>
              {PROCESSES.map((p) => (
                <option key={p} value={p}>
                  {PROCESS_LABEL[p]}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Toleranz" htmlFor={`${uid}-t`}>
            <Input id={`${uid}-t`} value={line.tolerance ?? ""} onChange={(e) => set({ tolerance: e.target.value.trim() || null })} placeholder="z. B. h9" />
          </Field>
          <Field label="Zeugnis (EN 10204)" htmlFor={`${uid}-z`}>
            <Select id={`${uid}-z`} value={line.certificate ?? ""} onChange={(e) => set({ certificate: e.target.value || null })}>
              <option value="">keins gefordert</option>
              <option value="2.2">2.2</option>
              <option value="3.1">3.1</option>
              <option value="3.2">3.2</option>
            </Select>
          </Field>
          <Field label="Wunschtermin" htmlFor={`${uid}-dt`}>
            <Input id={`${uid}-dt`} type="date" value={line.desiredDate ?? ""} onChange={(e) => set({ desiredDate: e.target.value || null })} />
          </Field>
          <NumField id={`${uid}-rho`} label="Dichte abweichend" unit="kg/dm³" value={line.densityOverride} onChange={(v) => set({ densityOverride: v })} />
        </div>
      </details>

      <div className={cx("flex flex-wrap gap-x-5 gap-y-1 text-xs text-muted")}>
        <span>
          Dichte: <span className="num">{dens.density ? formatNum(dens.density, 2) : "–"}</span> kg/dm³ ({dens.note})
        </span>
        {m.kgPerM && (
          <span>
            Theoretisch: <span className="num">{formatNum(m.kgPerM, 2)}</span> kg/m
          </span>
        )}
        {m.totalKg && (
          <span>
            Gesamt ca. <span className="num">{formatNum(m.totalKg, 1)}</span> kg (theoretisch)
          </span>
        )}
      </div>
    </div>
  );
}
