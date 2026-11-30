import { useEffect, useState } from "react";
import { inferAssetClass } from "./core/portfolio";
import type { ParsedRow, Position } from "./core/types";
import type { FundData } from "./core/fundTypes";

const KEY = "depotanalyse.v2";

function load(): Position[] {
  try {
    const raw = localStorage.getItem(KEY);
    const d = raw ? JSON.parse(raw) : null;
    return Array.isArray(d?.positions) ? d.positions : [];
  } catch {
    return [];
  }
}

export function usePositions() {
  const [positions, setPositions] = useState<Position[]>(load);
  useEffect(() => {
    try { localStorage.setItem(KEY, JSON.stringify({ positions })); } catch { /* privater Modus */ }
  }, [positions]);
  return [positions, setPositions] as const;
}

let counter = 0;
export const newId = () => `p${Date.now().toString(36)}${(counter++).toString(36)}`;

export function toPosition(r: ParsedRow): Position {
  const ac = r.assetClass ?? inferAssetClass(r.name);
  return {
    id: newId(),
    name: r.name,
    isin: r.isin,
    value: r.value,
    currency: r.currency || "EUR",
    quantity: r.quantity,
    assetClass: ac,
    assetClassSource: r.assetClass ? "import" : "bezeichnung",
    cands: r.cands && r.cands.length > 1 ? r.cands : undefined
  };
}

/** Neue Zeilen übernehmen; gleiche ISIN ersetzt den alten Wert. */
export function mergeRows(current: Position[], rows: ParsedRow[]): Position[] {
  const next = [...current];
  for (const r of rows) {
    const i = r.isin ? next.findIndex(p => p.isin === r.isin) : -1;
    if (i > -1) next[i] = { ...next[i], value: r.value, cands: r.cands && r.cands.length > 1 ? r.cands : next[i].cands };
    else next.push(toPosition(r));
  }
  return next;
}

const FUNDS_KEY = "depotanalyse.funds.v1";

function loadFunds(): FundData[] {
  try {
    const d = JSON.parse(localStorage.getItem(FUNDS_KEY) ?? "[]");
    return Array.isArray(d) ? d : [];
  } catch {
    return [];
  }
}

/** Geladene Fondsdaten, lokal im Browser gespeichert */
export function useFunds() {
  const [funds, setFunds] = useState<FundData[]>(loadFunds);
  const [saveError, setSaveError] = useState("");
  useEffect(() => {
    try { localStorage.setItem(FUNDS_KEY, JSON.stringify(funds)); setSaveError(""); }
    catch { setSaveError("Der Browser-Speicher ist voll. Die Fondsdaten gelten nur bis zum Neuladen der Seite."); }
  }, [funds]);
  return [funds, setFunds, saveError] as const;
}

/** ISIN → Fondsdaten; bei mehreren Dateien für dieselbe ISIN gilt die mit dem jüngsten Stand */
export function fundIndex(funds: FundData[]): Map<string, FundData> {
  const m = new Map<string, FundData>();
  for (const f of funds) for (const i of f.isins) {
    const old = m.get(i);
    if (!old || old.asOf < f.asOf) m.set(i, f);
  }
  return m;
}
