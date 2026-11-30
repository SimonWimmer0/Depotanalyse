import { useEffect, useRef, useState } from "react";
import readXlsxFile from "read-excel-file";
import { importCsv, rowsToPositions } from "../core/tableImport";
import type { ImportIssue, ParsedRow } from "../core/types";
import { formatEur } from "../core/format";
import { recognize } from "../ocr";

interface Shot { id: number; file: File; url: string }

export function ImportPanel({ onRows, onTotal }: { onRows: (rows: ParsedRow[]) => void; onTotal: (t: number) => void }) {
  const [shots, setShots] = useState<Shot[]>([]);
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState<{ p: number; msg: string } | null>(null);
  const [status, setStatus] = useState<{ kind: "ok" | "error" | "info"; text: string } | null>(null);
  const [issues, setIssues] = useState<ImportIssue[]>([]);
  const [zoom, setZoom] = useState<string | null>(null);
  const [over, setOver] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  const addFiles = (files: File[]) => {
    const imgs = files.filter(f => f.type.startsWith("image/"));
    const tables = files.filter(f => !f.type.startsWith("image/"));
    if (imgs.length) setShots(s => [...s, ...imgs.map((file, i) => ({ id: Date.now() + i, file, url: URL.createObjectURL(file) }))]);
    tables.forEach(importTable);
  };

  useEffect(() => {
    const onPaste = (e: ClipboardEvent) => {
      const files = [...(e.clipboardData?.files ?? [])];
      if (files.some(f => f.type.startsWith("image/"))) { e.preventDefault(); addFiles(files); }
    };
    document.addEventListener("paste", onPaste);
    return () => document.removeEventListener("paste", onPaste);
  });

  async function importTable(file: File) {
    setIssues([]);
    try {
      const res = /\.xlsx$/i.test(file.name)
        ? rowsToPositions(await readXlsxFile(file))
        : importCsv(await file.text());
      setIssues(res.issues);
      if (res.rows.length) {
        onRows(res.rows);
        setStatus({ kind: "ok", text: `${res.rows.length} Positionen aus „${file.name}“ übernommen.` });
      } else setStatus({ kind: "error", text: `Aus „${file.name}“ konnten keine Positionen gelesen werden.` });
    } catch (e) {
      setStatus({ kind: "error", text: `„${file.name}“ konnte nicht gelesen werden. Unterstützt werden CSV und XLSX.` });
    }
  }

  async function runOcr() {
    setBusy(true);
    setStatus(null);
    try {
      const res = await recognize(shots.map(s => s.file), (p, msg) => setProgress({ p, msg }));
      if (!res.rows.length) {
        setStatus({ kind: "error", text: "Es wurden keine Positionen erkannt. Ist die Spalte mit dem Kurswert im Bild zu sehen?" });
      } else {
        onRows(res.rows);
        onTotal(res.total);
        const sum = res.rows.reduce((a, r) => a + r.value, 0);
        setStatus({
          kind: "ok",
          text: `${res.rows.length} Positionen erkannt (Summe ${formatEur(sum)}). Bitte unten kurz prüfen, besonders Werte und ISINs.`
        });
      }
    } catch (e) {
      setStatus({ kind: "error", text: "Die Texterkennung ist fehlgeschlagen: " + (e as Error).message });
    } finally {
      setBusy(false);
      setProgress(null);
    }
  }

  return (
    <section className="card">
      <div className="card-head">
        <h2>Depot einlesen</h2>
        <span className="muted small">Alles wird nur in diesem Browser verarbeitet.</span>
      </div>
      <div
        className={"drop" + (over ? " over" : "")}
        onDragOver={e => { e.preventDefault(); setOver(true); }}
        onDragLeave={() => setOver(false)}
        onDrop={e => { e.preventDefault(); setOver(false); addFiles([...e.dataTransfer.files]); }}
        onClick={() => fileRef.current?.click()}
        role="button"
        tabIndex={0}
        onKeyDown={e => { if (e.key === "Enter" || e.key === " ") fileRef.current?.click(); }}
      >
        <input ref={fileRef} type="file" hidden multiple accept="image/*,.csv,.txt,.xlsx"
          onChange={e => { addFiles([...(e.target.files ?? [])]); e.target.value = ""; }} />
        <strong>Screenshots oder CSV/Excel hier ablegen</strong>
        <span className="muted">oder klicken zum Auswählen · Screenshots auch mit Strg+V einfügen</span>
      </div>

      {shots.length > 0 && (
        <>
          <div className="shots">
            {shots.map(s => (
              <figure key={s.id} className="shot">
                <img src={s.url} alt="Screenshot" onClick={() => setZoom(s.url)} title="Vergrößern" />
                <button className="x" aria-label="Entfernen" onClick={() => setShots(x => x.filter(y => y.id !== s.id))}>×</button>
              </figure>
            ))}
          </div>
          <div className="row">
            <button className="btn primary" disabled={busy} onClick={runOcr}>
              {busy ? "Wird gelesen …" : `${shots.length} Screenshot${shots.length > 1 ? "s" : ""} auswerten`}
            </button>
            {progress && <span className="muted small">{progress.msg}</span>}
          </div>
          {progress && <progress max={1} value={progress.p} />}
        </>
      )}

      {status && <p className={"status " + status.kind}>{status.text}</p>}
      {issues.length > 0 && (
        <ul className="issues">
          {issues.map((i, k) => <li key={k} className={i.level}>{i.message}</li>)}
        </ul>
      )}
      <details className="help">
        <summary>Welche Dateien gehen?</summary>
        <p>Screenshots der Depotübersicht deiner Bank, möglichst ohne Verkleinerung. Die Spalte mit dem Kurswert (z. B. „Kurswert aktuell in EUR“) muss sichtbar sein. Mehrere Screenshots für lange Depots sind kein Problem, doppelte Positionen werden über die ISIN erkannt.</p>
        <p>CSV oder Excel mit einer Kopfzeile. Erkannt werden Spalten wie <code>Bezeichnung</code>, <code>ISIN</code>, <code>Kurswert</code>, <code>Stück</code>, <code>Kurs</code>, <code>Währung</code>. Fehlt der Kurswert, wird er aus Stück × Kurs berechnet.</p>
      </details>
      {zoom && (
        <div className="lightbox" onClick={() => setZoom(null)} role="dialog" aria-label="Screenshot groß">
          <img src={zoom} alt="Screenshot groß" />
        </div>
      )}
    </section>
  );
}
