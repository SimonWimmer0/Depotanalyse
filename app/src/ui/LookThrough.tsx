import { useMemo, useRef, useState } from "react";
import { formatEur, formatPct } from "../core/format";
import { breakdown, isFundPosition, lookThrough, monthsBetween, type Exposure, type LookThroughResult } from "../core/lookthrough";
import { countryName } from "../core/geo";
import type { FundData } from "../core/fundTypes";
import type { Position } from "../core/types";
import { readFundFile } from "../fundFiles";
import { fundIndex } from "../state";
import { Breakdown, Kpi } from "./Overview";

const fmtDate = (iso: string) => (iso ? iso.split("-").reverse().join(".") : "–");
const MAX_AGE = 12;

interface Props {
  positions: Position[];
  funds: FundData[];
  setFunds: (f: (old: FundData[]) => FundData[]) => void;
  saveError: string;
  theme: string;
}

export function LookThrough({ positions, funds, setFunds, saveError, theme }: Props) {
  const index = useMemo(() => fundIndex(funds), [funds]);
  const r = useMemo(() => lookThrough(positions, index, { maxAgeMonths: MAX_AGE }), [positions, index]);
  if (!positions.length) return <section className="card empty">Noch keine Positionen. Lies zuerst dein Depot ein.</section>;
  const covered = r.total ? 1 - r.opaqueTotal / r.total : 0;
  const stocks = r.exposures.filter(e => e.kind === "Aktie");
  const toPairs = (b: ReturnType<typeof breakdown>, n = 9): [string, number][] => {
    const top = b.slice(0, n).map(x => [x.label, x.weight] as [string, number]);
    const rest = b.slice(n).reduce((s, x) => s + x.weight, 0);
    return rest > 0 ? [...top, ["Übrige", rest]] : top;
  };
  return (
    <>
      <FundSources positions={positions} funds={funds} index={index} setFunds={setFunds} saveError={saveError} />
      <div className="kpis">
        <Kpi label="Durchschaut" value={formatPct(covered)} sub={r.opaqueTotal ? `${formatEur(r.opaqueTotal, 0)} nicht durchschaubar` : "ganzes Depot"} />
        <Kpi label="Einzeltitel" value={String(stocks.length + r.exposures.filter(e => e.kind === "Anleihe").length)} sub={`${stocks.length} Aktien`} />
        <Kpi label="Größter Einzeltitel" value={stocks[0] ? formatPct(stocks[0].weight) : "–"} sub={stocks[0]?.name} />
        <Kpi label="Top 10 Aktien" value={formatPct(stocks.slice(0, 10).reduce((s, e) => s + e.weight, 0))} />
      </div>
      {r.opaque.length > 0 && <OpaqueList r={r} />}
      <div className="grid-2">
        <Breakdown title="Branchen" data={toPairs(breakdown(r, "sector"), 12)} total={r.total} theme={theme}
          note="Branche laut Bestandsliste des Anbieters. Titel aus Fondsberichten ohne Branchenangabe werden über ISIN oder Kürzel mit den geladenen Bestandslisten abgeglichen." />
        <Breakdown title="Regionen" data={toPairs(breakdown(r, "region"))} total={r.total} theme={theme}
          note="Land laut Anbieter, sonst nach dem Länderkürzel der ISIN (Sitz des Emittenten)." />
      </div>
      <div className="grid-2">
        <Breakdown title="Länder" data={toPairs(breakdown(r, "country"))} total={r.total} theme={theme} />
        <Breakdown title="Währungen der Titel" data={toPairs(breakdown(r, "currency"))} total={r.total} theme={theme} note="Handelswährung der einzelnen Titel nach Durchschau." />
      </div>
      <TitleTable r={r} />
    </>
  );
}

