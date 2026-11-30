/**
 * Ersatzweg, wenn keine Tabelle erkannt wird: Positionen aus reinem Text lesen
 * (z. B. Handy-Screenshots, in denen Name und Wert untereinander stehen).
 */
import { parseAmount } from "./format";
import { fixIsin } from "./isin";
import { cleanName } from "./ocrTable";
import type { ParsedRow } from "./types";

const AMOUNT_RE = /[-+]?\d{1,3}(?:[.\s'’]\d{3})+(?:[.,]\d{1,4})?|[-+]?\d+[.,]\d{1,4}|[-+]?\d{4,}/g;
const SKIP_LINE = /^(depot|gesamt|summe|total|kontostand|verfügbar|stand|datum|uhrzeit|wertpapier\b|bezeichnung|stück|anzahl|kurs|einstand|g\/v|gewinn|verlust|performance|heute|seit|übersicht|meine|positionen|sortieren|filter|aktion)/i;
const NOISE = /produkteinstufung|ansparplan|konto|iban|wertsicherung|laufzeit/i;

interface Amt { v: number; isPct: boolean; isCur: boolean; isQty: boolean; signed: boolean; raw: string }

function amountsIn(line: string): Amt[] {
  const res: Amt[] = [];
  AMOUNT_RE.lastIndex = 0;
  let m: RegExpExecArray | null;
  while ((m = AMOUNT_RE.exec(line))) {
    const after = line.slice(m.index + m[0].length, m.index + m[0].length + 5);
    const before = line.slice(Math.max(0, m.index - 4), m.index);
    const v = parseAmount(m[0]);
    if (isNaN(v)) continue;
    res.push({
      v,
      raw: m[0],
      isPct: /^\s?%/.test(after),
      isCur: /^\s?(€|eur)/i.test(after) || /(€|eur)\s?$/i.test(before),
      isQty: /^\s?(stk|stück|sik|5tk|x\b|anteile)/i.test(after),
      signed: /^[-+]/.test(m[0])
    });
  }
  return res;
}

const textName = (line: string) =>
  cleanName(line.replace(/[+-]?\d[\d.,]*\s?%/g, " ").replace(/\b\d+([.,]\d+)?\s*(stk|stück|sik|x|anteile)\b\.?/gi, " ").replace(AMOUNT_RE, " ").replace(/\s[+-]?\d{1,3}(?=\s|$)/g, " "));

export function parseText(text: string, known: Set<string> = new Set()): ParsedRow[] {
  const lines = text.split(/\r?\n/).map(l => l.replace(/\s+/g, " ").trim()).filter(Boolean);
  const out: ParsedRow[] = [];
  let cur: (ParsedRow & { cands: number[] }) | null = null;
  const push = () => {
    if (cur && cur.value > 0 && (cur.name || cur.isin)) out.push({ ...cur, cands: [...new Set(cur.cands)] });
    cur = null;
  };
  for (const line of lines) {
    if ((SKIP_LINE.test(line) || NOISE.test(line)) && !/\b[A-Z]{2}[A-Z0-9]{9}\d\b/.test(line)) continue;
    const tokens = line.toUpperCase().match(/\b[A-Z0-9]{2}[A-Z0-9]{9}[0-9OISLB]\b/g) ?? [];
    const isin = tokens.map(t => fixIsin(t, known)).find(Boolean) ?? "";
    const amts = amountsIn(line.replace(/\b[A-Z0-9]{12}\b/g, " "));
    const name = textName(line);
    const hasName = name.replace(/[^A-Za-zÄÖÜäöü]/g, "").length >= 3;
    const cand = amts.filter(a => !a.isPct && !a.isQty && !a.signed && a.v > 0);
    const curAmts = cand.filter(a => a.isCur);
    const pool = curAmts.length ? curAmts : cand.filter(a => /[.,]\d{2}$/.test(a.raw) || a.v >= 10);
    const best = pool.length ? pool.reduce((a, b) => (b.v > a.v ? b : a)) : null;
    const addC = () => { if (cur) cand.forEach(a => cur!.cands.push(a.v)); };

    if (isin) {
      if (cur && (cur.isin || (cur.value && hasName))) push();
      if (!cur) cur = { name: "", isin: "", value: 0, cands: [] };
      cur.isin = isin;
      addC();
      if (hasName && !cur.name) cur.name = name;
      if (best && !cur.value) cur.value = best.v;
      continue;
    }
    if (hasName) {
      if (cur && cur.value) push();
      if (!cur) cur = { name: "", isin: "", value: 0, cands: [] };
      addC();
      if (!cur.name) cur.name = name;
      else if (!cur.value && !cur.isin && best) cur.name = name;
      else if (!cur.value && name.length < 40 && !best) cur.name += " " + name;
      if (best && !cur.value) cur.value = best.v;
    } else if (cur && cand.length) {
      addC();
      if (best && !cur.value) cur.value = best.v;
    }
  }
  push();
  const seen = new Map<string, ParsedRow>();
  for (const p of out) {
    const k = p.isin || p.name.toLowerCase();
    if (!seen.has(k)) seen.set(k, { ...p, name: p.name.slice(0, 80) });
  }
  return [...seen.values()];
}

/** Depot-Gesamtwert aus dem Text lesen, falls angezeigt (zur Kontrolle der Summe). */
export function findTotal(text: string): number {
  let best = 0;
  for (const l of text.split(/\r?\n/)) {
    if (!/(gesamt|depotwert|depot\s*wert|summe|total|portfoliowert|depotvolumen|vermögen)/i.test(l)) continue;
    for (const a of amountsIn(l)) if (!a.isPct && !a.signed && !a.isQty && a.v > best) best = a.v;
  }
  return best;
}
