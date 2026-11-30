/** ISIN prüfen und typische Texterkennungs-Fehler reparieren. */

export function isinValid(isin: string): boolean {
  if (!/^[A-Z]{2}[A-Z0-9]{9}\d$/.test(isin)) return false;
  const digits = isin
    .split("")
    .map(c => (/[A-Z]/.test(c) ? (c.charCodeAt(0) - 55).toString() : c))
    .join("");
  let sum = 0;
  let dbl = true;
  for (let i = digits.length - 2; i >= 0; i--) {
    let d = +digits[i];
    if (dbl) { d *= 2; if (d > 9) d -= 9; }
    sum += d;
    dbl = !dbl;
  }
  return (10 - (sum % 10)) % 10 === +digits[digits.length - 1];
}

const TO_LETTER: Record<string, string> = { "0": "O", "1": "I", "5": "S", "8": "B", "2": "Z", "6": "G" };
const TO_DIGIT: Record<string, string> = { O: "0", Q: "0", D: "0", I: "1", L: "1", S: "5", B: "8", E: "8", Z: "2", G: "6", T: "7" };
const CONFUSABLE: Record<string, string[]> = {
  O: ["0", "Q"], Q: ["0", "O"], D: ["0"], "0": ["O", "Q", "D"], S: ["5"], "5": ["S"], E: ["8"], B: ["8"],
  "8": ["B"], I: ["1"], L: ["1"], "1": ["I", "L"], Z: ["2"], "2": ["Z"], G: ["6"], "6": ["G"], T: ["7"]
};

/**
 * Versucht aus einem erkannten Text eine gültige ISIN zu machen.
 * `known` sind ISINs, die bevorzugt werden (z. B. bereits bekannte Fonds), falls mehrere Varianten passen.
 * Gibt null zurück, wenn keine gültige ISIN entsteht.
 */
export function fixIsin(raw: string, known: Set<string> = new Set()): string | null {
  const s = String(raw).toUpperCase().replace(/[^A-Z0-9]/g, "");
  if (s.length !== 12) return null;
  const variants = [s, s.replace(/^J/, "I"), s.replace(/^I/, "J"), s.replace(/^1/, "I"), s.replace(/^L/, "I")];
  let own: string | null = null;
  let other: string | null = null;
  for (const v of new Set(variants)) {
    const r = fixOne(v, known);
    if (r && known.has(r)) return r;
    if (r && v === s) own = r;
    else if (r && !other) other = r;
  }
  return own ?? other;
}

function fixOne(s: string, known: Set<string>): string | null {
  if (isinValid(s) && known.has(s)) return s;
  const cc = s.slice(0, 2).split("").map(c => TO_LETTER[c] ?? c).join("");
  const chk = TO_DIGIT[s[11]] ?? s[11];
  const zeros = cc + s.slice(2, 11).replace(/O/g, "0") + chk;

  const opts = s.slice(2, 11).split("").map(c => [c, ...(CONFUSABLE[c] ?? [])]);
  const n = opts.reduce((a, o) => a * o.length, 1);
  if (known.size && n <= 60000) {
    for (let k = 0; k < n; k++) {
      let x = k;
      let cand = cc;
      for (const o of opts) { cand += o[x % o.length]; x = Math.floor(x / o.length); }
      cand += chk;
      if (known.has(cand) && isinValid(cand)) return cand;
    }
  }
  if (isinValid(zeros) && zeros !== s) return zeros; // O statt 0 ist der häufigste Lesefehler
  if (isinValid(s) && /^[A-Z]{2}/.test(s)) return s;
  const simple = cc + s.slice(2, 11) + chk;
  return isinValid(simple) ? simple : null;
}