function FundSources({ positions, funds, index, setFunds, saveError }: { positions: Position[]; funds: FundData[]; index: Map<string, FundData>; setFunds: Props["setFunds"]; saveError: string }) {
  const fundPos = positions.filter(p => isFundPosition(p, index)).sort((a, b) => b.value - a.value);
  const [msg, setMsg] = useState<{ level: "ok" | "warn" | "error"; text: string; list?: string[] } | null>(null);
  const [busy, setBusy] = useState("");
  const multi = useRef<HTMLInputElement>(null);
  const today = new Date();

  async function load(files: File[], target?: Position) {
    const notes: string[] = [];
    const added: FundData[] = [];
    let unassigned = 0;
    for (const f of files) {
      setBusy(`Lese ${f.name} …`);
      const res = await readFundFile(f);
      notes.push(...res.warnings.map(w => `${f.name}: ${w}`));
      if (!res.data) continue;
      const d = res.data;
      if (target && target.isin && !d.isins.includes(target.isin)) d.isins = [...d.isins, target.isin];
      const matches = fundPos.filter(p => d.isins.includes(p.isin));
      if (!matches.length) { unassigned++; notes.push(`${f.name}: keiner Depotposition zuordenbar (enthaltene ISINs: ${d.isins.join(", ") || "keine"}). Bitte über „Datei laden“ in der passenden Zeile laden.`); continue; }
      added.push(d);
      notes.unshift(`${d.name}: ${d.holdings.length} Titel, Stand ${fmtDate(d.asOf)} → ${matches.map(m => m.name).join(", ")}`);
    }
    setBusy("");
    if (added.length) {
      setFunds(old => [...old.filter(o => !added.some(a => a.isins.some(i => o.isins.includes(i)) && a.name === o.name && a.asOf === o.asOf && a.fileName === o.fileName)), ...added]);
    }
    setMsg({ level: added.length && !unassigned && notes.length === added.length ? "ok" : added.length ? "warn" : "error", text: added.length ? `${added.length} ${added.length === 1 ? "Datei" : "Dateien"} übernommen.` : "Nichts übernommen.", list: notes });
  }

  function remove(isin: string) {
    setFunds(old => old.flatMap(f => {
      if (!f.isins.includes(isin)) return [f];
      const rest = f.isins.filter(i => i !== isin);
      return rest.length && fundPos.some(p => rest.includes(p.isin)) ? [{ ...f, isins: rest }] : [];
    }));
  }

  return (
    <section className="card">
      <div className="card-head">
        <h2>Fondsdaten</h2>
        <div className="row tight">
          <input ref={multi} type="file" accept=".pdf,.csv,.xls,.xml,.txt" multiple hidden onChange={e => { const fs = [...(e.target.files ?? [])]; e.target.value = ""; if (fs.length) load(fs); }} />
          <button className="btn small" onClick={() => multi.current?.click()}>Mehrere Dateien laden</button>
        </div>
      </div>
      <p className="muted small">Die Durchschau rechnet nur mit echten Anbieterdaten: dem Rechenschafts- oder Halbjahresbericht (PDF, Teil „Vermögensaufstellung“) oder der Bestandsliste des ETF-Anbieters (CSV). Die Dateien werden nur in deinem Browser gelesen.</p>
      {fundPos.length === 0 ? <p className="muted">Im Depot sind keine Fonds oder ETFs erkannt. Die Anlageklasse lässt sich im Import korrigieren.</p> : (
        <div className="table-wrap">
          <table className="funds">
            <thead><tr><th>Fonds / ETF</th><th className="num">Wert</th><th>Daten</th><th></th></tr></thead>
            <tbody>
              {fundPos.map(p => {
                const f = index.get(p.isin);
                const age = f ? monthsBetween(f.asOf, today) : 0;
                return (
                  <tr key={p.id}>
                    <td>{p.name}<div className="mono muted small">{p.isin || "ISIN fehlt"}</div></td>
                    <td className="num">{formatEur(p.value, 0)}</td>
                    <td className="small">
                      {!f ? <span className="pill warn">fehlt · nicht durchschaubar</span>
                        : age > MAX_AGE ? <span className="pill warn">veraltet · Stand {fmtDate(f.asOf)}</span>
                          : <span className="pill ok">Stand {fmtDate(f.asOf)}</span>}
                      {f && <div className="muted">{f.source} · {f.holdings.length} Titel · {f.fileName}</div>}
                    </td>
                    <td className="num">
                      <FilePick label={f ? "Ersetzen" : "Datei laden"} disabled={!p.isin || !!busy} onFile={file => load([file], p)} />
                      {f && <button className="icon" title="Fondsdaten entfernen" aria-label="Fondsdaten entfernen" onClick={() => remove(p.isin)}>✕</button>}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
      {busy && <p className="status info">{busy}</p>}
      {saveError && <p className="status warn">{saveError}</p>}
      {msg && (
        <div className={`status ${msg.level}`}>
          {msg.text}
          {msg.list && msg.list.length > 0 && <ul className="issues">{msg.list.map((t, i) => <li key={i}>{t}</li>)}</ul>}
        </div>
      )}
      <details className="help">
        <summary>Woher bekomme ich die Dateien?</summary>
        <ul>
          <li><b>Raiffeisen-Fonds:</b> auf rcm.at beim Fonds unter „Dokumente“ den neuesten <i>Halbjahresbericht</i> oder <i>Rechenschaftsbericht</i> als PDF speichern. Ein Bericht gilt für alle Anteilsklassen des Fonds und wird automatisch zugeordnet.</li>
          <li><b>iShares-ETFs:</b> auf der Produktseite bei „Positionen“ den Download „Alle Positionen“ / „Detailed Holdings“ als CSV oder XLS speichern.</li>
          <li><b>Andere Anbieter:</b> jede Bestandsliste als CSV mit einer Spalte „Gewichtung (%)“ bzw. „Weight (%)“ und Name.</li>
          <li>Daten älter als {MAX_AGE} Monate gelten als veraltet und werden nicht eingerechnet.</li>
        </ul>
      </details>
    </section>
  );
}

function FilePick({ label, onFile, disabled }: { label: string; onFile: (f: File) => void; disabled?: boolean }) {
  const ref = useRef<HTMLInputElement>(null);
  return (
    <>
      <input ref={ref} type="file" accept=".pdf,.csv,.xls,.xml,.txt" hidden onChange={e => { const f = e.target.files?.[0]; e.target.value = ""; if (f) onFile(f); }} />
      <button className="btn small" disabled={disabled} onClick={() => ref.current?.click()}>{label}</button>
    </>
  );
}

function OpaqueList({ r }: { r: LookThroughResult }) {
  return (
    <section className="card">
      <h2>Nicht durchschaubar: {formatEur(r.opaqueTotal)} ({formatPct(r.opaqueTotal / r.total)})</h2>
      <p className="muted small">Dieser Teil ist in den Auswertungen unten als eigener Posten „Nicht durchschaubar“ enthalten. Es wird nichts geschätzt.</p>
      <table className="legend">
        <tbody>
          {r.opaque.map((o, i) => (
            <tr key={i}>
              <td>{o.name}{o.via && <span className="muted small"> · über {o.via}</span>}<div className="muted small">{o.reason}{o.asOf ? ` (Stand ${fmtDate(o.asOf)})` : ""}</div></td>
              <td className="num">{formatPct(o.value / r.total)}</td>
              <td className="num muted">{formatEur(o.value, 0)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  );
}

function TitleTable({ r }: { r: LookThroughResult }) {
  const [q, setQ] = useState("");
  const [open, setOpen] = useState<string | null>(null);
  const [limit, setLimit] = useState(50);
  const list = r.exposures.filter(e => !q || `${e.name} ${e.isin ?? ""} ${e.ticker ?? ""} ${e.sector ?? ""}`.toLowerCase().includes(q.toLowerCase()));
  const max = r.exposures[0]?.weight || 1;
  return (
    <section className="card">
      <div className="card-head">
        <h2>Einzeltitel nach Durchschau</h2>
        <input className="search" placeholder="Suchen (Name, ISIN, Branche)" value={q} onChange={e => setQ(e.target.value)} />
      </div>
      <p className="muted small">Gleiche Titel aus verschiedenen Fonds und direkt gehaltene Aktien sind zusammengefasst. Zeile antippen zeigt, woher der Anteil kommt.</p>
      <div className="table-wrap">
        <table className="positions titles">
          <thead><tr><th>Titel</th><th>Branche</th><th>Land</th><th className="num">Wert</th><th className="num">Anteil</th></tr></thead>
          <tbody>
            {list.slice(0, limit).map(e => (
              <Row key={e.key} e={e} max={max} open={open === e.key} onToggle={() => setOpen(open === e.key ? null : e.key)} />
            ))}
          </tbody>
        </table>
      </div>
      {list.length > limit && <div className="row"><button className="btn small" onClick={() => setLimit(l => l + 100)}>Weitere anzeigen ({list.length - limit})</button></div>}
    </section>
  );
}

function Row({ e, max, open, onToggle }: { e: Exposure; max: number; open: boolean; onToggle: () => void }) {
  const sources = (e.direct ? 1 : 0) + e.contributions.length;
  return (
    <>
      <tr className="click" onClick={onToggle} aria-expanded={open}>
        <td>{e.name}<div className="muted small">{e.kind !== "Aktie" ? `${e.kind} · ` : ""}{e.isin ?? e.ticker ?? ""}{sources > 1 ? ` · aus ${sources} Quellen` : ""}</div></td>
        <td>{e.kind === "Aktie" ? e.sector ?? <span className="muted">nicht zugeordnet</span> : <span className="muted">–</span>}</td>
        <td>{e.country ? countryName(e.country) : <span className="muted">–</span>}</td>
        <td className="num">{formatEur(e.value)}</td>
        <td className="num"><div className="wbar"><span style={{ width: `${Math.max(0, e.weight / max) * 100}%` }} /></div>{formatPct(e.weight, 2)}</td>
      </tr>
      {open && (
        <tr className="detail">
          <td colSpan={5}>
            <table className="legend">
              <tbody>
                {e.direct > 0 && <tr><td>Direkt im Depot</td><td className="num">{formatEur(e.direct)}</td></tr>}
                {e.contributions.map(c => <tr key={c.fundIsin}><td>über {c.fundName}</td><td className="num">{formatEur(c.value)}</td></tr>)}
              </tbody>
            </table>
          </td>
        </tr>
      )}
    </>
  );
}
