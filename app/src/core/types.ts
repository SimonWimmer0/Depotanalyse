export const ASSET_CLASSES = [
  "Aktie",
  "Aktienfonds/ETF",
  "Anleihe",
  "Anleihenfonds/ETF",
  "Mischfonds",
  "Zertifikat",
  "Rohstoff",
  "Immobilienfonds",
  "Geldmarkt/Liquidität",
  "Sonstiges"
] as const;
export type AssetClass = (typeof ASSET_CLASSES)[number];

export interface Position {
  id: string;
  name: string;
  isin: string;
  /** Kurswert in EUR */
  value: number;
  /** Handelswährung laut Depot (z. B. "EUR") */
  currency: string;
  quantity?: number;
  assetClass: AssetClass;
  /** woher die Anlageklasse stammt */
  assetClassSource: "bezeichnung" | "manuell" | "import";
  /** andere Zahlen derselben Zeile (nur nach Screenshot-Erkennung), zum schnellen Korrigieren */
  cands?: number[];
}

/** Rohergebnis eines Imports vor dem Anlegen der Positionen */
export interface ParsedRow {
  name: string;
  isin: string;
  value: number;
  currency?: string;
  quantity?: number;
  assetClass?: AssetClass;
  cands?: number[];
}

export interface ImportIssue {
  row?: number;
  level: "error" | "warning";
  message: string;
}

export interface OcrWord {
  t: string;
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}
