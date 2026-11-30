import type { FundData, FundHolding, HoldingKind } from "./fundTypes";
import type { AssetClass, Position } from "./types";
import { countryName, regionOf } from "./geo";

/**
 * Durchschau: Fonds werden rekursiv in ihre Bestandteile zerlegt (auch Fonds in Fonds)
 * und gleiche Titel über das ganze Depot zusammengefasst.
 * Fehlende oder veraltete Fondsdaten werden NICHT geschätzt, sondern als "nicht durchschaubar" ausgewiesen.
 */

export const FUND_CLASSES: AssetClass[] = ["Aktienfonds/ETF", "Anleihenfonds/ETF", "Mischfonds", "Immobilienfonds"];

export interface Contribution {
  /** ISIN der Depotposition (Fonds) oder "" für direkt gehalten */
  fundIsin: string;
  fundName: string;
  value: number;
}

export interface Exposure {
  key: string;
  isin?: string;
  ticker?: string;
  name: string;
  kind: HoldingKind;
  sector?: string;
  country?: string;
  currency?: string;
  value: number;
  /** Anteil am gesamten Depot */
  weight: number;
  direct: number;
  contributions: Contribution[];
}

export type OpaqueReason = "keine Daten" | "veraltet" | "Unterfonds ohne Daten" | "Zirkelbezug" | "zu tief verschachtelt";

export interface Opaque {
  isin: string;
  name: string;
  value: number;
  reason: OpaqueReason;
  /** über welche Depotposition (leer = direkt) */
  via: string;
  asOf?: string;
}

export interface LookThroughResult {
  total: number;
  exposures: Exposure[];
  opaque: Opaque[];
  opaqueTotal: number;
  /** im Fonds nicht einzeln ausgewiesener Rest (Liquidität, Abgrenzungen, Rundung) */
  residualTotal: number;
  /** welche Fondsdaten wurden verwendet */
  used: { isin: string; name: string; asOf: string; source: string }[];
}

export interface LookThroughOptions {
  maxDepth?: number;
  /** ab wie vielen Monaten Fondsdaten als veraltet gelten */
  maxAgeMonths?: number;
  today?: Date;
}

export function isFundPosition(p: Position, funds: Map<string, FundData>): boolean {
  return FUND_CLASSES.includes(p.assetClass) || funds.has(p.isin);
}

export function monthsBetween(isoDate: string, today: Date): number {
  const d = new Date(isoDate + "T00:00:00Z");
  if (isNaN(d.getTime())) return Infinity;
  return (today.getTime() - d.getTime()) / (1000 * 60 * 60 * 24 * 30.44);
}

const kindFromClass = (c: AssetClass): HoldingKind =>
  c === "Aktie" ? "Aktie" : c === "Anleihe" ? "Anleihe" : c === "Geldmarkt/Liquidität" ? "Liquidität/Derivate" : FUND_CLASSES.includes(c) ? "Fonds" : "Sonstiges";

/** Firmennamen vergleichbar machen: "ALPHABET INC-CL A" ≈ "Alphabet Inc. Class A" */
export function nameKey(name: string): string {
  const words = name.toUpperCase().replace(/[^A-Z0-9 ]+/g, " ").split(" ").filter(Boolean);
  const stop = new Set(["INC", "CORP", "CORPORATION", "PLC", "AG", "SA", "NV", "LTD", "CO", "THE", "REG", "HOLDING", "HOLDINGS", "GROUP", "SE", "ASA", "AB", "OYJ", "SPA", "CLASS", "CL", "A", "B", "C", "ORD", "SHS", "COMPANY", "LIMITED"]);
  return words.filter(w => !stop.has(w)).slice(0, 2).join(" ");
}

/** Schlüssel ohne ISIN: Ticker + Name */
const altKey = (h: { ticker?: string; name: string }) => (h.ticker ? `T:${h.ticker.toUpperCase()}|${nameKey(h.name).split(" ")[0] ?? ""}` : `N:${nameKey(h.name)}`);

