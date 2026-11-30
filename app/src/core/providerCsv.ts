import { parseCsvRows } from "./tableImport";
import { countryCode } from "./geo";
import { normalizeSector } from "./sectors";
import type { FundData, FundHolding, HoldingKind } from "./fundTypes";

/**
 * Bestandsliste eines ETF-Anbieters (iShares und ähnliche) aus CSV lesen.
 * Erkennt die Kopfzeile über die Spalte "Gewichtung (%)" bzw. "Weight (%)".
 */
export interface ProviderCsvResult {
  data: Omit<FundData, "fileName" | "loadedAt" | "isins"> & { isins: string[] } | null;
  sumWeights: number;
  warnings: string[];
}

const COL = {
  weight: /^(gewichtung|weight|anteil|gewicht)\b.*%?|% of|weighting/i,
  name: /^(name|bezeichnung|security name|issuer)$/i,
  ticker: /ticker|kürzel/i,
  isin: /^isin$/i,
  sector: /^(sektor|sector|branche|industry)/i,
  assetClass: /^(anlageklasse|asset class|asset type|wertpapierart)/i,
  location: /^(standort|location|land|country|domicile)/i,
  currency: /^(marktwährung|market currency|währung|currency)/i
};

const MONTHS: Record<string, string> = {
  jan: "01", feb: "02", mar: "03", mär: "03", mrz: "03", apr: "04", may: "05", mai: "05", jun: "06", jul: "07",
  aug: "08", sep: "09", oct: "10", okt: "10", nov: "11", dec: "12", dez: "12"
};

/** "Nov 27, 2026", "27.Nov.2026", "27.11.2026", "27/11/2026", "2026-11-27" → "2026-11-27" */
export function parseLooseDate(s: string): string | "" {
  const t = s.trim();
  let m = /(\d{4})-(\d{2})-(\d{2})/.exec(t);
  if (m) return `${m[1]}-${m[2]}-${m[3]}`;
  m = /(\d{1,2})[./](\d{1,2})[./](\d{4})/.exec(t);
  if (m) return `${m[3]}-${m[2].padStart(2, "0")}-${m[1].padStart(2, "0")}`;
  m = /(\d{1,2})[.\s/-]*([A-Za-zä]{3})[a-zä]*[.\s/-]*(\d{4})/.exec(t);
  if (m && MONTHS[m[2].toLowerCase()]) return `${m[3]}-${MONTHS[m[2].toLowerCase()]}-${m[1].padStart(2, "0")}`;
  m = /([A-Za-zä]{3})[a-zä]*\.?\s+(\d{1,2}),?\s+(\d{4})/.exec(t);
  if (m && MONTHS[m[1].toLowerCase()]) return `${m[3]}-${MONTHS[m[1].toLowerCase()]}-${m[2].padStart(2, "0")}`;
  return "";
}

