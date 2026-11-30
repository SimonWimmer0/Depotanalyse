/**
 * Tabellen-Erkennung aus Wortpositionen (Ergebnis der Texterkennung).
 *
 * Depotansichten von Banken sind Tabellen mit mehreren Zahlenspalten
 * (Menge, Kaufkurs, Kurs aktuell, Änderung, Kurswert). Reiner Text verliert die Spalten,
 * deshalb wird hier über die Position im Bild gearbeitet:
 *  1. Die Spalte "Kurswert" / "Marktwert" wird über ihre Überschrift gefunden.
 *  2. Jede Zahl in dieser Spalte ist eine Position.
 *  3. ISIN und Bezeichnung stehen links in der Wertpapier-Spalte auf Höhe derselben Tabellenzeile.
 */
import { parseAmount } from "./format";
import { fixIsin } from "./isin";
import type { OcrWord, ParsedRow } from "./types";

const NOISE_LINE = /produkteinstufung|laufzeit|ansparplan|auszahlungsplan|konto|iban|wertsicherung|letzte durchf|wkn|^\W*$/i;
const VALUE_HEAD = /^(kurswert|marktwert|positionswert|gesamtwert|wert|betrag|bewertung)(\s*\(?(eur|€)\)?)?$/i;
const NAME_HEAD = /^(wertpapier|bezeichnung|name|titel|instrument)/i;
const NUMBER_RE = /^[+-]?\d{1,3}([.\s']\d{3})*,\d{2,4}$|^[+-]?\d+,\d{2,4}$|^[+-]?\d{1,3}(,\d{3})*\.\d{2}$/;

interface Line { yc: number; x0: number; words: OcrWord[]; text: string }
interface Num extends OcrWord { v: number; xc: number; yc: number }

const yc = (w: OcrWord) => (w.y0 + w.y1) / 2;

export function groupLines(words: OcrWord[]): Line[] {
  const sorted = [...words].sort((a, b) => yc(a) - yc(b));
  const lines: Line[] = [];
  for (const w of sorted) {
    const h = w.y1 - w.y0;
    const line = lines.find(l => Math.abs(l.yc - yc(w)) < Math.max(4, h * 0.45));
    if (line) {
      line.words.push(w);
      line.yc = (line.yc * (line.words.length - 1) + yc(w)) / line.words.length;
    } else lines.push({ yc: yc(w), x0: w.x0, words: [w], text: "" });
  }
  for (const l of lines) {
    l.words.sort((a, b) => a.x0 - b.x0);
    l.text = l.words.map(w => w.t).join(" ");
    l.x0 = l.words[0].x0;
  }
  return lines.sort((a, b) => a.yc - b.yc);
}

export function cleanName(s: string, keepPct = false): string {
  return s
    .replace(/\b[A-Z]{2}[A-Z0-9]{9}\d\b/g, " ")
    .replace(keepPct ? /$^/ : /[+-]?\d[\d.,]*\s?%/g, " ")
    .replace(/[€|§©®]/g, " ")
    .replace(/\s{2,}/g, " ")
    .replace(/^[\s\-–•·:;,.]+|[\s\-–•·:;,]+$/g, "")
    .trim();
}

function toNum(w: OcrWord): number {
  if (/%/.test(w.t)) return NaN;
  const t = w.t.replace(/€|EUR/gi, "");
  return NUMBER_RE.test(t) ? parseAmount(t) : NaN;
}

export function parseLayout(input: OcrWord[], known: Set<string> = new Set()): ParsedRow[] {
  const words = input.filter(w => w.t && w.t.trim());
  if (words.length < 3) return [];
  const nums: Num[] = words
    .map(w => ({ ...w, v: toNum(w), xc: (w.x0 + w.x1) / 2, yc: yc(w) }))
    .filter(w => !isNaN(w.v));
  if (!nums.length) return [];
  const signed = (n: OcrWord) => /^[+-]/.test(n.t);

  // 1. Spalte des Positionswerts
  const heads = words.filter(w => VALUE_HEAD.test(w.t.replace(/[:.]+$/, "")));
  const head =
    heads.find(h => /^(kurswert|marktwert|positionswert)/i.test(h.t)) ??
    heads.find(h => /^(gesamtwert|wert|betrag|bewertung)/i.test(h.t));
  const headY = head ? head.y1 : -Infinity;
  let inCol: (n: Num) => boolean;
  if (head) {
    const sameLine = words.filter(w => Math.abs(yc(w) - yc(head)) < 8 && w.x0 >= head.x0 && w.x0 - head.x1 < 200);
    const right = Math.max(head.x1, ...sameLine.map(w => w.x1));
    inCol = n => n.x1 >= head.x0 + 5 && n.x0 <= right + 80 && n.y0 > head.y1 && !signed(n);
  } else {
    const plain = nums.filter(n => !signed(n));
    if (!plain.length) return [];
    const maxX = Math.max(...plain.map(n => n.x1));
    inCol = n => Math.abs(n.x1 - maxX) < 30 && !signed(n);
  }
  let vals = nums.filter(inCol).sort((a, b) => a.yc - b.yc);
  vals = vals.filter((v, i) => !vals.slice(0, i).some(u => Math.abs(u.yc - v.yc) < 6));
  if (!vals.length) return [];

  // 2. Wertpapier-Spalte
  const nameHead = words.find(w => NAME_HEAD.test(w.t) && (!head || Math.abs(w.y1 - head.y1) < 40));
  const isinWords = words.filter(w => w.t.replace(/[^A-Za-z0-9]/g, "").length === 12 && fixIsin(w.t, known));
  const nx0 = nameHead ? nameHead.x0 - 15 : isinWords.length ? Math.min(...isinWords.map(w => w.x0)) - 15 : 0;
  let nx1: number;
  if (nameHead) {
    const next = words
      .filter(w => Math.abs(w.y1 - nameHead.y1) < 12 && w.x0 > nameHead.x1 + 40)
      .sort((a, b) => a.x0 - b.x0)[0];
    nx1 = next ? next.x0 - 10 : Math.min(...vals.map(v => v.x0)) - 10;
  } else {
    nx1 = Math.min(...vals.map(v => v.x0)) - 10;
    const leftNums = nums.filter(n => n.x0 > nx0 + 60 && n.x1 < nx1);
    if (leftNums.length) nx1 = Math.min(nx1, Math.min(...leftNums.map(n => n.x0)) - 10);
  }
  const lines = groupLines(words.filter(w => w.x0 >= nx0 && w.x0 < nx1 && w.y0 > headY));

  const gaps = vals.slice(1).map((v, i) => v.yc - vals[i].yc).sort((a, b) => a - b);
  const rowH = gaps.length ? gaps[Math.floor(gaps.length / 2)] : 60;

  // 3. Zeilen zusammensetzen
  return vals
    .map((v, i) => {
      const top = Math.max(i ? (vals[i - 1].yc + v.yc) / 2 : -Infinity, v.yc - 0.75 * rowH, headY);
      const bot = Math.min(i < vals.length - 1 ? (v.yc + vals[i + 1].yc) / 2 : Infinity, v.yc + 0.6 * rowH);
      const rowLines = lines.filter(l => l.yc >= top && l.yc <= bot);
      let isin = "";
      let isinLine: Line | null = null;
      outer: for (const l of rowLines) {
        for (const w of l.words) {
          const c = w.t.replace(/[^A-Za-z0-9]/g, "");
          if (c.length === 12 && /\d/.test(c.slice(2))) {
            const f = fixIsin(c, known);
            if (f) { isin = f; isinLine = l; break outer; }
          }
        }
      }
      const named = rowLines.filter(l => l !== isinLine && !NOISE_LINE.test(l.text) && /[A-Za-zÄÖÜäöü]{2,}/.test(l.text));
      const nameLine = isinLine
        ? named.filter(l => l.yc > isinLine!.yc).sort((a, b) => a.yc - b.yc)[0] ?? named.sort((a, b) => b.yc - a.yc)[0]
        : named.sort((a, b) => Math.abs(a.yc - v.yc) - Math.abs(b.yc - v.yc))[0];
      const name = nameLine ? cleanName(nameLine.text, true) : "";
      const cands = nums
        .filter(n => n.yc >= top && n.yc <= bot && n.x0 >= nx1 && !signed(n))
        .sort((a, b) => a.x0 - b.x0)
        .map(n => n.v);
      return { name: name || isin || "Unbekannte Position", isin, value: v.v, cands: [...new Set(cands)] };
    })
    .filter(p => p.value > 0);
}
