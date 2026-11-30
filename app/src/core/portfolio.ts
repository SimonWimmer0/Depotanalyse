/** Anlageklasse aus der Bezeichnung ableiten und Depot zusammenfassen. */
import type { AssetClass, Position } from "./types";

const RULES: [RegExp, AssetClass][] = [
  [/geldmarkt|money\s*market|overnight|tagesgeld|liquidit|cash/i, "Geldmarkt/Liquidität"],
  [/\b\d+([.,]\d+)?\s?%\s*rc\b|aktienanleihe|reverse\s*conv|express|zertifikat|bonus|discount|turbo|optionsschein/i, "Zertifikat"],
  [/gold|silber|silver|rohstoff|commodit|platin/i, "Rohstoff"],
  [/immobilien|real\s*estate|reit|property/i, "Immobilienfonds"],
  [/misch|multi[\s-]*asset|balanced|ausgewogen|strategie|portfolio\s*(defensiv|dynamisch)/i, "Mischfonds"],
  [/bond|anleihe|renten|\bgov\b|gov\.|govt|treasury|\bcorp\b|\bbd\.?\b|aggregate|obligation/i, "Anleihenfonds/ETF"],
  [/\b(etf|ucits|fonds|fund|ishs\w*|isiv|ishares|vanguard|xtrackers|amundi|spdr|invesco|raiff|r-system|r\s?syst|kag)\b|\(sz\)|\(r\)|\bR[\s-]/i, "Aktienfonds/ETF"]
];

export function inferAssetClass(name: string): AssetClass {
  for (const [re, cls] of RULES) if (re.test(name)) {
    if (cls === "Anleihenfonds/ETF" && !/fonds|etf|ucits|\(sz\)|\(r\)|\bR[\s-]|ishs|isiv|raiff|bd\.|kag|\bT$/i.test(name)) return "Anleihe";
    return cls;
  }
  return "Aktie";
}

export interface Summary {
  total: number;
  count: number;
  items: (Position & { weight: number })[];
  byClass: [string, number][];
  byCurrency: [string, number][];
  top10: number;
}

function group(items: { weight: number }[], key: (i: any) => string): [string, number][] {
  const m = new Map<string, number>();
  for (const i of items) m.set(key(i), (m.get(key(i)) ?? 0) + i.weight);
  return [...m.entries()].sort((a, b) => b[1] - a[1]);
}

export function summarize(positions: Position[]): Summary {
  const valid = positions.filter(p => p.value > 0);
  const total = valid.reduce((a, p) => a + p.value, 0);
  const items = valid.map(p => ({ ...p, weight: total ? p.value / total : 0 })).sort((a, b) => b.weight - a.weight);
  return {
    total,
    count: items.length,
    items,
    byClass: group(items, i => i.assetClass),
    byCurrency: group(items, i => i.currency || "EUR"),
    top10: items.slice(0, 10).reduce((a, i) => a + i.weight, 0)
  };
}
