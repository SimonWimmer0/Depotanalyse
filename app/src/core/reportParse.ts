import { parseAmount } from "./format";
import type { FundData, FundHolding, HoldingKind } from "./fundTypes";

/**
 * Liest die "Vermögensaufstellung" aus dem Text eines Rechenschafts- oder Halbjahresberichts
 * (österreichisches Schema nach InvFG, z. B. Raiffeisen KAG). Eingabe: Textzeilen in Lesereihenfolge.
 */
export interface ReportParseResult {
  data: Omit<FundData, "fileName" | "loadedAt"> | null;
  /** Summe der gelesenen Anteile am Fondsvermögen (0..1) */
  sumWeights: number;
  warnings: string[];
}

const CURRENCIES = new Set("EUR USD CHF GBP JPY CAD AUD NZD HKD SGD SEK NOK DKK PLN CZK HUF RON TRY ZAR BRL MXN CLP COP PEN CNY CNH TWD KRW INR IDR THB MYR PHP ILS SAR AED QAR KWD EGP".split(" "));
const ISIN_RE = /\b([A-Z]{2}[A-Z0-9]{9}\d)\b/;
const PCT_END = /(-\s?)?(\d{1,3},\d{2})\s?%\s*$/;

function kindOf(type: string, ogaw: boolean): HoldingKind {
  if (ogaw || /investment|fonds|ogaw|etf|166/i.test(type)) return "Fonds";
  if (/aktie|adr|gdr|partizip|reit/i.test(type)) return "Aktie";
  if (/anleihe|bond|pfandbr|schuldv|obligation|wandel/i.test(type)) return "Anleihe";
  return "Sonstiges";
}

/** Eine Zeile der Vermögensaufstellung lesen, oder null */
export function parseHoldingLine(line: string): (FundHolding & { type: string }) | null {
  const t = line.replace(/\s+/g, " ").trim();
  const m = ISIN_RE.exec(t);
  const pm = PCT_END.exec(t);
  if (!m || !pm) return null;
  const before = t.slice(0, m.index).trim();
  const ogaw = /OGAW|§\s?166/.test(before);
  const type = before.replace(/OGAW.*$|§\s?166.*$/, "").trim();
  const rest = t.slice(m.index + m[1].length, pm.index).trim();
  // Währung: erstes bekanntes Kürzel, auf das eine Zahl folgt
  const tokens = rest.split(" ");
  let ci = -1;
  for (let i = 1; i < tokens.length - 1; i++) {
    if (CURRENCIES.has(tokens[i]) && /^-?[\d.]+(,\d+)?$/.test(tokens[i + 1])) { ci = i; break; }
  }
  if (ci < 1) return null;
  let ticker: string | undefined;
  const last = tokens[ci - 1];
  if (ci > 1 && /^[A-Z0-9/.]{1,8}$/.test(last) && kindOf(type, ogaw) === "Aktie") ticker = last.replace(/\/$/, "");
  const name = tokens.slice(0, ticker ? ci - 1 : ci).join(" ").replace(/\s-\s/g, "-").trim();
  const weight = parseAmount(pm[2]) / 100 * (pm[1] ? -1 : 1);
  if (!Number.isFinite(weight)) return null;
  return { isin: m[1], name, ticker, weight, kind: kindOf(type, ogaw), currency: tokens[ci], type };
}

function isoDate(d: string) {
  const [dd, mm, yy] = d.split(".");
  return `${yy}-${mm}-${dd}`;
}

export function parseReport(lines: string[]): ReportParseResult {
  const warnings: string[] = [];
  let asOf = "";
  let name = "";
  let inList = false;
  let kindOfReport = "";
  let altName = "";
  const holdings: FundHolding[] = [];
  const classIsins = new Set<string>();
  const seen = new Set<string>();

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i].replace(/\s+/g, " ").trim();
    if (!line) continue;
    const va = /Vermögensaufstellung in EUR per (\d{2}\.\d{2}\.\d{4})/.exec(line);
    if (va && !/\.{5,}/.test(line)) { asOf = isoDate(va[1]); inList = true; }
    if (!altName) {
      const nm = /^(.+?)\s*\(ein (?:Anlage|Investment)fonds/.exec(line);
      if (nm && nm[1].length < 80 && !/[():]/.test(nm[1])) altName = nm[1].replace(/\s-\s/g, "-").trim();
    }
    // Ende der Liste: Liste der Käufe/Verkäufe außerhalb der Vermögensaufstellung
    if (inList && /getätigte Käufe und Verkäufe/.test(line)) inList = false;
    // Anteilsklassen: Tabelle "Errechneter Wert je Anteil" mit Ertragstyp
    if (!altName) {
      const rj = /(?:Rechnungsjahr|Berichtszeitraum) \d{2}\.\d{2}\.\d{4} – \d{2}\.\d{2}\.\d{4} (\D.+)$/.exec(line);
      if (rj && rj[1].length < 80) altName = rj[1].replace(/\s-\s/g, "-").trim();
    }
    if (!name && /^(Rechenschafts|Halbjahres)bericht$/.test(line)) {
      // Titel steht über dem Berichtstyp, ggf. getrennt durch "(ein Anlagefonds von …)"
      for (let j = i - 1; j >= Math.max(0, i - 5); j--) {
        const c = lines[j].replace(/\s+/g, " ").trim();
        if (!c || /Anlagefonds|Investmentfonds|Capital Management|^\(|\)$/.test(c)) continue;
        if (/[a-z]/.test(c) && c.length < 80) name = c.replace(/\s-\s/g, "-");
        break;
      }
    }
    if (/Halbjahresbericht/i.test(line)) kindOfReport ||= "Halbjahresbericht";
    if (/Rechenschaftsbericht/i.test(line)) kindOfReport ||= "Rechenschaftsbericht";
    if (/Ausschüttung|Thesaurierung/i.test(line)) {
      for (const x of line.match(new RegExp(ISIN_RE.source, "g")) ?? []) classIsins.add(x);
    }
    if (/^ISIN\b/.test(line)) {
      const all = line.match(new RegExp(ISIN_RE.source, "g")) ?? [];
      if (all.length && all.every(x => x.startsWith("AT"))) all.forEach(x => classIsins.add(x));
    }
    if (!inList) continue;
    let h = parseHoldingLine(line);
    // umbrochene Bezeichnung: mit der nächsten Zeile zusammen versuchen
    if (!h && ISIN_RE.test(line) && i + 1 < lines.length) {
      h = parseHoldingLine(line + " " + lines[i + 1]);
      if (h) i++;
    }
    if (!h) continue;
    const key = h.isin + "|" + h.weight;
    if (seen.has(key)) continue;
    seen.add(key);
    const { type: _t, ...rest } = h;
    holdings.push(rest);
  }
  const sumWeights = holdings.reduce((s, h) => s + h.weight, 0);
  if (!asOf) warnings.push("Keine „Vermögensaufstellung in EUR per …“ gefunden. Ist das ein Rechenschafts- oder Halbjahresbericht?");
  if (!holdings.length) return { data: null, sumWeights: 0, warnings: warnings.length ? warnings : ["Keine Wertpapierzeilen gefunden."] };
  if (sumWeights < 0.8) warnings.push(`Gelesene Anteile ergeben nur ${(sumWeights * 100).toFixed(1).replace(".", ",")} % des Fondsvermögens. Möglicherweise fehlen Zeilen.`);
  return {
    data: { isins: [...classIsins], name: name || altName || "Fonds", source: kindOfReport || "Fondsbericht", asOf, holdings },
    sumWeights,
    warnings
  };
}
