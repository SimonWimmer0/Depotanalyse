import { useState } from "react";
import { formatEur, formatNumber, formatPct, parseAmount } from "../core/format";
import { isinValid } from "../core/isin";
import { ASSET_CLASSES, type AssetClass, type Position } from "../core/types";
import { newId } from "../state";

interface Props {
  positions: Position[];
  setPositions: (f: (p: Position[]) => Position[]) => void;
  ocrTotal: number;
  onDismissTotal: () => void;
}

export function ReviewTable({ positions, setPositions, ocrTotal, onDismissTotal }: Props) {
  const [undo, setUndo] = useState<Position[] | null>(null);
  const total = positions.reduce((a, p) => a + (p.value > 0 ? p.value : 0), 0);
  const update = (id: string, patch: Partial<Position>) => setPositions(ps => ps.map(p => (p.id === id ? { ...p, ...patch } : p)));
  const diff = ocrTotal > 0 ? Math.abs(total - ocrTotal) / ocrTotal : 0;

  return (
    <section className="card">
      <div className="card-head">
        <h2>Positionen prüfen</h2>
        <div className="row tight">
          <button className="btn small" onClick={() => setPositions(ps => [...ps, { id: newId(), name: "", isin: "", value: 0, currency: "EUR", assetClass: "Aktie", assetClassSource: "manuell" }])}>+ Position</button>
          <button className="btn small ghost" onClick={() => exportJson(positions)} disabled={!positions.length}>Exportieren</button>
          <label className="btn small ghost">Importieren
            <input type="file" accept="application/json" hidden onChange={async e => {
              const f = e.target.files?.[0]; if (!f) return;
              try { const d = JSON.parse(await f.text()); setPositions(() => (d.positions ?? []).map((p: Position) => ({ ...p, id: newId() }))); } catch { alertBox("Die Datei ist keine gültige Depot-Datei."); }
              e.target.value = "";
            }} />
          </label>
          <button className="btn small danger" disabled={!positions.length} onClick={() => { setUndo(positions); setPositions(() => []); onDismissTotal(); }}>Alle löschen</button>
        </div>
      </div>
      {undo && <p className="status info">Alle Positionen gelöscht. <button className="link" onClick={() => { setPositions(() => undo); setUndo(null); }}>Rückgängig</button></p>}
      {ocrTotal > 0 && positions.length > 0 && (
        <p className={"status " + (diff < 0.005 ? "ok" : "warn")}>
          {diff < 0.005
            ? <>Die Summe stimmt mit dem Depotwert im Screenshot überein ({formatEur(ocrTotal)}).</>
            : <>Im Screenshot steht ein Depotwert von <b>{formatEur(ocrTotal)}</b>, die Positionen ergeben {formatEur(total)}. Bitte die Werte prüfen. <button className="link" onClick={onDismissTotal}>Ausblenden</button></>}
        </p>
      )}
      {positions.length === 0 ? (
        <p className="empty">Noch keine Positionen. Lege oben Screenshots oder eine CSV-Datei ab.</p>
      ) : (
        <div className="table-wrap">
          <table className="review">
            <thead>
              <tr><th>Bezeichnung</th><th>ISIN</th><th>Anlageklasse</th><th>Währung</th><th className="num">Kurswert (€)</th><th className="num">Anteil</th><th aria-label="Aktionen" /></tr>
            </thead>
            <tbody>
              {positions.map(p => {
                const badIsin = !!p.isin && !isinValid(p.isin);
                return (
                  <tr key={p.id}>
                    <td data-label="Bezeichnung"><input value={p.name} placeholder="Bezeichnung" onChange={e => update(p.id, { name: e.target.value })} /></td>
                    <td data-label="ISIN">
                      <input className={"mono" + (badIsin ? " invalid" : "") + (!p.isin ? " missing" : "")} value={p.isin} maxLength={12} placeholder="fehlt"
                        title={badIsin ? "Die Prüfziffer passt nicht. Bitte mit dem Screenshot vergleichen." : ""}
                        onChange={e => update(p.id, { isin: e.target.value.toUpperCase().replace(/\s/g, "") })} />
                    </td>
                    <td data-label="Anlageklasse">
                      <select value={p.assetClass} title={p.assetClassSource === "bezeichnung" ? "Aus der Bezeichnung abgeleitet" : ""}
                        onChange={e => update(p.id, { assetClass: e.target.value as AssetClass, assetClassSource: "manuell" })}>
                        {ASSET_CLASSES.map(a => <option key={a}>{a}</option>)}
                      </select>
                    </td>
                    <td data-label="Währung"><input className="mono short" value={p.currency} maxLength={3} onChange={e => update(p.id, { currency: e.target.value.toUpperCase() })} /></td>
                    <td data-label="Kurswert (€)" className="num">
                      <ValueInput value={p.value} onChange={v => update(p.id, { value: v })} />
                      {p.cands && (
                        <div className="cands" title="Andere Zahlen aus derselben Zeile im Screenshot. Antippen, um sie zu übernehmen.">
                          {p.cands.map((c, i) => (
                            <button key={i} className={"cand" + (c === p.value ? " on" : "")} onClick={() => update(p.id, { value: c })}>{formatNumber(c)}</button>
                          ))}
                        </div>
                      )}
                    </td>
                    <td data-label="Anteil" className="num share">{total && p.value > 0 ? formatPct(p.value / total) : "–"}</td>
                    <td><button className="icon" aria-label="Position löschen" title="Löschen" onClick={() => setPositions(ps => ps.filter(x => x.id !== p.id))}>✕</button></td>
                  </tr>
                );
              })}
            </tbody>
            <tfoot>
              <tr><td colSpan={4}><b>Summe</b></td><td className="num"><b>{formatEur(total)}</b></td><td className="num">100 %</td><td /></tr>
            </tfoot>
          </table>
        </div>
      )}
    </section>
  );
}

function ValueInput({ value, onChange }: { value: number; onChange: (v: number) => void }) {
  const [text, setText] = useState<string | null>(null);
  return (
    <input className="num" inputMode="decimal" placeholder="0,00"
      value={text ?? (value ? formatNumber(value) : "")}
      onFocus={() => setText(value ? formatNumber(value) : "")}
      onChange={e => setText(e.target.value)}
      onBlur={() => { const v = parseAmount(text ?? ""); onChange(isNaN(v) ? 0 : v); setText(null); }} />
  );
}

function exportJson(positions: Position[]) {
  const blob = new Blob([JSON.stringify({ exportiert: new Date().toISOString(), positions }, null, 2)], { type: "application/json" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = "depot.json";
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

function alertBox(msg: string) {
  // bewusst ohne Browser-Dialog: kurze Meldung oben einblenden
  const el = document.createElement("div");
  el.className = "toast";
  el.textContent = msg;
  document.body.appendChild(el);
  setTimeout(() => el.remove(), 4000);
}
