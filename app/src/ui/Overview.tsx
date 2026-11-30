import { useMemo, useState } from "react";
import { formatEur, formatPct } from "../core/format";
import { summarize } from "../core/portfolio";
import type { Position } from "../core/types";
import { Donut, PALETTE } from "./Chart";

type SortKey = "weight" | "name" | "assetClass";

export function Overview({ positions, theme }: { positions: Position[]; theme: string }) {
  const s = useMemo(() => summarize(positions), [positions]);
  const [sort, setSort] = useState<SortKey>("weight");
  if (!s.count) return <section className="card empty">Noch keine Positionen mit Kurswert. Lies zuerst dein Depot ein.</section>;

  const items = [...s.items].sort((a, b) =>
    sort === "weight" ? b.weight - a.weight : sort === "name" ? a.name.localeCompare(b.name, "de") : a.assetClass.localeCompare(b.assetClass, "de") || b.weight - a.weight
  );
  const missingIsin = s.items.filter(i => !i.isin).reduce((a, i) => a + i.weight, 0);

  return (
    <>
      <div className="kpis">
        <Kpi label="Depotwert" value={formatEur(s.total)} />
        <Kpi label="Positionen" value={String(s.count)} />
        <Kpi label="Größte Position" value={formatPct(s.items[0].weight)} sub={s.items[0].name} />
        <Kpi label="Top 10 zusammen" value={formatPct(s.top10)} />
      </div>
      {missingIsin > 0 && (
        <p className="status warn">Bei {formatPct(missingIsin)} des Depots fehlt die ISIN. Ohne ISIN kann diese Position später nicht durchgerechnet werden.</p>
      )}
      <div className="grid-2">
        <Breakdown title="Anlageklassen" data={s.byClass} total={s.total} theme={theme} />
        <Breakdown title="Währungen" data={s.byCurrency} total={s.total} theme={theme} note="Handelswährung laut Depot. Die Währungen innerhalb der Fonds folgen mit der Durchschau." />
      </div>
      <section className="card">
        <div className="card-head">
          <h2>Einzelpositionen</h2>
          <label className="inline">Sortieren
            <select value={sort} onChange={e => setSort(e.target.value as SortKey)}>
              <option value="weight">nach Gewicht</option>
              <option value="name">nach Name</option>
              <option value="assetClass">nach Anlageklasse</option>
            </select>
          </label>
        </div>
        <div className="table-wrap">
          <table className="positions">
            <thead><tr><th>Bezeichnung</th><th>ISIN</th><th>Anlageklasse</th><th>Währung</th><th className="num">Kurswert</th><th className="num">Gewicht</th></tr></thead>
            <tbody>
              {items.map(i => (
                <tr key={i.id}>
                  <td>{i.name}</td>
                  <td className="mono muted">{i.isin || "–"}</td>
                  <td>{i.assetClass}</td>
                  <td>{i.currency}</td>
                  <td className="num">{formatEur(i.value)}</td>
                  <td className="num">
                    <div className="wbar"><span style={{ width: `${(i.weight / s.items[0].weight) * 100}%` }} /></div>
                    {formatPct(i.weight)}
                  </td>
                </tr>
              ))}
            </tbody>
            <tfoot><tr><td colSpan={4}><b>Summe</b></td><td className="num"><b>{formatEur(s.total)}</b></td><td className="num">100,0 %</td></tr></tfoot>
          </table>
        </div>
      </section>
    </>
  );
}

export function Kpi({ label, value, sub }: { label: string; value: string; sub?: string }) {
  return (
    <div className="kpi">
      <div className="kpi-label">{label}</div>
      <div className="kpi-value">{value}</div>
      {sub && <div className="kpi-sub" title={sub}>{sub}</div>}
    </div>
  );
}

export function Breakdown({ title, data, total, note, theme }: { title: string; data: [string, number][]; total: number; note?: string; theme: string }) {
  return (
    <section className="card">
      <h2>{title}</h2>
      <Donut key={theme} data={data} total={total} label={`${data.length} ${data.length === 1 ? "Gruppe" : "Gruppen"}`} />
      <table className="legend">
        <tbody>
          {data.map(([k, v], i) => (
            <tr key={k}>
              <td><i className="dot" style={{ background: PALETTE[i % PALETTE.length] }} />{k}</td>
              <td className="num">{formatPct(v)}</td>
              <td className="num muted">{formatEur(v * total, 0)}</td>
            </tr>
          ))}
        </tbody>
      </table>
      {note && <p className="muted small">{note}</p>}
    </section>
  );
}
