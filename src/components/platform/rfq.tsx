"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import {
  Plus, Trash2, Mail, Zap, CalendarRange, ShoppingCart, KeyRound, Copy, Download, CheckCircle2, ArrowRight, ArrowLeft,
  Send, Inbox, UserRound, AlertTriangle, Trophy, ClipboardCheck,
} from "lucide-react";
import { Badge, Dialog, Tabs, cx } from "../ui";
import { useMarket, useSortedSuppliers, type MarketSupplier } from "@/platform/market";
import {
  useCart, useRfqs, useSender, useOrigin, useCustomerPrices, uid, UNITS, RFQ_STATUS_LABEL,
  type Rfq, type RfqItem, type Answer, type Sender, type RfqStatus,
} from "@/platform/store";
import { TEMPLATES, renderTemplate, mailtoHref, emlFile, MAILTO_SAFE_LENGTH, type TemplateId } from "@/platform/templates";
import { OFFER_GROUP_LABEL } from "@/domain/shop-prices";
import { Monogram } from "./bits";
import { euro } from "./supplier-profile";

const T_ICON = { mail: Mail, zap: Zap, calendar: CalendarRange, cart: ShoppingCart, key: KeyRound } as const;
const STATUS_TONE: Record<RfqStatus, "neutral" | "info" | "ok" | "petrol" | "err"> = { draft: "neutral", sent: "info", answered: "ok", ordered: "petrol", declined: "err" };
const inputCls = "w-full min-w-0 rounded-lg bg-white px-3 py-2 text-sm ring-1 ring-line focus:ring-2 focus:ring-petrol";