export function parseWeight(s: string): number {
  let t = (s ?? "").replace(/[%\s"]/g, "");
  if (!t || t === "-") return NaN;
  const c = t.lastIndexOf(","), d = t.lastIndexOf(".");
  if (c > d) t = t.replace(/\./g, "").replace(",", ".");
  else t = t.replace(/,/g, "");
  const n = parseFloat(t);
  return Number.isFinite(n) ? n : NaN;
}

function kindOf(assetClass: string, sector: string): HoldingKind {
  const a = `${assetClass} ${sector}`.toLowerCase();
  if (/cash|money market|geldmarkt|futures|fx|deriv|liquid|währung/.test(a)) return "Liquidität/Derivate";
  if (/equity|aktie/.test(a)) return "Aktie";
  if (/fixed income|bond|anleihe|renten/.test(a)) return "Anleihe";
  if (/fund|fonds|etf/.test(a)) return "Fonds";
  return assetClass ? "Sonstiges" : "Aktie";
}

export function parseProviderCsv(text: string): ProviderCsvResult {
  return parseProviderRows(parseCsvRows(text));
}

/** Excel-2003-XML (so liefert iShares die ".xls"-Datei) in Zeilen umwandeln */
export function spreadsheetXmlRows(xml: string): string[][] {
  const dec = (s: string) => s.replace(/<[^>]+>/g, "").replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&apos;|&#39;/g, "'").trim();
  return [...xml.matchAll(/<(?:ss:)?Row\b[^>]*>([\s\S]*?)<\/(?:ss:)?Row>/g)].map(r =>
    [...r[1].matchAll(/<(?:ss:)?Cell\b[^>]*?(?:\/>|>([\s\S]*?)<\/(?:ss:)?Cell>)/g)].map(c => dec(c[1] ?? "")));
}

export function parseProviderRows(rows: string[][]): ProviderCsvResult {
  const warnings: string[] = [];
  const hi = rows.findIndex(r => r.some(c => COL.weight.test(c.trim())) && r.some(c => COL.name.test(c.trim()) || COL.ticker.test(c.trim())));
  if (hi < 0) return { data: null, sumWeights: 0, warnings: ["Keine Spalte „Gewichtung (%)“ bzw. „Weight (%)“ gefunden. Ist das eine Bestandsliste?"] };
  const head = rows[hi].map(c => c.trim());
  const idx = (re: RegExp) => head.findIndex(h => re.test(h));
  const col = {
    weight: idx(COL.weight), name: idx(COL.name), ticker: idx(COL.ticker), isin: idx(COL.isin), sector: idx(COL.sector),
    assetClass: idx(COL.assetClass), location: idx(COL.location), currency: idx(COL.currency)
  };
  // Datum und Fondsname aus den Zeilen über der Kopfzeile
  let asOf = "";
  let name = "";
  for (const r of rows.slice(0, hi)) {
    const line = r.join(" ").trim();
    if (!asOf && /(as of|per|stand|datum|date)/i.test(line)) asOf = parseLooseDate(r.slice(1).join(" ") || line);
    if (!name && r.length <= 2 && /ishares|etf|ucits|fonds|fund/i.test(r[0]) && !/as of|per\b|stand/i.test(r[0])) name = r[0].trim();
  }
  const holdings: FundHolding[] = [];
  for (const r of rows.slice(hi + 1)) {
    if (r.length < head.length - 2) { if (holdings.length) break; else continue; }
    const w = parseWeight(r[col.weight]);
    const nm = (col.name > -1 ? r[col.name] : "")?.trim() || (col.ticker > -1 ? r[col.ticker] : "")?.trim();
    if (!nm || !Number.isFinite(w)) continue;
    const sectorRaw = col.sector > -1 ? r[col.sector] : "";
    const ac = col.assetClass > -1 ? r[col.assetClass] : "";
    const kind = kindOf(ac, sectorRaw);
    const isin = col.isin > -1 ? r[col.isin]?.trim() : "";
    const ticker = col.ticker > -1 ? r[col.ticker]?.trim() : "";
    holdings.push({
      name: nm,
      isin: /^[A-Z]{2}[A-Z0-9]{9}\d$/.test(isin) ? isin : undefined,
      ticker: ticker && ticker !== "-" ? ticker : undefined,
      weight: w / 100,
      kind,
      sector: kind === "Aktie" ? normalizeSector(sectorRaw) : undefined,
      country: col.location > -1 ? countryCode(r[col.location]) : undefined,
      currency: col.currency > -1 ? r[col.currency]?.trim() || undefined : undefined
    });
  }
  const sumWeights = holdings.reduce((s, h) => s + h.weight, 0);
  if (!holdings.length) return { data: null, sumWeights: 0, warnings: ["Keine Positionen in der Bestandsliste gefunden."] };
  if (!asOf) warnings.push("Kein Datum („Stand“) in der Datei gefunden. Bitte die Originaldatei des Anbieters verwenden.");
  if (Math.abs(sumWeights - 1) > 0.05) warnings.push(`Die Gewichte ergeben ${(sumWeights * 100).toFixed(1).replace(".", ",")} % statt 100 %.`);
  return { data: { isins: [], name: name || "ETF", source: "Bestandsliste des Anbieters (CSV)", asOf, holdings }, sumWeights, warnings };
}
