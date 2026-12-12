/**
 * Vorlagen für Anfragen und Bestellungen an Verkauf/Einkauf der Lieferanten.
 * Ergebnis ist ein fertiger E-Mail-Text (Betreff + Text), der per E-Mail-Programm, Kopieren oder .eml-Datei
 * verschickt wird. MaterialPilot versendet selbst nichts.
 */
import type { RfqItem, Sender, Answer } from "./store";

export type TemplateId = "price" | "express" | "frame" | "order" | "account";

export interface TemplateDef {
  id: TemplateId;
  label: string;
  short: string;
  icon: "mail" | "zap" | "calendar" | "cart" | "key";
  hint: string;
}

export const TEMPLATES: TemplateDef[] = [
  { id: "price", label: "Preisanfrage", short: "Preis", icon: "mail", hint: "Angebot mit Preis, Lieferzeit und Fracht anfordern" },
  { id: "express", label: "Eilanfrage", short: "Eilig", icon: "zap", hint: "Kurzfristiger Bedarf mit Wunschtermin" },
  { id: "frame", label: "Jahresbedarf / Rahmenvertrag", short: "Rahmen", icon: "calendar", hint: "Konditionen für wiederkehrenden Bedarf" },
  { id: "order", label: "Bestellung", short: "Bestellen", icon: "cart", hint: "Verbindliche Bestellung, z. B. auf ein Angebot" },
  { id: "account", label: "Kundenkonto / Konditionen", short: "Konto", icon: "key", hint: "Zugang zum Kundenportal und eigene Preise beantragen" },
];

export interface TemplateInput {
  template: TemplateId;
  supplierName: string;
  items: RfqItem[];
  sender: Sender;
  customerNumber?: string;
  dueDate?: string;
  deliveryPlace?: string;
  title?: string;
  answer?: Answer | null;
}

function fmtDate(iso: string | undefined): string {
  if (!iso) return "";
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? iso : d.toLocaleDateString("de-DE");
}

export function positionsBlock(items: RfqItem[], answer?: Answer | null): string {
  return items
    .map((it, i) => {
      const qty = it.qty ? `${it.qty} ${it.unit}` : "Menge: bitte Staffel anbieten";
      const p = answer?.prices[it.id];
      const price = p?.price ? ` – Preis lt. Angebot: ${p.price.replace(".", ",")} € je ${p.unit}` : "";
      return `${i + 1}. ${it.text}\n   Menge: ${qty}${it.note ? `\n   Hinweis: ${it.note}` : ""}${price}`;
    })
    .join("\n");
}

function signature(s: Sender): string {
  return [s.person, s.company, s.street, s.zipCity, s.phone ? `Tel. ${s.phone}` : "", s.email, s.vatId ? `USt-IdNr. ${s.vatId}` : ""].filter(Boolean).join("\n");
}

