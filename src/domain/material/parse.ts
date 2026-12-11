import { CANDIDATE_RULES, GRADES, SHAPE_KEYWORDS, gradeById } from "./catalog";
import { DemandLineSchema, type DemandLine, type Dims, type Issue, type Process, type Shape } from "./types";
import { validateLine } from "./validate";

/**
 * Deterministischer Freitext-Parser für Bedarfspositionen.
 * Er macht Vorschläge; unsichere Stellen werden als Hinweis markiert und nie still korrigiert.
 */

function aliasRegex(alias: string): RegExp {
  let src = "";
  const chars = [...alias];
  chars.forEach((c, i) => {
    const prev = chars[i - 1];
    // Optionales Trennzeichen an Buchstabe/Ziffer-Grenzen ("16MnCr 5", "S 235 JR", "GG-25")
    if (prev && /[A-Za-z]/.test(prev) !== /[A-Za-z]/.test(c) && /[A-Za-z0-9]/.test(prev) && /[A-Za-z0-9]/.test(c)) {
      src += "[\\s\\-]?";
    }
    if (c === " " || c === "-") src += "[\\s\\-]?";
    else if (c === ",") src += "[,.]";
    else src += c.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  });
  return new RegExp(`(?<![A-Za-z0-9.])${src}(?![A-Za-z0-9]|[.,]\\d)`, "i");
}

const GRADE_PATTERNS = GRADES.flatMap((g) =>
  [g.name.replace(/\s*\(.*\)$/, ""), g.id, ...(g.number ? [g.number] : []), ...g.aliases].map((alias) => ({
    gradeId: g.id,
    alias,
    re: aliasRegex(alias),
  })),
).sort((a, b) => b.alias.length - a.alias.length);

function blank(s: string, index: number, length: number): string {
  return s.slice(0, index) + " ".repeat(length) + s.slice(index + length);
}

const NUM = "(\\d+(?:\\.\\d+)?)";
const QTY_WORD = "(?:stk|stück|stueck|st|pcs|ks|szt|stangen|stange|stäbe|stab|platten|stck)";

function kwRegex(keywords: string[]): RegExp {
  const sorted = [...keywords].sort((a, b) => b.length - a.length).map((k) => k.replace(/[.*+?^${}()|[\]\\]/g, "\\$&").replace(/ /g, "\\s+"));
  return new RegExp(`(?<![\\p{L}\\d])(${sorted.join("|")})(?![\\p{L}])\\.?`, "iu");
}
const SHAPE_RES: Array<[Shape, RegExp]> = (Object.keys(SHAPE_KEYWORDS) as Shape[]).map((s) => [s, kwRegex(SHAPE_KEYWORDS[s])]);

const PROCESS_WORDS: Array<[Process, RegExp]> = [
  ["CONTINUOUS_CAST", /strang\s?gu(ss|ß)|stranggegossen/i],
  ["PEELED", /geschält|geschaelt|\bgesch\.?\b/i],
  ["GROUND", /geschliffen/i],
  ["DRAWN", /blank\s?gezogen|gezogen|\bblank\b/i],
  ["FORGED", /geschmiedet/i],
  ["ROLLED", /warm\s?gewalzt|gewalzt|\bschwarz\b/i],
  ["SAWN", /gesägt|gesaegt/i],
];