export function lookThrough(positions: Position[], funds: Map<string, FundData>, opts: LookThroughOptions = {}): LookThroughResult {
  const maxDepth = opts.maxDepth ?? 5;
  const maxAge = opts.maxAgeMonths ?? 12;
  const today = opts.today ?? new Date();
  const total = positions.reduce((s, p) => s + (p.value || 0), 0);

  const raw: { h: FundHolding; value: number; fundIsin: string; fundName: string }[] = [];
  const opaque: Opaque[] = [];
  const used = new Map<string, LookThroughResult["used"][number]>();
  let residualTotal = 0;

  const expand = (isin: string, name: string, value: number, path: string[], top: { isin: string; name: string }) => {
    const via = top.isin === isin ? "" : top.name;
    if (path.includes(isin)) { opaque.push({ isin, name, value, reason: "Zirkelbezug", via }); return; }
    if (path.length >= maxDepth) { opaque.push({ isin, name, value, reason: "zu tief verschachtelt", via }); return; }
    const f = funds.get(isin);
    if (!f) { opaque.push({ isin, name, value, reason: path.length ? "Unterfonds ohne Daten" : "keine Daten", via }); return; }
    if (monthsBetween(f.asOf, today) > maxAge) { opaque.push({ isin, name, value, reason: "veraltet", via, asOf: f.asOf }); return; }
    used.set(isin, { isin, name: f.name, asOf: f.asOf, source: f.source });
    let sum = 0;
    for (const h of f.holdings) {
      const v = value * h.weight;
      sum += h.weight;
      if (h.kind === "Fonds" && h.isin) {
        expand(h.isin, h.name, v, [...path, isin], top);
      } else {
        raw.push({ h, value: v, fundIsin: top.isin, fundName: top.name });
      }
    }
    const rest = value * (1 - sum);
    if (Math.abs(rest) > 1e-9) {
      residualTotal += rest;
      raw.push({ h: { name: "Liquidität und Sonstiges im Fonds", weight: 1 - sum, kind: "Liquidität/Derivate" }, value: rest, fundIsin: top.isin, fundName: top.name });
    }
  };

  for (const p of positions) {
    if (!(p.value > 0)) continue;
    if (isFundPosition(p, funds) && p.isin) {
      expand(p.isin, p.name, p.value, [], { isin: p.isin, name: p.name });
    } else if (isFundPosition(p, funds)) {
      opaque.push({ isin: "", name: p.name, value: p.value, reason: "keine Daten", via: "" });
    } else {
      raw.push({ h: { isin: p.isin || undefined, name: p.name, weight: 1, kind: kindFromClass(p.assetClass), currency: p.currency }, value: p.value, fundIsin: "", fundName: "" });
    }
  }

  // Aliase: Ticker/Name → ISIN, damit Quellen ohne ISIN-Spalte zusammengeführt werden
  const alias = new Map<string, string>();
  for (const { h } of raw) if (h.isin) {
    alias.set(altKey(h), h.isin);
    const nk = nameKey(h.name);
    if (nk.includes(" ")) alias.set(`N:${nk}`, h.isin);
  }
  const findIsin = (h: FundHolding) => h.isin ?? alias.get(altKey(h)) ?? alias.get(`N:${nameKey(h.name)}`);
  // Branche/Land aus allen Quellen sammeln (z. B. Raiffeisen-Bericht hat keine Branche, iShares-Liste schon)
  const info = new Map<string, { sector?: string; country?: string }>();
  const remember = (k: string, h: FundHolding) => {
    const i = info.get(k) ?? {};
    if (!i.sector && h.sector) i.sector = h.sector;
    if (!i.country && h.country) i.country = h.country;
    info.set(k, i);
  };

  const map = new Map<string, Exposure>();
  for (const { h, value, fundIsin, fundName } of raw) {
    const isin = findIsin(h);
    const key = h.kind === "Liquidität/Derivate" && !isin ? "__liq" : isin ?? altKey(h);
    remember(key, h);
    if (h.isin) remember(altKey(h), h);
    let e = map.get(key);
    if (!e) {
      e = { key, isin, ticker: h.ticker, name: key === "__liq" ? "Liquidität und Sonstiges in Fonds" : h.name, kind: h.kind, currency: h.currency, value: 0, weight: 0, direct: 0, contributions: [] };
      map.set(key, e);
    }
    e.value += value;
    if (!e.ticker && h.ticker) e.ticker = h.ticker;
    if (!fundIsin) e.direct += value;
    else {
      const c = e.contributions.find(c => c.fundIsin === fundIsin);
      if (c) c.value += value; else e.contributions.push({ fundIsin, fundName, value });
    }
  }
  for (const e of map.values()) {
    const i = info.get(e.key) ?? {};
    const j = e.ticker ? info.get(altKey(e)) ?? {} : {};
    e.sector = i.sector ?? j.sector;
    e.country = i.country ?? j.country ?? (e.isin && e.kind !== "Fonds" && !e.isin.startsWith("XS") ? e.isin.slice(0, 2) : undefined);
    e.weight = total ? e.value / total : 0;
    e.contributions.sort((a, b) => b.value - a.value);
  }
  const exposures = [...map.values()].filter(e => Math.abs(e.value) > 1e-9).sort((a, b) => b.value - a.value);
  const opaqueTotal = opaque.reduce((s, o) => s + o.value, 0);
  return { total, exposures, opaque, opaqueTotal, residualTotal, used: [...used.values()] };
}

export interface Breakdown { label: string; value: number; weight: number }

/** Aufteilung nach Branche, Land, Region oder Währung; nicht durchschaubare Teile bleiben als eigener Posten sichtbar. */
export function breakdown(r: LookThroughResult, by: "sector" | "country" | "region" | "currency" | "kind"): Breakdown[] {
  const m = new Map<string, number>();
  const add = (k: string, v: number) => m.set(k, (m.get(k) ?? 0) + v);
  for (const e of r.exposures) {
    let k: string;
    if (by === "kind") k = e.kind;
    else if (e.kind === "Liquidität/Derivate") k = "Liquidität/Derivate";
    else if (by === "sector") k = e.kind === "Aktie" ? e.sector ?? "Branche nicht zugeordnet" : e.kind === "Anleihe" ? "Anleihen" : e.kind === "Fonds" ? "Fonds" : "Sonstiges";
    else if (by === "country") k = countryName(e.country);
    else if (by === "region") k = regionOf(e.country);
    else k = e.currency ?? "Unbekannt";
    add(k, e.value);
  }
  if (r.opaqueTotal) add("Nicht durchschaubar", r.opaqueTotal);
  return [...m.entries()].map(([label, value]) => ({ label, value, weight: r.total ? value / r.total : 0 })).sort((a, b) => b.value - a.value);
}