export function renderTemplate(inp: TemplateInput): { subject: string; body: string } {
  const s = inp.sender;
  const firm = s.company || "[Ihre Firma]";
  const place = inp.deliveryPlace || s.deliveryPlace || "[Lieferort / Abholung]";
  const due = fmtDate(inp.dueDate) || "[Wunschtermin]";
  const kd = inp.customerNumber ? `\nUnsere Kundennummer bei Ihnen: ${inp.customerNumber}` : "";
  const pos = positionsBlock(inp.items, inp.answer);
  const ref = inp.title ? ` – ${inp.title}` : "";
  const hello = "Sehr geehrte Damen und Herren,";
  const bye = `Vielen Dank und freundliche Grüße\n\n${signature(s) || "[Name, Firma, Kontakt]"}`;
  switch (inp.template) {
    case "express":
      return {
        subject: `EILANFRAGE${ref} – Bedarf bis ${due} – ${firm}`,
        body: `${hello}\n\nwir haben kurzfristigen Bedarf und bitten um Ihr schnellstmögliches Angebot:${kd}\n\n${pos}\n\nBenötigt bis: ${due}\nLieferort: ${place}\n\nBitte nennen Sie uns kurz:\n– Preis je Einheit (netto) und ggf. Zuschnittkosten\n– frühestmöglichen Liefer- oder Abholtermin\n– Frachtkosten bzw. Abholung möglich?\n\nEin kurzer Rückruf ist ebenfalls willkommen.\n\n${bye}`,
      };
    case "frame":
      return {
        subject: `Anfrage Jahresbedarf / Rahmenvereinbarung${ref} – ${firm}`,
        body: `${hello}\n\nfür unseren wiederkehrenden Bedarf suchen wir einen festen Lieferpartner und bitten um ein Angebot über Rahmenkonditionen:${kd}\n\n${pos}\n\n(Mengen = geschätzter Jahresbedarf, Abruf in Teilmengen)\nLieferort: ${place}\n\nBitte nennen Sie uns:\n– Preise je Einheit (netto), Preisgleitung/Legierungszuschläge\n– Lieferzeit ab Abruf, Mindestabnahme je Abruf\n– Frachtkonditionen, Zahlungsbedingungen\n– Zugang zu Ihrem Kundenportal/Webshop mit unseren Konditionen\n\n${bye}`,
      };
    case "order":
      return {
        subject: `Bestellung${inp.answer?.offerNo ? ` zu Ihrem Angebot ${inp.answer.offerNo}` : ""}${ref} – ${firm}`,
        body: `${hello}\n\nhiermit bestellen wir${inp.answer?.offerNo ? ` gemäß Ihrem Angebot ${inp.answer.offerNo}` : ""} verbindlich:${kd}\n\n${pos}\n\nLiefertermin: ${due}\nLieferadresse: ${place}\n\nBitte senden Sie uns eine Auftragsbestätigung mit Liefertermin.\n\n${bye}`,
      };
    case "account":
      return {
        subject: `Anfrage Kundenkonto und Konditionen – ${firm}`,
        body: `${hello}\n\nwir möchten Material künftig bei Ihnen beziehen und bitten um die Einrichtung eines Kundenkontos bzw. einen Zugang zu Ihrem Kundenportal/Webshop mit unseren individuellen Preisen.${kd}\n\nTypischer Bedarf:\n${pos || "– [Werkstoffe, Abmessungen, Mengen]"}\n\nFirma: ${firm}\n${s.street ? `Anschrift: ${s.street}, ${s.zipCity}\n` : ""}${s.vatId ? `USt-IdNr.: ${s.vatId}\n` : ""}\nBitte teilen Sie uns die nötigen Unterlagen und Ihre Zahlungs- und Lieferbedingungen mit.\n\n${bye}`,
      };
    case "price":
    default:
      return {
        subject: `Preisanfrage${ref} – ${firm}`,
        body: `${hello}\n\nbitte senden Sie uns Ihr Angebot für folgende Positionen:${kd}\n\n${pos}\n\nLieferort: ${place}\nWunschtermin: ${due}\n\nBitte nennen Sie uns je Position:\n– Preis je Einheit (netto) und Preisbasis (€/m, €/kg, €/Stk)\n– Zuschnitt-/Sägekosten, Mindermengenzuschlag\n– Lieferzeit und Frachtkosten bzw. Abholung\n– Werkszeugnis (z. B. 3.1) auf Wunsch\n\n${bye}`,
      };
  }
}

/** mailto:-Link; lange Texte werden von manchen Mailprogrammen gekürzt → dann Kopieren/.eml nutzen. */
export function mailtoHref(to: string | null, subject: string, body: string): string {
  return `mailto:${to ? encodeURIComponent(to).replace(/%40/g, "@") : ""}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
}
export const MAILTO_SAFE_LENGTH = 1800;

/** .eml-Datei (RFC 5322, UTF-8) zum Öffnen im Mailprogramm als Entwurf. */
export function emlFile(from: string, to: string | null, subject: string, body: string): string {
  const enc = (s: string) => `=?UTF-8?B?${btoa(Array.from(new TextEncoder().encode(s), (b) => String.fromCharCode(b)).join(""))}?=`;
  return [
    `From: ${from || ""}`,
    `To: ${to ?? ""}`,
    `Subject: ${enc(subject)}`,
    "X-Unsent: 1",
    "MIME-Version: 1.0",
    "Content-Type: text/plain; charset=UTF-8",
    "Content-Transfer-Encoding: 8bit",
    "",
    body.replace(/\n/g, "\r\n"),
  ].join("\r\n");
}