export function parseLine(text: string, id: string): DemandLine | null {
  const original = text.trim();
  if (!original) return null;
  const hints: Issue[] = [];
  const hint = (message: string, severity: Issue["severity"] = "warning") => hints.push({ field: "parse", message, severity });

  let w = original
    .replace(/[⌀∅øØ]/g, " Ø")
    .replace(/[×✕]/g, "x")
    .replace(/\bdm\.?\s*(?=\d)/gi, " Ø")
    .replace(/\u00A0/g, " ");

  // --- Werkstoff ---
  let gradeId: string | null = null;
  let gradeText: string | null = null;
  let gradeCandidate = false;
  let condition: string | null = null;
  const found = new Map<string, string>();
  for (const p of GRADE_PATTERNS) {
    const m = p.re.exec(w);
    if (m) {
      if (!found.has(p.gradeId)) found.set(p.gradeId, m[0]);
      if (!gradeId) {
        gradeId = p.gradeId;
        gradeText = m[0].trim();
      }
      w = blank(w, m.index, m[0].length);
    }
  }
  if (found.size > 1) {
    hint(`Mehrere Werkstoffe erkannt (${[...found.values()].join(", ")}) – bitte eine Position je Werkstoff anlegen.`, "error");
  }
  if (!gradeId) {
    for (const rule of CANDIDATE_RULES) {
      const m = rule.pattern.exec(w);
      if (m) {
        gradeId = rule.gradeId;
        gradeText = m[0].trim();
        gradeCandidate = true;
        if (rule.condition) condition = rule.condition;
        hint(rule.message);
        w = blank(w, m.index, m[0].length);
        break;
      }
    }
  }
  if (!gradeId) {
    // unbekannte Güte merken (z. B. "X12Foo3"), nie raten
    const m = /(?<![\p{L}\d])((?:[A-Za-z]{1,6}\d{1,3}[A-Za-z0-9]*)|(?:\d\.\d{4}))(?![\p{L}\d])/u.exec(w);
    if (m) w = blank(w, m.index, m[0].length);
    if (m && !/^\d+$/.test(m[1]!)) gradeText = m[1]!;
  }

  // --- Lieferzustand ---
  const condMatch = /\+\s?(QT|AR|SH|TH|FP|AT|A|N|C|U|S)(?![A-Za-z])/i.exec(w);
  if (condMatch) {
    const c = `+${condMatch[1]!.toUpperCase()}`;
    if (condition && condition !== c) hint(`Lieferzustand ${c} widerspricht Vorschlag ${condition}.`);
    condition = c;
    w = blank(w, condMatch.index, condMatch[0].length);
  } else {
    const words: Array<[RegExp, string]> = [
      [/vergütet|verguetet/i, "+QT"],
      [/weich\s?geglüht|weichgegl|geglüht|gegluht/i, "+A"],
      [/normal\s?geglüht|normalisiert/i, "+N"],
    ];
    for (const [re, c] of words) {
      const m = re.exec(w);
      if (m) {
        condition = condition ?? c;
        w = blank(w, m.index, m[0].length);
        break;
      }
    }
  }
  const temper = /(?<![A-Za-z0-9])(T651|T6|T5|T4)(?![A-Za-z0-9])/.exec(w);
  if (temper) {
    condition = condition ?? temper[1]!;
    w = blank(w, temper.index, temper[0].length);
  }

  // --- Zeugnis (vor Dezimalkomma-Umwandlung) ---
  let certificate: string | null = null;
  const cert =
    /(zeugnis|apz|wz|werkszeugnis|abnahmeprüfzeugnis|en\s?10204)\s*:?\s*(2[.,]2|3[.,]1|3[.,]2)/i.exec(w) ??
    /(2[.,]2|3[.,]1|3[.,]2)\s*(zeugnis|apz)/i.exec(w);
  if (cert) {
    certificate = (cert[2] && /\d/.test(cert[2]) ? cert[2] : cert[1])!.replace(",", ".");
    w = blank(w, cert.index, cert[0].length);
  }

  // --- Verfahren ---
  let process: Process | null = null;
  for (const [p, re] of PROCESS_WORDS) {
    const m = re.exec(w);
    if (m) {
      process = process ?? p;
      w = blank(w, m.index, m[0].length);
    }
  }
  if (gradeId === "EN-GJL-250" && process === "CONTINUOUS_CAST") {
    gradeId = "EN-GJL-250C";
    hint("Strangguss erkannt: als gesonderte Ausführung EN-GJL-250C geführt.", "info");
  }

  // --- Toleranz ---
  let tolerance: string | null = null;
  const tol = /(?<![A-Za-z0-9])([hk])\s?(5|6|7|8|9|10|11|12|13|14)(?![\d.,])/.exec(w);
  if (tol) {
    tolerance = `${tol[1]}${tol[2]}`;
    w = blank(w, tol.index, tol[0].length);
  }

  // --- Längenvorgabe ---
  let lengthRequired: DemandLine["lengthRequired"] = "UNKNOWN";
  const fix = /fix\s?länge|fixlaenge|festlänge|am\s+stück|durchgehend|ungeteilt|nicht\s+geteilt/i.exec(w);
  if (fix) {
    lengthRequired = "YES";
    w = blank(w, fix.index, fix[0].length);
  }
  const loose = /teilbar|beliebig\s+geteilt|auch\s+geteilt|lagerlängen|lagerlaengen/i.exec(w);
  if (loose) {
    lengthRequired = "NO";
    w = blank(w, loose.index, loose[0].length);
  }

  // --- Dezimalkomma und Tausenderpunkt ---
  const thousands = /(?<![\d.])(\d{1,2})\.(\d{3})(?=\s*mm)/.exec(w);
  if (thousands) {
    hint(`„${thousands[0]} mm“ als ${thousands[1]}${thousands[2]} mm gelesen (Tausenderpunkt) – bitte prüfen.`);
    w = w.replace(thousands[0], `${thousands[1]}${thousands[2]} `.padEnd(thousands[0].length, " "));
  }
  w = w.replace(/(\d),(\d)/g, "$1.$2");

  // --- Form ---
  let shape: Shape | null = null;
  let shapeEnd = -1;
  let firstShapeIdx = Infinity;
  for (const [s, re] of SHAPE_RES) {
    const m = re.exec(w);
    if (m && m.index < firstShapeIdx) {
      firstShapeIdx = m.index;
      shape = s;
      shapeEnd = m.index + m[0].length;
    }
  }
  const shapeKwLen = shapeEnd - firstShapeIdx;
  if (shape) w = blank(w, firstShapeIdx, shapeKwLen);

  const dims: Dims = {};
  let quantity: number | null = null;
  let unit: DemandLine["unit"] = null;
  let pieceLengthMm: number | null = null;
  let pieceCount: number | null = null;

  // Ø-Angaben
  const dia = new RegExp(`Ø\\s*${NUM}(?:\\s*x\\s*${NUM}\\s*(mm|m(?![a-z]))?)?`, "i").exec(w);
  if (dia) {
    dims.d = Number(dia[1]);
    if (!shape) shape = "ROUND";
    if (dia[2]) {
      const n = Number(dia[2]);
      const u = dia[3]?.toLowerCase();
      if (shape === "TUBE" && !u && n < dims.d / 2) dims.s = n;
      else if (u === "m") pieceLengthMm = n * 1000;
      else if (u === "mm" || n >= 100) {
        pieceLengthMm = n;
        if (!u) hint(`„x ${dia[2]}“ als Einzellänge ${dia[2]} mm gelesen – bitte prüfen.`);
      } else if (shape === "TUBE") dims.s = n;
      else hint(`Angabe „x ${dia[2]}“ nicht eindeutig – ignoriert.`);
    }
    w = blank(w, dia.index, dia[0].length);
  }
  // Schlüsselweite
  const sw = new RegExp(`(?<![\\p{L}])sw\\s*${NUM}`, "iu").exec(w);
  if (sw) {
    dims.sw = Number(sw[1]);
    shape = shape ?? "HEX";
    w = blank(w, sw.index, sw[0].length);
  }
  // Quadrat □40 oder 40²
  const sq = new RegExp(`□\\s*${NUM}|${NUM}\\s*²`).exec(w);
  if (sq) {
    dims.a = Number(sq[1] ?? sq[2]);
    shape = shape ?? "SQUARE";
    w = blank(w, sq.index, sq[0].length);
  }

  const dimsComplete = () => {
    switch (shape) {
      case "ROUND": return !!dims.d;
      case "SQUARE": return !!dims.a;
      case "FLAT": return !!(dims.b && dims.h);
      case "TUBE": return !!(dims.d && dims.s);
      case "HEX": return !!dims.sw;
      case "PLATE": return !!(dims.t && dims.b && dims.l);
      default: return false;
    }
  };

  // Stück × Länge: "4x 2000mm", "2 Stangen à 3 m", "4 Stk je 1.5 m"
  const pieceRe = new RegExp(
    `(?<![\\d.])(\\d+)\\s*(?:(${QTY_WORD})\\.?\\s*(?:x|à|a|je|zu|@)?|(x|à|je|zu|@))\\s*${NUM}\\s*(mm|m)(?![a-z])`,
    "iu",
  );
  const pm = pieceRe.exec(w);
  if (pm) {
    const n = Number(pm[1]);
    const len = Number(pm[4]);
    const u = pm[5]!.toLowerCase();
    const explicit = !!pm[2] || (pm[3] && pm[3] !== "x");
    const plausible = explicit || u === "m" || dimsComplete() || len >= 300;
    if (plausible && n > 0) {
      pieceCount = n;
      pieceLengthMm = u === "m" ? len * 1000 : len;
      quantity = n;
      unit = "Stk";
      if (lengthRequired === "UNKNOWN") lengthRequired = "YES";
      w = blank(w, pm.index, pm[0].length);
    }
  }

  // Maßketten AxB(xC)
  const chain = new RegExp(`${NUM}\\s*x\\s*${NUM}(?:\\s*x\\s*${NUM})?(?:\\s*mm)?`, "i").exec(w);
  if (chain) {
    const nums = [chain[1], chain[2], chain[3]].filter(Boolean).map(Number);
    if (nums.length === 3) {
      shape = shape ?? "PLATE";
      if (shape === "PLATE") {
        const [t, b, l] = [...nums].sort((x, y) => x - y);
        Object.assign(dims, { t, b, l });
      } else hint(`Drei Maße „${chain[0].trim()}“ passen nicht zur Form – bitte prüfen.`, "error");
    } else if (shape === "TUBE" && !dims.d) {
      dims.d = nums[0];
      dims.s = nums[1];
    } else if (shape === "SQUARE" && !dims.a && nums[0] === nums[1]) {
      dims.a = nums[0];
    } else {
      shape = shape ?? "FLAT";
      if (shape === "FLAT") {
        dims.b = Math.max(nums[0]!, nums[1]!);
        dims.h = Math.min(nums[0]!, nums[1]!);
      } else if (shape === "SQUARE" && !dims.a) {
        hint(`Vierkant mit ungleichen Seiten „${chain[0].trim()}“ – bitte prüfen.`, "error");
      }
    }
    w = blank(w, chain.index, chain[0].length);
  }

  // Zahl direkt nach Formbegriff: "rund 80", "vk 40", "6kt 24"
  if (shape && firstShapeIdx !== Infinity && !dimsComplete()) {
    const after = new RegExp(`^\\s*${NUM}(?!\\s*(?:m|mm|kg|t|${QTY_WORD})(?![\\p{L}]))`, "iu").exec(w.slice(firstShapeIdx + shapeKwLen));
    if (after) {
      const v = Number(after[1]);
      if (shape === "ROUND" || shape === "TUBE") dims.d = dims.d ?? v;
      else if (shape === "SQUARE") dims.a = v;
      else if (shape === "HEX") dims.sw = v;
      const start = firstShapeIdx + shapeKwLen + after.index;
      w = blank(w, start, after[0].length);
    }
  }

  // Einzelmengen
  if (quantity === null) {
    const m = new RegExp(`(?<![\\d.])${NUM}\\s*(m|meter|mtr|lfm|lfdm)(?![\\p{L}])\\.?`, "iu").exec(w);
    const kg = new RegExp(`(?<![\\d.])${NUM}\\s*kg(?![\\p{L}])`, "iu").exec(w);
    const t = new RegExp(`(?<![\\d.])${NUM}\\s*(?:t|to)(?![\\p{L}])`, "iu").exec(w);
    const cnt = new RegExp(`(?<![\\d.])(\\d+)\\s*${QTY_WORD}(?![\\p{L}])\\.?`, "iu").exec(w);
    const mm = new RegExp(`(?<![\\d.])${NUM}\\s*mm(?![\\p{L}])`, "iu").exec(w);
    if (m) {
      quantity = Number(m[1]);
      unit = "m";
      w = blank(w, m.index, m[0].length);
    } else if (kg) {
      quantity = Number(kg[1]);
      unit = "kg";
      w = blank(w, kg.index, kg[0].length);
    } else if (t) {
      quantity = Number(t[1]);
      unit = "t";
      w = blank(w, t.index, t[0].length);
    }
    if (cnt) {
      const n = Number(cnt[1]);
      w = blank(w, cnt.index, cnt[0].length);
      if (unit === "m" && quantity !== null && shape !== "PLATE") {
        // "1 Stange 6 m" → 1 × 6000 mm
        pieceCount = n;
        pieceLengthMm = quantity * 1000;
        quantity = n;
        unit = "Stk";
        if (lengthRequired === "UNKNOWN") lengthRequired = "YES";
      } else if (quantity === null) {
        quantity = n;
        unit = "Stk";
        pieceCount = n;
      }
    }
    if (mm && quantity === null && !pieceLengthMm) {
      pieceLengthMm = Number(mm[1]);
      hint(`Einzellänge ${mm[1]} mm erkannt, aber keine Stückzahl – bitte Menge ergänzen.`, "error");
      w = blank(w, mm.index, mm[0].length);
    } else if (mm && quantity !== null && unit === "Stk" && !pieceLengthMm && shape !== "PLATE") {
      pieceLengthMm = Number(mm[1]);
      lengthRequired = lengthRequired === "UNKNOWN" ? "YES" : lengthRequired;
      w = blank(w, mm.index, mm[0].length);
    }
  }
  if (unit === "Stk" && pieceLengthMm && quantity !== null && !pieceCount) pieceCount = quantity;
  if (unit === "Stk" && pieceLengthMm && lengthRequired === "UNKNOWN") lengthRequired = "YES";
  if (pieceLengthMm && quantity === null && pieceCount === null) {
    // Einzellänge ohne Anzahl (z. B. "Ø120 x 3000"): 1 Stück wäre geraten → offen lassen
  }

  // Restzahlen, die nicht zugeordnet werden konnten
  const rest = w.match(/\d+(?:\.\d+)?/g);
  if (rest && rest.length > 0) hint(`Nicht zugeordnete Angabe(n): ${rest.join(", ")} – bitte prüfen.`);

  // Null- oder ungültige Maße/Mengen (z. B. "0,00 mm") nie übernehmen – als offen markieren statt abzubrechen
  const pos = (v: number | null | undefined) => (typeof v === "number" && Number.isFinite(v) && v > 0 ? v : null);
  for (const k of Object.keys(dims) as Array<keyof Dims>) {
    if (pos(dims[k]) === null) {
      delete dims[k];
      hint("Maßangabe 0 oder ungültig – ignoriert, bitte prüfen.");
    }
  }
  if (quantity !== null && pos(quantity) === null) quantity = null;
  if (pieceLengthMm !== null && pos(pieceLengthMm) === null) pieceLengthMm = null;
  if (pieceCount !== null && (pos(pieceCount) === null || !Number.isInteger(pieceCount))) pieceCount = null;

  const grade = gradeById(gradeId);
  const line = DemandLineSchema.parse({
    id,
    originalText: original,
    gradeId,
    gradeText,
    gradeCandidate,
    materialNumber: grade?.number ?? null,
    group: grade?.group ?? null,
    shape,
    dims,
    quantity,
    unit,
    pieceLengthMm,
    pieceCount,
    lengthRequired,
    condition,
    process,
    tolerance,
    certificate,
    issues: hints,
  });
  return validateLine(line);
}

/** Mehrzeiliger Text → Positionen (leere Zeilen und Kommentarzeilen mit # werden ignoriert). */
export function parseLines(text: string, idFactory: (i: number) => string): DemandLine[] {
  return text
    .split(/\r?\n|;(?=\s*\S)/)
    .map((l) => l.replace(/^\s*(?:pos\.?\s*)?\d+[.)]\s+/i, "").trim())
    .filter((l) => l && !l.startsWith("#"))
    .map((l, i) => parseLine(l, idFactory(i)))
    .filter((l): l is DemandLine => l !== null);
}
