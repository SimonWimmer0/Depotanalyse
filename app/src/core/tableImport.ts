/**
 * CSV-/Excel-Import: Spalten werden über ihre Überschrift erkannt.
 * Pflicht: Bezeichnung oder ISIN, und entweder Kurswert oder Stückzahl × Kurs.
 */
import { parseAmount } from "./format";
import { isinValid } from "./isin";
import { ASSET_CLASSES, type AssetClass, type ImportIssue, type ParsedRow } from "./types";

type Field = "name" | "isin" | "value" | "quantity" | "price" | "currency" | "assetClass";

const HEADERS: Record<Field, RegExp> = {
  isin: /^isin$|isin/i,
  name: /^(name|bezeichnung|wertpapier|titel|produkt|instrument|security)/i,
  value: /(kurswert|marktwert|positionswert|wert|betrag|market\s*value|value|amount)/i,
  quantity: /(stück|stk|menge|anzahl|nominale|quantity|shares|units)/i,
  price: /^(kurs|preis|price|kurs aktuell|aktueller kurs)/i,
  currency: /(währung|whr|wäh|currency|ccy)/i,
  assetClass: /(anlageklasse|asset\s*class|art|typ)/i
};

export function detectDelimiter(text: string): string {
  const head = text.split(/\r?\n/).slice(0, 5).join("\n");
  const counts = [";", "\t", ","].map(d => [d, head.split(d).length] as const);
  counts.sort((a, b) => b[1] - a[1]);
  return counts[0][0];
}

/** Einfacher CSV-Parser mit Anführungszeichen-Unterstützung */
export function parseCsvRows(text: string, delimiter = detectDelimiter(text)): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = "";
  let quoted = false;
  const t = text.replace(/^﻿/, "");
  for (let i = 0; i < t.length; i++) {
    const c = t[i];
    if (quoted) {
      if (c === '"' && t[i + 1] === '"') { field += '"'; i++; }
      else if (c === '"') quoted = false;
      else field += c;
    } else if (c === '"') quoted = true;
    else if (c === delimiter) { row.push(field); field = ""; }
    else if (c === "\n" || c === "\r") {
      if (c === "\r" && t[i + 1] === "\n") i++;
      row.push(field); rows.push(row); row = []; field = "";
    } else field += c;
  }
  if (field || row.length) { row.push(field); rows.push(row); }
  return rows.filter(r => r.some(c => c.trim()));
}

function mapHeader(header: string[]): Partial<Record<Field, number>> {
  const map: Partial<Record<Field, number>> = {};
  // Reihenfolge: spezifische Felder zuerst, damit "Kurswert" nicht als "Kurs" gilt
  const order: Field[] = ["isin", "currency", "quantity", "value", "price", "assetClass", "name"];
  for (const f of order) {
    const idx = header.findIndex((h, i) => HEADERS[f].test(h.trim()) && !Object.values(map).includes(i));
    if (idx > -1) map[f] = idx;
  }
  return map;
}

export interface TableImportResult { rows: ParsedRow[]; issues: ImportIssue[] }

export function rowsToPositions(cells: unknown[][]): TableImportResult {
  const issues: ImportIssue[] = [];
  const rows: ParsedRow[] = [];
  const str = (v: unknown) => (v == null ? "" : String(v)).trim();
  const headerIdx = cells.findIndex(r => r.some(c => /isin|bezeichnung|wertpapier|name|kurswert|marktwert/i.test(str(c))));
  if (headerIdx < 0) {
    issues.push({ level: "error", message: "Keine Kopfzeile gefunden. Die Datei braucht Spalten wie „ISIN“, „Bezeichnung“ und „Kurswert“." });
    return { rows, issues };
  }
  const map = mapHeader(cells[headerIdx].map(str));
  if (map.name == null && map.isin == null) issues.push({ level: "error", message: "Spalte „Bezeichnung“ oder „ISIN“ fehlt." });
  if (map.value == null && (map.quantity == null || map.price == null))
    issues.push({ level: "error", message: "Spalte „Kurswert“ fehlt (oder „Stück“ und „Kurs“, um ihn zu berechnen)." });
  if (issues.length) return { rows, issues };

  cells.slice(headerIdx + 1).forEach((r, k) => {
    const line = headerIdx + k + 2;
    const get = (f: Field) => (map[f] != null ? r[map[f]!] : undefined);
    const name = str(get("name"));
    const isinRaw = str(get("isin")).toUpperCase().replace(/\s/g, "");
    if (!name && !isinRaw) return;
    if (/^(summe|gesamt|total)/i.test(name)) return;
    let value = parseAmount(get("value"));
    const quantity = parseAmount(get("quantity"));
    const price = parseAmount(get("price"));
    if (isNaN(value) && !isNaN(quantity) && !isNaN(price)) value = quantity * price;
    if (isNaN(value) || value <= 0) {
      issues.push({ row: line, level: "error", message: `Zeile ${line} (${name || isinRaw}): kein gültiger Kurswert.` });
      return;
    }
    let isin = isinRaw;
    if (isin && !isinValid(isin)) {
      issues.push({ row: line, level: "warning", message: `Zeile ${line}: ISIN „${isinRaw}“ ist ungültig und wurde nicht übernommen.` });
      isin = "";
    }
    const ac = str(get("assetClass"));
    rows.push({
      name: name || isin,
      isin,
      value,
      quantity: isNaN(quantity) ? undefined : quantity,
      currency: str(get("currency")).toUpperCase() || undefined,
      assetClass: (ASSET_CLASSES as readonly string[]).includes(ac) ? (ac as AssetClass) : undefined
    });
  });
  if (!rows.length && !issues.length) issues.push({ level: "error", message: "Die Datei enthält keine Positionen." });
  return { rows, issues };
}

export function importCsv(text: string): TableImportResult {
  return rowsToPositions(parseCsvRows(text));
}
