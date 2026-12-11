"use client";

import { useMemo, useState } from "react";
import { ExternalLink } from "lucide-react";
import { ADAPTER_STATUS_LABEL, APPROVAL_LABEL, countryLabel, SUPPLIER_TYPE_LABEL, type Supplier } from "@/domain/supplier";
import { GROUP_LABEL, MATERIAL_GROUPS } from "@/domain/material/types";
import { safeExternalUrl } from "@/domain/links";
import { Badge, Card, Field, Input, Select, type Tone } from "./ui";
import { fmtDateTime } from "./format";

function statusTone(s: Supplier): Tone {
  if (s.isDemo) return "demo";
  if (s.isReference) return "petrol";
  if (s.adapterStatus === "ACTIVE") return "ok";
  if (s.adapterStatus === "DISABLED_PENDING_APPROVAL") return "warn";
  return "neutral";
}

export function SupplierList({ suppliers }: { suppliers: Supplier[] }) {
  const [q, setQ] = useState("");
  const [country, setCountry] = useState("");
  const [group, setGroup] = useState("");
  const [kind, setKind] = useState("real");
  const list = useMemo(
    () =>
      suppliers.filter(
        (s) =>
          (kind === "all" || (kind === "demo" ? s.isDemo : !s.isDemo)) &&
          (!country || s.country === country) &&
          (!group || s.groups.includes(group as Supplier["groups"][number])) &&
          (s.name.toLowerCase().includes(q.toLowerCase()) || (s.url ?? "").includes(q.toLowerCase())),
      ),
    [suppliers, q, country, group, kind],
  );
  const countries = [...new Set(suppliers.map((s) => s.country))].sort();
  return (
    <div className="space-y-4">
      <Card className="grid grid-cols-2 gap-3 p-4 md:grid-cols-4" aria-label="Filter">
        <Field label="Suche" htmlFor="s-q" className="col-span-2 md:col-span-1">
          <Input id="s-q" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Name oder Domain" />
        </Field>
        <Field label="Land" htmlFor="s-c">
          <Select id="s-c" value={country} onChange={(e) => setCountry(e.target.value)}>
            <option value="">alle</option>
            {countries.map((c) => <option key={c} value={c}>{countryLabel(c)}</option>)}
          </Select>
        </Field>
        <Field label="Materialgruppe" htmlFor="s-g">
          <Select id="s-g" value={group} onChange={(e) => setGroup(e.target.value)}>
            <option value="">alle</option>
            {MATERIAL_GROUPS.map((g) => <option key={g} value={g}>{GROUP_LABEL[g]}</option>)}
          </Select>
        </Field>
        <Field label="Art" htmlFor="s-k">
          <Select id="s-k" value={kind} onChange={(e) => setKind(e.target.value)}>
            <option value="real">reale Händler &amp; eigene</option>
            <option value="demo">Demo (fiktiv)</option>
            <option value="all">alle</option>
          </Select>
        </Field>
      </Card>
      <p className="text-sm text-muted">{list.length} Einträge</p>
      <ul className="grid gap-3 lg:grid-cols-2">
        {list.map((s) => {
          const shop = safeExternalUrl(s.url);
          return (
            <li key={s.id}>
              <Card as="article" className="h-full p-4" aria-label={s.name}>
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <h2 className="text-base">
                    {s.name} <span className="font-normal text-muted">· {countryLabel(s.country)}</span>
                  </h2>
                  <div className="flex flex-wrap gap-1">
                    {s.isReference && <Badge tone="petrol">Referenz</Badge>}
                    <Badge tone={statusTone(s)}>{ADAPTER_STATUS_LABEL[s.adapterStatus]}</Badge>
                  </div>
                </div>
                <dl className="mt-2 grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-sm">
                  <dt className="text-muted">Shop</dt>
                  <dd>
                    {shop ? (
                      <a href={shop.href} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-petrol-dark underline">
                        {shop.host} <ExternalLink size={12} aria-hidden />
                      </a>
                    ) : "–"}
                  </dd>
                  <dt className="text-muted">Art</dt>
                  <dd>{SUPPLIER_TYPE_LABEL[s.type]}</dd>
                  <dt className="text-muted">Sortiment</dt>
                  <dd>{s.groups.length ? s.groups.map((g) => GROUP_LABEL[g]).join(", ") : "ungeprüft"}</dd>
                  <dt className="text-muted">Datenzugriff</dt>
                  <dd>{ADAPTER_STATUS_LABEL[s.adapterStatus]}</dd>
                  <dt className="text-muted">Nutzungsrechte</dt>
                  <dd>{APPROVAL_LABEL[s.approvalStatus]}</dd>
                  <dt className="text-muted">Versandgebiet</dt>
                  <dd>{s.shippingArea}</dd>
                  <dt className="text-muted">Letzte Prüfung</dt>
                  <dd>{s.lastCheckAt ? fmtDateTime(s.lastCheckAt) : "–"}{s.lastCheckResult ? ` – ${s.lastCheckResult}` : ""}</dd>
                </dl>
                {s.sources.length > 0 && (
                  <ul className="mt-2 space-y-0.5 text-xs">
                    {s.sources.map((src) => {
                      const u = safeExternalUrl(src.url);
                      return u ? (
                        <li key={src.url}>
                          <a href={u.href} target="_blank" rel="noopener noreferrer" className="text-petrol-dark underline">{src.label}</a> <span className="text-muted">({u.host})</span>
                        </li>
                      ) : null;
                    })}
                  </ul>
                )}
                {s.sites.length > 0 && (
                  <details className="mt-2 text-xs">
                    <summary className="cursor-pointer text-petrol-dark">{s.sites.length} recherchierte{s.sites.length === 1 ? "r" : ""} Standort{s.sites.length === 1 ? "" : "e"}</summary>
                    <ul className="mt-1 space-y-1">
                      {s.sites.map((st) => {
                        const u = safeExternalUrl(st.sourceUrl);
                        return (
                          <li key={st.name}>
                            <span className="font-medium">{st.name}</span>: {st.address ?? "Adresse nicht recherchiert"}{st.note ? ` – ${st.note}` : ""}
                            {u && <> · <a href={u.href} target="_blank" rel="noopener noreferrer" className="text-petrol-dark underline">Quelle</a> <span className="text-muted">({u.host}, Stand {st.checkedAt.split("-").reverse().join(".")})</span></>}
                          </li>
                        );
                      })}
                    </ul>
                  </details>
                )}
                {s.notes && <p className="mt-2 text-xs text-muted">{s.notes}</p>}
              </Card>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
