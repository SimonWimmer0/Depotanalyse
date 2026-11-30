import { useEffect, useState } from "react";
import { ImportPanel } from "./ui/ImportPanel";
import { ReviewTable } from "./ui/ReviewTable";
import { Overview } from "./ui/Overview";
import { LookThrough } from "./ui/LookThrough";
import { mergeRows, useFunds, usePositions } from "./state";

type Tab = "import" | "overview" | "lookthrough";

export function App() {
  const [positions, setPositions] = usePositions();
  const [funds, setFunds, fundsSaveError] = useFunds();
  const [tab, setTab] = useState<Tab>(positions.length ? "overview" : "import");
  const [ocrTotal, setOcrTotal] = useState(0);
  const [theme, setTheme] = useState<string>(() => {
    try { return localStorage.getItem("depotanalyse.theme") ?? "auto"; } catch { return "auto"; }
  });

  useEffect(() => {
    const root = document.documentElement;
    if (theme === "auto") root.removeAttribute("data-theme"); else root.setAttribute("data-theme", theme);
    try { localStorage.setItem("depotanalyse.theme", theme); } catch { /* egal */ }
  }, [theme]);

  // effektives Farbschema, damit Diagramme bei Wechsel neu gezeichnet werden
  const [sysDark, setSysDark] = useState(() => window.matchMedia("(prefers-color-scheme: dark)").matches);
  useEffect(() => {
    const mq = window.matchMedia("(prefers-color-scheme: dark)");
    const f = () => setSysDark(mq.matches);
    mq.addEventListener("change", f);
    return () => mq.removeEventListener("change", f);
  }, []);
  const effective = theme === "auto" ? (sysDark ? "dark" : "light") : theme;

  return (
    <>
      <header className="top">
        <div className="wrap top-inner">
          <div className="brand"><span className="logo" aria-hidden="true" />Depotanalyse</div>
          <nav className="tabs" role="tablist">
            <button role="tab" aria-selected={tab === "import"} className={tab === "import" ? "on" : ""} onClick={() => setTab("import")}>Import</button>
            <button role="tab" aria-selected={tab === "overview"} className={tab === "overview" ? "on" : ""} onClick={() => setTab("overview")}>Übersicht</button>
            <button role="tab" aria-selected={tab === "lookthrough"} className={tab === "lookthrough" ? "on" : ""} onClick={() => setTab("lookthrough")}>Durchschau</button>
          </nav>
          <button className="theme" onClick={() => setTheme(effective === "dark" ? "light" : "dark")} aria-label="Hell/Dunkel umschalten" title="Hell/Dunkel">
            {effective === "dark" ? "☀" : "☾"}
          </button>
        </div>
      </header>
      <main className="wrap">
        <p className="disclaimer"><b>Keine Anlageberatung.</b> Diese App liefert eine Analyse deines Depots, keine Empfehlung zum Kauf oder Verkauf. Deine Depotdaten bleiben in diesem Browser und werden nirgends hochgeladen.</p>
        {tab === "import" ? (
          <>
            <ImportPanel onRows={rows => setPositions(ps => mergeRows(ps, rows))} onTotal={setOcrTotal} />
            <ReviewTable positions={positions} setPositions={setPositions} ocrTotal={ocrTotal} onDismissTotal={() => setOcrTotal(0)} />
            {positions.length > 0 && (
              <div className="row end"><button className="btn primary" onClick={() => setTab("overview")}>Zur Übersicht →</button></div>
            )}
          </>
        ) : tab === "overview" ? (
          <Overview positions={positions} theme={effective} />
        ) : (
          <LookThrough positions={positions} funds={funds} setFunds={setFunds} saveError={fundsSaveError} theme={effective} />
        )}
        <footer className="foot muted small">
          Phase 2 · Durchschau nur mit echten Anbieterdaten · Keine Gewähr für die Richtigkeit der Erkennung.
        </footer>
      </main>
    </>
  );
}