function download(name: string, content: string) {
  const url = URL.createObjectURL(new Blob([content], { type: "message/rfc822" }));
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function RfqPage() {
  const params = useSearchParams();
  const [tab, setTab] = useState<"new" | "out" | "me">("new");
  const [rfqs] = useRfqs();
  const [sender] = useSender();
  const open = rfqs.filter((r) => r.suppliers.some((s) => s.status === "sent" || s.status === "draft")).length;
  return (
    <div className="space-y-5">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="inline-flex items-center gap-1.5 text-sm font-semibold text-petrol"><Send size={16} aria-hidden /> Anfragen & Bestellungen</p>
          <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">Material anfragen</h1>
          <p className="mt-1 text-sm text-muted">Positionen erfassen, Lieferanten wählen, Vorlage nutzen. Versand über Ihr E-Mail-Programm, direkt an den Verkauf.</p>
        </div>
        <Tabs
          label="Bereich"
          value={tab}
          onChange={setTab}
          items={[
            { value: "new", label: "Neue Anfrage" },
            { value: "out", label: <span>Ausgang{rfqs.length ? ` (${rfqs.length})` : ""}{open ? <span className="ml-1 inline-block h-2 w-2 rounded-full bg-warn" aria-label="offen" /> : null}</span> },
            { value: "me", label: <span className="inline-flex items-center gap-1"><UserRound size={14} aria-hidden /> Absender{!sender.company && <span className="h-2 w-2 rounded-full bg-err" aria-label="fehlt" />}</span> },
          ]}
        />
      </header>
      {tab === "new" && <Wizard preSupplier={params.get("s")} preText={params.get("q") ?? ""} onDone={() => setTab("out")} onSender={() => setTab("me")} />}
      {tab === "out" && <Outbox />}
      {tab === "me" && <SenderForm />}
    </div>
  );
}

/* ---------------- Assistent ---------------- */

function Steps({ step, set, can }: { step: number; set: (n: number) => void; can: (n: number) => boolean }) {
  const labels = ["Positionen", "Lieferanten", "Vorlage", "Senden"];
  return (
    <ol className="grid grid-cols-4 gap-1.5" aria-label="Schritte">
      {labels.map((l, i) => {
        const n = i + 1;
        return (
          <li key={l}>
            <button type="button" disabled={!can(n)} onClick={() => set(n)} aria-current={step === n ? "step" : undefined} className={cx("flex w-full items-center gap-2 rounded-xl px-2 py-2 text-left text-sm font-semibold ring-1 transition disabled:opacity-50 sm:px-3", step === n ? "bg-petrol text-white ring-petrol" : step > n ? "bg-petrol-soft text-petrol ring-petrol/20" : "bg-white text-graphite ring-line")}>
              <span className={cx("grid h-6 w-6 shrink-0 place-items-center rounded-full text-xs", step === n ? "bg-white text-petrol" : step > n ? "bg-petrol text-white" : "bg-paper")}>{step > n ? "✓" : n}</span>
              <span className="hidden truncate sm:inline">{l}</span>
            </button>
          </li>
        );
      })}
    </ol>
  );
}

function Wizard({ preSupplier, preText, onDone, onSender }: { preSupplier: string | null; preText: string; onDone: () => void; onSender: () => void }) {
  const market = useMarket();
  const [origin] = useOrigin();
  const sorted = useSortedSuppliers(market, origin);
  const [cart, setCart] = useCart();
  const [sender] = useSender();
  const [, setRfqs] = useRfqs();
  const [step, setStep] = useState(1);
  const [draft, setDraft] = useState({ text: preText, qty: "", unit: "Stk" as RfqItem["unit"] });
  const [picked, setPicked] = useState<string[]>(preSupplier ? [preSupplier] : []);
  const [onlyMail, setOnlyMail] = useState(false);
  const [template, setTemplate] = useState<TemplateId>("price");
  const [meta, setMeta] = useState({ title: "", dueDate: "", deliveryPlace: "" });
  const [created, setCreated] = useState<Rfq | null>(null);

  const can = (n: number) => (n <= 1 ? true : n === 2 ? cart.length > 0 || template === "account" : n === 3 ? picked.length > 0 && (cart.length > 0 || template === "account") : !!created || (picked.length > 0 && step >= 3));

  function add(e: React.FormEvent) {
    e.preventDefault();
    if (!draft.text.trim()) return;
    setCart((c) => [...c, { id: uid(), text: draft.text.trim(), qty: draft.qty.trim(), unit: draft.unit, note: "", refUrl: null }]);
    setDraft({ text: "", qty: "", unit: draft.unit });
  }
  const upd = (id: string, p: Partial<RfqItem>) => setCart((c) => c.map((x) => (x.id === id ? { ...x, ...p } : x)));

  function create() {
    const sup = picked.map((id) => market.suppliers.find((s) => s.id === id)).filter((s): s is MarketSupplier => !!s);
    const r: Rfq = {
      id: uid(),
      createdAt: new Date().toISOString(),
      title: meta.title.trim() || cart[0]?.text || TEMPLATES.find((t) => t.id === template)!.label,
      template,
      dueDate: meta.dueDate,
      deliveryPlace: meta.deliveryPlace,
      items: cart,
      suppliers: sup.map((s) => ({ id: s.id, name: s.name, email: s.emails[0]?.address ?? null, status: "draft", sentAt: null, answer: null })),
    };
    setRfqs((old) => [r, ...old]);
    setCreated(r);
    setCart([]);
    setStep(4);
  }

  return (
    <div className="space-y-5">
      <Steps step={step} set={setStep} can={can} />

      {step === 1 && (
        <section className="space-y-4" aria-label="Positionen">
          <form onSubmit={add} className="grid gap-2 rounded-2xl bg-white p-3 ring-1 ring-line sm:grid-cols-[1fr_100px_90px_auto]">
            <label className="sr-only" htmlFor="it-t">Material</label>
            <input id="it-t" value={draft.text} onChange={(e) => setDraft({ ...draft, text: e.target.value })} placeholder="Material, z. B. Flachstahl 50x10 S235JR, 6 m" className={inputCls} data-testid="rfq-item-text" autoFocus />
            <label className="sr-only" htmlFor="it-q">Menge</label>
            <input id="it-q" value={draft.qty} onChange={(e) => setDraft({ ...draft, qty: e.target.value })} placeholder="Menge" inputMode="decimal" className={inputCls} data-testid="rfq-item-qty" />
            <label className="sr-only" htmlFor="it-u">Einheit</label>
            <select id="it-u" value={draft.unit} onChange={(e) => setDraft({ ...draft, unit: e.target.value as RfqItem["unit"] })} className={inputCls}>
              {UNITS.map((u) => <option key={u}>{u}</option>)}
            </select>
            <button type="submit" className="inline-flex items-center justify-center gap-1 rounded-lg bg-petrol px-4 py-2 text-sm font-semibold text-white" data-testid="rfq-item-add"><Plus size={16} aria-hidden /> Hinzufügen</button>
          </form>
          {cart.length === 0 ? (
            <div className="rounded-2xl border-2 border-dashed border-line p-8 text-center text-muted">
              <p className="font-semibold text-graphite">Noch keine Positionen</p>
              <p className="mt-1 text-sm">Oben eintippen oder im <Link href="/preise" className="text-petrol underline">Preisvergleich</Link> „Zur Anfrage“ wählen.</p>
            </div>
          ) : (
            <ol className="space-y-2" data-testid="rfq-items">
              {cart.map((it, i) => (
                <li key={it.id} className="grid grid-cols-[24px_1fr_auto] items-start gap-2 rounded-xl bg-white p-3 ring-1 ring-line sm:grid-cols-[24px_1fr_90px_80px_1fr_auto]">
                  <span className="pt-2 text-sm font-bold text-muted">{i + 1}</span>
                  <input aria-label={`Position ${i + 1} Material`} value={it.text} onChange={(e) => upd(it.id, { text: e.target.value })} className={inputCls} />
                  <button type="button" aria-label={`Position ${i + 1} löschen`} onClick={() => setCart((c) => c.filter((x) => x.id !== it.id))} className="p-2 text-muted hover:text-err sm:order-last"><Trash2 size={16} aria-hidden /></button>
                  <span className="col-start-2 grid grid-cols-[1fr_80px] gap-2 sm:contents">
                    <input aria-label={`Position ${i + 1} Menge`} value={it.qty} onChange={(e) => upd(it.id, { qty: e.target.value })} placeholder="Menge" className={inputCls} />
                    <select aria-label={`Position ${i + 1} Einheit`} value={it.unit} onChange={(e) => upd(it.id, { unit: e.target.value as RfqItem["unit"] })} className={inputCls}>
                      {UNITS.map((u) => <option key={u}>{u}</option>)}
                    </select>
                  </span>
                  <input aria-label={`Position ${i + 1} Hinweis`} value={it.note} onChange={(e) => upd(it.id, { note: e.target.value })} placeholder="Hinweis (Zuschnitt, Zeugnis …)" className={cx(inputCls, "col-start-2 sm:col-start-auto")} />
                </li>
              ))}
            </ol>
          )}
          <div className="flex justify-end">
            <button type="button" disabled={!can(2)} onClick={() => setStep(2)} className="inline-flex items-center gap-2 rounded-xl bg-petrol px-5 py-3 font-semibold text-white disabled:opacity-40" data-testid="rfq-next">
              Weiter: Lieferanten <ArrowRight size={18} aria-hidden />
            </button>
          </div>
        </section>
      )}

      {step === 2 && (
        <section className="space-y-3" aria-label="Lieferanten wählen">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-sm text-muted">{picked.length} gewählt{origin ? ` · sortiert nach Entfernung zu ${origin.label}` : ""}</p>
            <label className="inline-flex items-center gap-2 text-sm"><input type="checkbox" checked={onlyMail} onChange={(e) => setOnlyMail(e.target.checked)} /> nur mit E-Mail-Adresse</label>
          </div>
          <ul className="grid grid-cols-1 gap-2 sm:grid-cols-2" data-testid="rfq-suppliers">
            {sorted.filter(({ s }) => !onlyMail || s.emails.length > 0).map(({ s, km }) => {
              const on = picked.includes(s.id);
              return (
                <li key={s.id} className="min-w-0">
                  <label className={cx("flex cursor-pointer items-center gap-3 rounded-xl bg-white p-3 ring-1", on ? "ring-2 ring-petrol" : "ring-line hover:ring-petrol")}>
                    <input type="checkbox" checked={on} onChange={() => setPicked((p) => (on ? p.filter((x) => x !== s.id) : [...p, s.id]))} className="h-5 w-5 accent-[var(--color-petrol)]" />
                    <Monogram name={s.name} size={34} reference={s.reference} />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate font-semibold">{s.name}</span>
                      <span className="block truncate text-xs text-muted">{s.groups.map((g) => OFFER_GROUP_LABEL[g]).join(", ")}{s.emails[0] ? ` · ${s.emails[0].address}` : " · E-Mail selbst eintragen"}</span>
                    </span>
                    <span className="shrink-0 text-sm font-bold text-petrol">{km !== null ? `${Math.round(km)} km` : ""}</span>
                  </label>
                </li>
              );
            })}
          </ul>
          <div className="flex justify-between">
            <button type="button" onClick={() => setStep(1)} className="inline-flex items-center gap-1 rounded-xl px-4 py-3 font-semibold ring-1 ring-line"><ArrowLeft size={18} aria-hidden /> Zurück</button>
            <button type="button" disabled={!can(3)} onClick={() => setStep(3)} className="inline-flex items-center gap-2 rounded-xl bg-petrol px-5 py-3 font-semibold text-white disabled:opacity-40" data-testid="rfq-next">Weiter: Vorlage <ArrowRight size={18} aria-hidden /></button>
          </div>
        </section>
      )}

      {step === 3 && (
        <section className="space-y-4" aria-label="Vorlage wählen">
          <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-5" role="radiogroup" aria-label="Vorlage">
            {TEMPLATES.map((t) => {
              const Icon = T_ICON[t.icon];
              const on = template === t.id;
              return (
                <button key={t.id} type="button" role="radio" aria-checked={on} onClick={() => setTemplate(t.id)} className={cx("rounded-2xl p-4 text-left ring-1 transition", on ? "bg-petrol text-white ring-petrol shadow-lg" : "bg-white ring-line hover:ring-petrol")}>
                  <Icon size={22} aria-hidden className={on ? "text-white" : "text-petrol"} />
                  <span className="mt-2 block font-bold">{t.label}</span>
                  <span className={cx("mt-1 block text-xs", on ? "text-white/80" : "text-muted")}>{t.hint}</span>
                </button>
              );
            })}
          </div>
          <div className="grid gap-3 rounded-2xl bg-white p-4 ring-1 ring-line sm:grid-cols-3">
            <label className="text-sm font-medium">Projekt / Betreff<input value={meta.title} onChange={(e) => setMeta({ ...meta, title: e.target.value })} placeholder="z. B. Halle 3 Geländer" className={cx(inputCls, "mt-1")} /></label>
            <label className="text-sm font-medium">Wunschtermin<input type="date" value={meta.dueDate} onChange={(e) => setMeta({ ...meta, dueDate: e.target.value })} className={cx(inputCls, "mt-1")} /></label>
            <label className="text-sm font-medium">Lieferort<input value={meta.deliveryPlace} onChange={(e) => setMeta({ ...meta, deliveryPlace: e.target.value })} placeholder={sender.deliveryPlace || "Adresse oder Abholung"} className={cx(inputCls, "mt-1")} /></label>
          </div>
          {!sender.company && (
            <p className="flex items-center gap-2 rounded-xl bg-warn-soft p-3 text-sm text-warn"><AlertTriangle size={16} aria-hidden /> Absender fehlt – Platzhalter bleiben im Text. <button type="button" className="font-semibold underline" onClick={onSender}>Jetzt ausfüllen</button></p>
          )}
          <div className="flex justify-between">
            <button type="button" onClick={() => setStep(2)} className="inline-flex items-center gap-1 rounded-xl px-4 py-3 font-semibold ring-1 ring-line"><ArrowLeft size={18} aria-hidden /> Zurück</button>
            <button type="button" onClick={create} className="inline-flex items-center gap-2 rounded-xl bg-petrol px-5 py-3 font-semibold text-white" data-testid="rfq-create">Anfrage erstellen <ArrowRight size={18} aria-hidden /></button>
          </div>
        </section>
      )}

      {step === 4 && created && <SendPanel rfqId={created.id} onDone={onDone} onNew={() => { setCreated(null); setPicked([]); setMeta({ title: "", dueDate: "", deliveryPlace: "" }); setStep(1); }} />}
    </div>
  );
}

/* ---------------- Versand je Lieferant ---------------- */

function MailCard({ rfq, sup, template, answer, onSent }: { rfq: Rfq; sup: Rfq["suppliers"][number]; template: TemplateId; answer?: Answer | null; onSent: (email: string | null) => void }) {
  const [sender] = useSender();
  const [to, setTo] = useState(sup.email ?? "");
  const [copied, setCopied] = useState(false);
  const mail = renderTemplate({ template, supplierName: sup.name, items: rfq.items, sender, customerNumber: sender.customerNumbers[sup.id], dueDate: rfq.dueDate, deliveryPlace: rfq.deliveryPlace, title: rfq.title, answer });
  const href = mailtoHref(to || null, mail.subject, mail.body);
  const long = href.length > MAILTO_SAFE_LENGTH;
  async function copy() {
    try {
      await navigator.clipboard.writeText(`Betreff: ${mail.subject}\n\n${mail.body}`);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  }
  return (
    <article className="rounded-2xl bg-white ring-1 ring-line" data-testid="mail-card">
      <div className="flex flex-wrap items-center gap-3 border-b border-line p-4">
        <Monogram name={sup.name} size={36} />
        <div className="min-w-0 flex-1">
          <p className="font-bold">{sup.name}</p>
          <label className="mt-1 flex items-center gap-2 text-sm"><span className="text-muted">An:</span><input value={to} onChange={(e) => setTo(e.target.value)} placeholder="verkauf@… eintragen" className="min-w-0 flex-1 rounded-md px-2 py-1 ring-1 ring-line" aria-label={`E-Mail an ${sup.name}`} /></label>
        </div>
        <Badge tone={STATUS_TONE[sup.status]}>{RFQ_STATUS_LABEL[sup.status]}</Badge>
      </div>
      <div className="space-y-2 p-4">
        <p className="text-sm"><span className="text-muted">Betreff:</span> <strong>{mail.subject}</strong></p>
        <pre className="max-h-56 overflow-auto whitespace-pre-wrap rounded-xl bg-paper p-3 font-sans text-sm leading-relaxed" data-testid="mail-body">{mail.body}</pre>
        {long && <p className="text-xs text-warn">Langer Text: manche Mailprogramme kürzen Links. Dann „Kopieren“ oder „.eml“ nutzen.</p>}
        <div className="flex flex-wrap gap-2 pt-1">
          <a href={href} onClick={() => onSent(to || null)} className="inline-flex items-center gap-1.5 rounded-full bg-petrol px-4 py-2 text-sm font-semibold text-white hover:bg-petrol-dark" data-testid="mail-open"><Mail size={15} aria-hidden /> Im Mailprogramm öffnen</a>
          <button type="button" onClick={() => void copy()} className="inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-sm font-semibold ring-1 ring-line hover:ring-petrol">{copied ? <ClipboardCheck size={15} aria-hidden /> : <Copy size={15} aria-hidden />} {copied ? "Kopiert" : "Kopieren"}</button>
          <button type="button" onClick={() => download(`${template === "order" ? "Bestellung" : "Anfrage"}-${sup.name.replace(/[^\wäöüÄÖÜ-]+/g, "_")}.eml`, emlFile(sender.email, to || null, mail.subject, mail.body))} className="inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-sm font-semibold ring-1 ring-line hover:ring-petrol"><Download size={15} aria-hidden /> .eml</button>
          {sup.status === "draft" && <button type="button" onClick={() => onSent(to || null)} className="inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-sm font-semibold text-petrol ring-1 ring-line hover:ring-petrol" data-testid="mail-mark-sent"><CheckCircle2 size={15} aria-hidden /> Als gesendet markieren</button>}
        </div>
      </div>
    </article>
  );
}

function useRfqUpdate() {
  const [, setRfqs] = useRfqs();
  return (rfqId: string, supId: string, patch: Partial<Rfq["suppliers"][number]>) =>
    setRfqs((old) => old.map((r) => (r.id !== rfqId ? r : { ...r, suppliers: r.suppliers.map((s) => (s.id === supId ? { ...s, ...patch } : s)) })));
}

function SendPanel({ rfqId, onDone, onNew }: { rfqId: string; onDone: () => void; onNew: () => void }) {
  const [rfqs] = useRfqs();
  const update = useRfqUpdate();
  const rfq = rfqs.find((r) => r.id === rfqId);
  if (!rfq) return null;
  const sent = rfq.suppliers.filter((s) => s.status !== "draft").length;
  return (
    <section className="space-y-4" aria-label="Senden">
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl bg-petrol-soft p-4">
        <p className="font-semibold text-petrol">{sent} von {rfq.suppliers.length} gesendet · „{rfq.title}“</p>
        <span className="flex gap-2">
          <button type="button" onClick={onNew} className="inline-flex items-center gap-1 rounded-full bg-white px-4 py-2 text-sm font-semibold text-petrol ring-1 ring-petrol/30"><Plus size={15} aria-hidden /> Neue Anfrage</button>
          <button type="button" onClick={onDone} className="inline-flex items-center gap-1 rounded-full bg-white px-4 py-2 text-sm font-semibold text-petrol ring-1 ring-petrol/30"><Inbox size={15} aria-hidden /> Zum Ausgang</button>
        </span>
      </div>
      <p className="text-sm text-muted">Jede Anfrage einzeln versenden, damit kein Lieferant die anderen sieht. MaterialPilot verschickt selbst nichts.</p>
      {rfq.suppliers.map((s) => (
        <MailCard key={s.id} rfq={rfq} sup={s} template={rfq.template as TemplateId} onSent={(email) => s.status === "draft" && update(rfq.id, s.id, { status: "sent", sentAt: new Date().toISOString(), email })} />
      ))}
    </section>
  );
}

/* ---------------- Ausgang, Angebote, Vergleich ---------------- */

function AnswerDialog({ rfq, sup, onClose }: { rfq: Rfq; sup: Rfq["suppliers"][number]; onClose: () => void }) {
  const update = useRfqUpdate();
  const [, setPrices] = useCustomerPrices();
  const [a, setA] = useState<Answer>(() => sup.answer ?? { prices: Object.fromEntries(rfq.items.map((i) => [i.id, { price: "", unit: i.unit }])), freight: "", leadTime: "", offerNo: "", note: "", at: new Date().toISOString() });
  function save() {
    const clean: Answer = { ...a, at: new Date().toISOString(), prices: Object.fromEntries(Object.entries(a.prices).filter(([, p]) => Number(p.price.replace(",", ".")) > 0).map(([k, p]) => [k, { ...p, price: p.price.replace(",", ".") }])) };
    update(rfq.id, sup.id, { status: "answered", answer: clean });
    setPrices((old) => [
      ...rfq.items.flatMap((it) => {
        const p = clean.prices[it.id];
        return p ? [{ id: uid(), supplierId: sup.id, supplierName: sup.name, text: it.text, price: p.price, unit: p.unit, source: "offer" as const, date: clean.at, rfqId: rfq.id }] : [];
      }),
      ...old.filter((x) => !(x.rfqId === rfq.id && x.supplierId === sup.id)),
    ]);
    onClose();
  }
  return (
    <Dialog open onClose={onClose} title={`Angebot von ${sup.name} eintragen`} wide>
      <div className="space-y-3">
        <p className="text-sm text-muted">Preise netto je Einheit aus dem Angebot. Leer lassen, wenn nicht angeboten.</p>
        {rfq.items.map((it, i) => (
          <div key={it.id} className="grid grid-cols-[1fr_100px_76px] items-center gap-2">
            <span className="text-sm"><strong>{i + 1}.</strong> {it.text}{it.qty && <span className="text-muted"> · {it.qty} {it.unit}</span>}</span>
            <input aria-label={`Preis Position ${i + 1}`} inputMode="decimal" placeholder="€" value={a.prices[it.id]?.price ?? ""} onChange={(e) => setA({ ...a, prices: { ...a.prices, [it.id]: { price: e.target.value, unit: a.prices[it.id]?.unit ?? it.unit } } })} className={inputCls} data-testid="answer-price" />
            <select aria-label={`Einheit Position ${i + 1}`} value={a.prices[it.id]?.unit ?? it.unit} onChange={(e) => setA({ ...a, prices: { ...a.prices, [it.id]: { price: a.prices[it.id]?.price ?? "", unit: e.target.value as RfqItem["unit"] } } })} className={inputCls}>
              {UNITS.map((u) => <option key={u}>{u}</option>)}
            </select>
          </div>
        ))}
        <div className="grid gap-2 sm:grid-cols-3">
          <label className="text-sm font-medium">Fracht (€, leer = unbekannt)<input inputMode="decimal" value={a.freight} onChange={(e) => setA({ ...a, freight: e.target.value })} className={cx(inputCls, "mt-1")} /></label>
          <label className="text-sm font-medium">Lieferzeit laut Angebot<input value={a.leadTime} onChange={(e) => setA({ ...a, leadTime: e.target.value })} placeholder="z. B. 3 Arbeitstage" className={cx(inputCls, "mt-1")} /></label>
          <label className="text-sm font-medium">Angebotsnummer<input value={a.offerNo} onChange={(e) => setA({ ...a, offerNo: e.target.value })} className={cx(inputCls, "mt-1")} /></label>
        </div>
        <label className="block text-sm font-medium">Notiz<textarea value={a.note} onChange={(e) => setA({ ...a, note: e.target.value })} rows={2} className={cx(inputCls, "mt-1")} /></label>
        <div className="flex justify-end gap-2">
          <button type="button" onClick={onClose} className="rounded-full px-4 py-2 text-sm font-semibold ring-1 ring-line">Abbrechen</button>
          <button type="button" onClick={save} className="rounded-full bg-petrol px-5 py-2 text-sm font-semibold text-white" data-testid="answer-save">Angebot speichern</button>
        </div>
      </div>
    </Dialog>
  );
}

/** Angebote nebeneinander: nur gleiche Einheiten werden als „günstigster“ markiert, fehlende Preise bleiben leer. */
function Comparison({ rfq }: { rfq: Rfq }) {
  const answered = rfq.suppliers.filter((s) => s.answer);
  if (answered.length === 0) return null;
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[480px] text-sm" data-testid="offer-compare">
        <thead>
          <tr className="text-left text-xs text-muted">
            <th className="py-2 pr-3 font-medium">Position</th>
            {answered.map((s) => <th key={s.id} className="px-2 py-2 font-medium">{s.name}</th>)}
          </tr>
        </thead>
        <tbody className="divide-y divide-line">
          {rfq.items.map((it) => {
            const vals = answered.map((s) => s.answer!.prices[it.id]).filter(Boolean);
            const sameUnit = vals.length > 1 && vals.every((v) => v!.unit === vals[0]!.unit);
            const min = sameUnit ? Math.min(...vals.map((v) => Number(v!.price))) : null;
            return (
              <tr key={it.id}>
                <td className="py-2 pr-3">{it.text}</td>
                {answered.map((s) => {
                  const p = s.answer!.prices[it.id];
                  const best = p && min !== null && Number(p.price) === min;
                  return (
                    <td key={s.id} className={cx("px-2 py-2 tabular-nums", best && "font-bold text-ok")}>
                      {p ? <>{best && <Trophy size={13} className="mr-1 inline" aria-label="günstigster" />}{euro(p.price)} / {p.unit}</> : <span className="text-muted">nicht angeboten</span>}
                    </td>
                  );
                })}
              </tr>
            );
          })}
          <tr className="text-muted">
            <td className="py-2 pr-3">Fracht</td>
            {answered.map((s) => <td key={s.id} className="px-2 py-2">{s.answer!.freight ? euro(s.answer!.freight) : "unbekannt"}</td>)}
          </tr>
          <tr className="text-muted">
            <td className="py-2 pr-3">Lieferzeit (Angebot)</td>
            {answered.map((s) => <td key={s.id} className="px-2 py-2">{s.answer!.leadTime || "unbekannt"}</td>)}
          </tr>
        </tbody>
      </table>
    </div>
  );
}

function Outbox() {
  const [rfqs, setRfqs] = useRfqs();
  const update = useRfqUpdate();
  const [answering, setAnswering] = useState<{ rfq: Rfq; sup: Rfq["suppliers"][number] } | null>(null);
  const [mailing, setMailing] = useState<{ rfq: Rfq; sup: Rfq["suppliers"][number]; template: TemplateId } | null>(null);
  if (rfqs.length === 0)
    return (
      <div className="rounded-2xl border-2 border-dashed border-line p-10 text-center text-muted">
        <Inbox size={32} className="mx-auto text-line" aria-hidden />
        <p className="mt-2 font-semibold text-graphite">Noch keine Anfragen</p>
        <p className="text-sm">Erstellte Anfragen erscheinen hier mit Status, Angeboten und Vergleich.</p>
      </div>
    );
  return (
    <div className="space-y-4" data-testid="outbox">
      {rfqs.map((r) => (
        <article key={r.id} className="rounded-2xl bg-white p-4 ring-1 ring-line sm:p-5">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div>
              <h2 className="font-bold">{r.title}</h2>
              <p className="text-xs text-muted">{TEMPLATES.find((t) => t.id === r.template)?.label} · {new Date(r.createdAt).toLocaleDateString("de-DE")} · {r.items.length} Position(en)</p>
            </div>
            <button type="button" onClick={() => confirm("Anfrage löschen?") && setRfqs((old) => old.filter((x) => x.id !== r.id))} className="text-muted hover:text-err" aria-label="Anfrage löschen"><Trash2 size={16} aria-hidden /></button>
          </div>
          <ul className="mt-3 divide-y divide-line">
            {r.suppliers.map((s) => (
              <li key={s.id} className="flex flex-wrap items-center gap-2 py-2">
                <Monogram name={s.name} size={28} />
                <span className="min-w-0 flex-1 truncate text-sm font-medium">{s.name}</span>
                <Badge tone={STATUS_TONE[s.status]}>{RFQ_STATUS_LABEL[s.status]}</Badge>
                {s.status === "draft" && <button type="button" onClick={() => setMailing({ rfq: r, sup: s, template: r.template as TemplateId })} className="rounded-full px-3 py-1 text-xs font-semibold text-petrol ring-1 ring-line">Senden</button>}
                {(s.status === "sent" || s.status === "answered") && <button type="button" onClick={() => setAnswering({ rfq: r, sup: s })} className="rounded-full px-3 py-1 text-xs font-semibold text-petrol ring-1 ring-line" data-testid="answer-open">{s.answer ? "Angebot ändern" : "Angebot eintragen"}</button>}
                {s.status === "answered" && <button type="button" onClick={() => setMailing({ rfq: r, sup: s, template: "order" })} className="rounded-full bg-petrol px-3 py-1 text-xs font-semibold text-white" data-testid="order-open">Bestellen</button>}
                {s.status === "sent" && <button type="button" onClick={() => update(r.id, s.id, { status: "declined" })} className="text-xs text-muted underline">Absage</button>}
              </li>
            ))}
          </ul>
          <div className="mt-3"><Comparison rfq={r} /></div>
        </article>
      ))}
      {answering && <AnswerDialog rfq={answering.rfq} sup={answering.sup} onClose={() => setAnswering(null)} />}
      {mailing && (
        <Dialog open onClose={() => setMailing(null)} title={mailing.template === "order" ? `Bestellung an ${mailing.sup.name}` : `Anfrage an ${mailing.sup.name}`} wide>
          <MailCard
            rfq={mailing.rfq}
            sup={mailing.sup}
            template={mailing.template}
            answer={mailing.template === "order" ? mailing.sup.answer : null}
            onSent={(email) => {
              update(mailing.rfq.id, mailing.sup.id, mailing.template === "order" ? { status: "ordered", email } : { status: "sent", sentAt: new Date().toISOString(), email });
            }}
          />
          {mailing.template === "order" && <p className="mt-3 text-xs text-muted">Die Bestellung geht direkt an den Lieferanten. Erst seine Auftragsbestätigung macht sie verbindlich.</p>}
        </Dialog>
      )}
    </div>
  );
}

/* ---------------- Absender ---------------- */

function SenderForm() {
  const [sender, setSender] = useSender();
  const f = (k: keyof Omit<Sender, "customerNumbers">, label: string, ph = "", type = "text") => (
    <label className="text-sm font-medium">
      {label}
      <input type={type} value={sender[k]} onChange={(e) => setSender({ ...sender, [k]: e.target.value })} placeholder={ph} className={cx(inputCls, "mt-1")} data-testid={`sender-${k}`} />
    </label>
  );
  const known = useMemo(() => Object.entries(sender.customerNumbers).filter(([, v]) => v), [sender.customerNumbers]);
  return (
    <section className="max-w-3xl space-y-4 rounded-2xl bg-white p-5 ring-1 ring-line">
      <div>
        <h2 className="font-bold">Absender für Anfragen</h2>
        <p className="text-sm text-muted">Wird in die Vorlagen eingesetzt. Gespeichert nur in diesem Browser, nie auf einem Server.</p>
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        {f("company", "Firma", "Muster Metallbau GmbH")}
        {f("person", "Ansprechpartner", "Vor- und Nachname")}
        {f("street", "Straße", "Straße Nr.")}
        {f("zipCity", "PLZ Ort", "12345 Ort")}
        {f("email", "E-Mail", "einkauf@…", "email")}
        {f("phone", "Telefon", "+49 …", "tel")}
        {f("vatId", "USt-IdNr.", "DE…")}
        {f("deliveryPlace", "Standard-Lieferort", "Lieferadresse oder „Abholung“")}
      </div>
      {known.length > 0 && <p className="text-sm text-muted">Kundennummern hinterlegt bei: {known.map(([id]) => id).join(", ")} (im jeweiligen Lieferantenprofil änderbar).</p>}
    </section>
  );
}

