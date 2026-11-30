(function () {
  const D = window.DEPOT_DATA, P = window.DepotParse;
  const $ = (s, el = document) => el.querySelector(s);
  const $$ = (s, el = document) => [...el.querySelectorAll(s)];
  const STORE = "depotanalyse.v1";

  const state = { positions: [], images: [], charts: {} };
  let uid = 1;

  // ---------- Hilfen ----------
  const fmtEur = v => (v || 0).toLocaleString("de-DE", { style: "currency", currency: "EUR", maximumFractionDigits: 0 });
  const fmtEur2 = v => (v || 0).toLocaleString("de-DE", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const fmtPct = (v, d = 1) => ((v || 0) * 100).toLocaleString("de-DE", { minimumFractionDigits: d, maximumFractionDigits: d }) + " %";
  const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

  function toast(msg, ms = 3200) {
    const t = $("#toast"); t.textContent = msg; t.classList.add("show");
    clearTimeout(toast._t); toast._t = setTimeout(() => t.classList.remove("show"), ms);
  }
  function save() {
    try { localStorage.setItem(STORE, JSON.stringify({ positions: state.positions })); } catch (e) { /* privat-modus */ }
  }
  function load() {
    try {
      const d = JSON.parse(localStorage.getItem(STORE) || "null");
      if (d && Array.isArray(d.positions)) state.positions = d.positions.map(p => ({ ...p, id: uid++ }));
      const k = localStorage.getItem(STORE + ".key");
      if (k) { $("#apiKey").value = k; $("#rememberKey").checked = true; }
    } catch (e) { /* ignorieren */ }
  }

  // Farben (kategorisch, in hell/dunkel lesbar)
  const PALETTE = ["#2f6fdb", "#f2a33a", "#2bb39a", "#d9548c", "#8a63d2", "#5fb0e8", "#e5683f", "#8fbf3f", "#c9a227", "#4f5d75", "#b07cc6", "#3fa7a0", "#e08bb4", "#9aa5b1", "#6e8b3d", "#c0504d"];
  const FIXED = { "Nicht zuordenbar": "#9aa5b1", "Unbekannt": "#9aa5b1", "Sonstige": "#b8a98f" };
  const colorFor = (label, i) => FIXED[label] || PALETTE[i % PALETTE.length];

  // ---------- Tabs ----------
  function showTab(name) {
    $$(".tab").forEach(b => b.classList.toggle("active", b.dataset.tab === name));
    $$(".panel").forEach(p => p.classList.toggle("active", p.id === "tab-" + name));
    if (name === "overview") renderOverview();
    if (name === "proposal") renderTarget();
    window.scrollTo({ top: 0, behavior: "smooth" });
  }
  $$(".tab").forEach(b => b.addEventListener("click", () => showTab(b.dataset.tab)));
  $$("[data-goto]").forEach(b => b.addEventListener("click", () => showTab(b.dataset.goto)));

  // ---------- Bilder ----------
  function addImageFile(file) {
    if (!file || !file.type.startsWith("image/")) return;
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = reader.result;
      state.images.push({ id: uid++, dataUrl, mediaType: file.type, base64: dataUrl.split(",")[1] });
      renderThumbs();
    };
    reader.readAsDataURL(file);
  }
  function renderThumbs() {
    $("#thumbs").innerHTML = state.images.map(img =>
      `<figure class="thumb"><img src="${img.dataUrl}" alt="Screenshot" title="Zum Vergrößern antippen"><button class="x" data-id="${img.id}" title="Entfernen" aria-label="Screenshot entfernen">×</button></figure>`).join("");
    $$("#thumbs img").forEach(im => im.addEventListener("click", () => {
      $("#lightboxImg").src = im.src; $("#lightbox").showModal();
    }));
    $$("#thumbs .x").forEach(b => b.addEventListener("click", () => {
      state.images = state.images.filter(i => i.id !== +b.dataset.id); renderThumbs();
    }));
    $("#btnRecognize").disabled = !state.images.length;
    $("#ocrStatus").textContent = state.images.length ? state.images.length + " Screenshot(s) bereit" : "";
  }
  const dz = $("#dropzone");
  $("#fileInput").addEventListener("change", e => { [...e.target.files].forEach(addImageFile); e.target.value = ""; });
  ["dragenter", "dragover"].forEach(ev => dz.addEventListener(ev, e => { e.preventDefault(); dz.classList.add("over"); }));
  ["dragleave", "drop"].forEach(ev => dz.addEventListener(ev, e => { e.preventDefault(); dz.classList.remove("over"); }));
  dz.addEventListener("drop", e => [...e.dataTransfer.files].forEach(addImageFile));
  document.addEventListener("paste", e => {
    const items = [...(e.clipboardData || {}).items || []].filter(i => i.type.startsWith("image/"));
    if (!items.length) return;
    e.preventDefault();
    items.forEach(i => addImageFile(i.getAsFile()));
    showTab("import");
    toast("Screenshot eingefügt");
  });

  // Erkennungs-Modus
  $$("input[name=engine]").forEach(r => r.addEventListener("change", () => {
    $("#aiSettings").hidden = $("input[name=engine]:checked").value !== "ai";
  }));
  $("#rememberKey").addEventListener("change", e => {
    try {
      if (e.target.checked) localStorage.setItem(STORE + ".key", $("#apiKey").value);
      else localStorage.removeItem(STORE + ".key");
    } catch (err) { /* ignorieren */ }
  });
  $("#apiKey").addEventListener("input", () => {
    try { if ($("#rememberKey").checked) localStorage.setItem(STORE + ".key", $("#apiKey").value); } catch (e) { }
  });

  // Bild für OCR vorbereiten: vergrößern, Graustufen, Kontrast; dunkle Designs invertieren
  function preprocess(dataUrl) {
    return new Promise(resolve => {
      const img = new Image();
      img.onload = () => {
        const scale = Math.min(3, Math.max(1, 1800 / img.width));
        const c = document.createElement("canvas");
        c.width = img.width * scale; c.height = img.height * scale;
        const ctx = c.getContext("2d");
        ctx.imageSmoothingQuality = "high";
        ctx.drawImage(img, 0, 0, c.width, c.height);
        const d = ctx.getImageData(0, 0, c.width, c.height), px = d.data;
        let sum = 0;
        for (let i = 0; i < px.length; i += 4) sum += 0.299 * px[i] + 0.587 * px[i + 1] + 0.114 * px[i + 2];
        const dark = sum / (px.length / 4) < 110;
        for (let i = 0; i < px.length; i += 4) {
          let g = 0.299 * px[i] + 0.587 * px[i + 1] + 0.114 * px[i + 2];
          if (dark) g = 255 - g;
          px[i] = px[i + 1] = px[i + 2] = g;
        }
        ctx.putImageData(d, 0, 0);
        resolve(c.toDataURL("image/png"));
      };
      img.src = dataUrl;
    });
  }

  $("#btnRecognize").addEventListener("click", async () => {
    const engine = $("input[name=engine]:checked").value;
    const btn = $("#btnRecognize"), status = $("#ocrStatus"), prog = $("#ocrProgress");
    btn.disabled = true;
    try {
      let found = [];
      if (engine === "ai") {
        const key = $("#apiKey").value.trim();
        if (!key) { toast("Bitte zuerst einen API-Key eintragen."); return; }
        status.textContent = "KI liest die Screenshots …";
        prog.hidden = false; prog.removeAttribute("value");
        found = await window.DepotAI.recognizeImages(key, state.images);
        $("#rawText").textContent = JSON.stringify(found, null, 1);
      } else {
        if (!window.Tesseract) throw new Error("Texterkennung konnte nicht geladen werden (Internetverbindung?).");
        prog.hidden = false; prog.value = 0;
        status.textContent = "Texterkennung wird geladen …";
        const n = state.images.length;
        let step = 0;
        const worker = await Tesseract.createWorker("deu+eng", 1, {
          logger: m => { if (m.status === "recognizing text") prog.value = (step + m.progress) / (n * 2); }
        });
        let textRows = "", textBlocks = "";
        const layoutFound = [];
        try {
          for (let i = 0; i < n; i++) {
            status.textContent = `Texterkennung Bild ${i + 1} von ${n} …`;
            const src = await preprocess(state.images[i].dataUrl);
            // Durchgang 1: verstreuter Text mit Wortpositionen (für Tabellen mit Spalten)
            await worker.setParameters({ tessedit_pageseg_mode: "11" });
            const r1 = await worker.recognize(src);
            textBlocks += r1.data.text + "\n";
            const words = (r1.data.words || []).map(w => ({ t: w.text, x0: w.bbox.x0, y0: w.bbox.y0, x1: w.bbox.x1, y1: w.bbox.y1 }));
            layoutFound.push(...P.parseLayout(words));
            step++;
            // Durchgang 2: zeilenweise (Name, Stück, Wert in einer Zeile)
            await worker.setParameters({ tessedit_pageseg_mode: "6", preserve_interword_spaces: "1" });
            textRows += (await worker.recognize(src)).data.text + "\n";
            step++;
          }
        } finally { await worker.terminate(); }
        $("#rawText").textContent = textRows + "\n----- Einzelwörter -----\n" + textBlocks;
        state.ocrTotal = P.findTotal(textRows + "\n" + textBlocks);
        let textFound = P.parseText(textRows);
        const alt = P.parseText(textBlocks);
        if (alt.length > textFound.length) textFound = alt;
        P.chooseColumn(textFound, state.ocrTotal);
        // Tabellen-Erkennung bevorzugen, wenn sie ähnlich viele Positionen findet
        const dedup = new Map();
        layoutFound.forEach(p => { const k = p.isin || p.name.toLowerCase() + "|" + p.value; if (!dedup.has(k)) dedup.set(k, p); });
        const layoutList = [...dedup.values()];
        found = layoutList.length >= 2 || !textFound.length ? layoutList : textFound;
        P.attachIsins(found, P.harvestIsins(textBlocks + "\n" + textRows));
      }
      if (!found.length) {
        toast("Keine Positionen erkannt. Prüfe den Rohtext oder trage die Positionen manuell ein.", 5000);
        status.textContent = "Keine Positionen erkannt.";
      } else {
        addPositions(found);
        status.textContent = `${found.length} Position(en) erkannt. Bitte unten prüfen.`;
        toast(`${found.length} Positionen übernommen. Bitte Werte kurz prüfen.`);
      }
    } catch (e) {
      console.error(e);
      status.textContent = "Fehler: " + e.message;
      toast("Fehler: " + e.message, 6000);
    } finally {
      btn.disabled = !state.images.length;
      prog.hidden = true;
    }
  });

  $("#lightbox").addEventListener("click", () => $("#lightbox").close());

  // ---------- Positionen ----------
  function addPositions(list) {
    list.forEach(p => {
      const existing = p.isin && state.positions.find(x => x.isin && x.isin === p.isin);
      if (existing) { existing.value = p.value || existing.value; return; }
      state.positions.push({
        id: uid++, name: p.name || p.isin || "Neue Position", isin: p.isin || "",
        value: +p.value || 0, type: p.type || "", regionOverride: "", sectorOverride: "",
        aiRegion: p.aiRegion || "", aiSector: p.aiSector || "",
        cands: (p.cands || []).length > 1 ? p.cands : undefined
      });
    });
    renderTable(); save();
  }

  $("#btnParseText").addEventListener("click", () => {
    const t = $("#pasteText").value.trim();
    if (!t) return toast("Bitte zuerst Text einfügen.");
    const found = P.parseText(t);
    if (!found.length) return toast("Im Text wurden keine Positionen gefunden.");
    addPositions(found); toast(`${found.length} Positionen übernommen.`);
  });
  $("#btnDemo").addEventListener("click", () => {
    addPositions([
      { name: "Vanguard FTSE All-World UCITS ETF Acc", isin: "IE00BK5BQT80", value: 18400 },
      { name: "iShares Core S&P 500 UCITS ETF", isin: "IE00B5BMR087", value: 9200 },
      { name: "iShares Nasdaq 100 UCITS ETF", isin: "IE00B53SZB19", value: 4300 },
      { name: "Apple Inc.", isin: "US0378331005", value: 3150 },
      { name: "NVIDIA Corp.", isin: "US67066G1040", value: 2800 },
      { name: "Erste Group Bank AG", isin: "AT0000652011", value: 1900 },
      { name: "Verbund AG", isin: "AT0000746409", value: 1200 },
      { name: "Allianz SE", isin: "DE0008404005", value: 1450 },
      { name: "Xetra-Gold", isin: "DE000A0S9GB0", value: 2100 },
      { name: "iShares Core Euro Govt Bond UCITS ETF", isin: "IE00B4WXJJ64", value: 3000 }
    ]);
    toast("Beispieldepot geladen.");
  });
  $("#btnAddRow").addEventListener("click", () => {
    state.positions.push({ id: uid++, name: "", isin: "", value: 0, type: "", regionOverride: "", sectorOverride: "" });
    renderTable(); save();
    const inputs = $$("#posTable tbody tr:last-child input"); if (inputs[0]) inputs[0].focus();
  });
  $("#btnClear").addEventListener("click", () => {
    if (!state.positions.length) return;
    state.ocrTotal = 0;
    const backup = state.positions;
    state.positions = []; renderTable(); save();
    toast("Alle Positionen gelöscht.");
    clearTimeout(window._undo);
    const t = $("#toast");
    t.innerHTML = 'Alle Positionen gelöscht. <button class="link" id="undoClear">Rückgängig</button>';
    t.classList.add("show");
    $("#undoClear").onclick = () => { state.positions = backup; renderTable(); save(); t.classList.remove("show"); };
  });
  $("#btnExport").addEventListener("click", () => {
    const blob = new Blob([JSON.stringify({ exportiert: new Date().toISOString(), positionen: state.positions }, null, 2)], { type: "application/json" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob); a.download = "depot.json"; a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  });
  $("#importJson").addEventListener("change", async e => {
    const f = e.target.files[0]; if (!f) return;
    try {
      const d = JSON.parse(await f.text());
      const list = d.positionen || d.positions || d;
      state.positions = list.map(p => ({ ...p, id: uid++ }));
      renderTable(); save(); toast(`${list.length} Positionen importiert.`);
    } catch (err) { toast("Datei konnte nicht gelesen werden."); }
    e.target.value = "";
  });

  const opt = (list, sel, autoLabel) =>
    `<option value="">${autoLabel}</option>` + list.map(v => `<option${v === sel ? " selected" : ""}>${esc(v)}</option>`).join("");

  function describe(map) {
    const e = Object.entries(map).sort((a, b) => b[1] - a[1]);
    if (e.length === 1) return e[0][0];
    return e.slice(0, 2).map(([k, v]) => `${k} ${Math.round(v * 100)}%`).join(", ") + (e.length > 2 ? " …" : "");
  }

  function renderTable() {
    const tb = $("#posTable tbody");
    const total = state.positions.reduce((a, p) => a + (+p.value || 0), 0);
    tb.innerHTML = state.positions.map(p => {
      const c = P.classify(p);
      const autoRegion = "Auto: " + describe(P.classify({ ...p, regionOverride: "" }).regions);
      const autoSector = "Auto: " + describe(P.classify({ ...p, sectorOverride: "" }).sectors);
      const badge = c.profileLabel ? `<span class="badge" title="Aufteilung nach Index">${esc(c.profileLabel)}</span>` :
        (c.uncertain ? `<span class="badge warn">Region/Branche prüfen</span>` : "");
      const isinBad = p.isin && !P.isinValid(p.isin);
      return `<tr data-id="${p.id}">
        <td data-label="Name"><input class="in-name" value="${esc(p.name)}" placeholder="Bezeichnung">${badge}</td>
        <td data-label="ISIN"><input class="in-isin${isinBad ? " invalid" : ""}" value="${esc(p.isin)}" placeholder="optional" maxlength="12" title="${isinBad ? "Prüfziffer passt nicht" : ""}"></td>
        <td data-label="Art"><select class="in-type">${opt(D.TYPES, p.type, "Auto: " + c.type)}</select></td>
        <td data-label="Region"><select class="in-region">${opt(D.REGIONS, p.regionOverride, autoRegion)}</select></td>
        <td data-label="Branche"><select class="in-sector">${opt(D.SECTORS, p.sectorOverride, autoSector)}</select></td>
        <td data-label="Wert (€)" class="num"><input class="in-value num" inputmode="decimal" value="${p.value ? fmtEur2(p.value) : ""}" placeholder="0,00">${
          p.cands ? `<div class="cands" title="Andere Zahlen aus derselben Zeile. Antippen, um sie als Wert zu übernehmen.">${p.cands.map((v, i) => `<button class="cand${v === +p.value ? " on" : ""}" data-i="${i}">${fmtEur2(v)}</button>`).join("")}</div>` : ""}</td>
        <td data-label="Anteil" class="num share">${total ? fmtPct((+p.value || 0) / total) : "–"}</td>
        <td><button class="icon-btn del" title="Position löschen" aria-label="Position löschen">🗑</button></td>
      </tr>`;
    }).join("");
    $("#sumValue").textContent = fmtEur2(total) + " €";
    const tc = $("#totalCheck");
    if (state.ocrTotal > 0 && state.positions.length) {
      const diff = Math.abs(total - state.ocrTotal) / state.ocrTotal;
      tc.hidden = false;
      tc.className = "total-check " + (diff < 0.02 ? "ok" : "warn");
      tc.innerHTML = diff < 0.02
        ? `✓ Die Summe passt zum Depotwert im Screenshot (${fmtEur2(state.ocrTotal)} €).`
        : `Im Screenshot steht ein Depotwert von <strong>${fmtEur2(state.ocrTotal)} €</strong>, die Positionen ergeben ${fmtEur2(total)} €. Bitte die Werte prüfen. Unter jedem Wert stehen die anderen erkannten Zahlen der Zeile zum Antippen. <button class="link" id="dismissTotal">Ausblenden</button>`;
      const d = $("#dismissTotal"); if (d) d.onclick = () => { state.ocrTotal = 0; renderTable(); };
    } else tc.hidden = true;
    $("#emptyHint").hidden = state.positions.length > 0;
    $("#posTable").hidden = state.positions.length === 0;

    $$("tr", tb).forEach(tr => {
      const p = state.positions.find(x => x.id === +tr.dataset.id);
      $(".in-name", tr).addEventListener("change", e => { p.name = e.target.value; renderTable(); save(); });
      $(".in-isin", tr).addEventListener("change", e => { p.isin = e.target.value.toUpperCase().replace(/\s/g, ""); renderTable(); save(); });
      $(".in-type", tr).addEventListener("change", e => { p.type = e.target.value; renderTable(); save(); });
      $(".in-region", tr).addEventListener("change", e => { p.regionOverride = e.target.value; renderTable(); save(); });
      $(".in-sector", tr).addEventListener("change", e => { p.sectorOverride = e.target.value; renderTable(); save(); });
      $(".in-value", tr).addEventListener("change", e => { const v = P.parseAmount(e.target.value); p.value = isNaN(v) ? 0 : v; renderTable(); save(); });
      $$(".cand", tr).forEach(b => b.addEventListener("click", () => {
        const i = +b.dataset.i;
        p.value = p.cands[i]; renderTable(); save();
        const same = state.positions.filter(x => x !== p && x.cands && x.cands.length === p.cands.length);
        if (same.length) {
          const t = $("#toast");
          t.innerHTML = `Wert geändert. <button class="link" id="applyCol">Diese Spalte für alle ${same.length + 1} Zeilen übernehmen</button>`;
          t.classList.add("show"); clearTimeout(toast._t); toast._t = setTimeout(() => t.classList.remove("show"), 8000);
          $("#applyCol").onclick = () => { same.forEach(x => x.value = x.cands[i]); renderTable(); save(); t.classList.remove("show"); };
        }
      }));
      $(".del", tr).addEventListener("click", () => { state.positions = state.positions.filter(x => x !== p); renderTable(); save(); });
    });
  }

  // ---------- Analyse ----------
  function analyze() {
    const pos = state.positions.filter(p => +p.value > 0);
    const total = pos.reduce((a, p) => a + +p.value, 0);
    const regions = {}, sectors = {}, classes = {}, stockRegions = {};
    const items = pos.map(p => {
      const c = P.classify(p);
      const w = +p.value / (total || 1);
      for (const k in c.regions) regions[k] = (regions[k] || 0) + c.regions[k] * w;
      for (const k in c.sectors) sectors[k] = (sectors[k] || 0) + c.sectors[k] * w;
      classes[c.cls] = (classes[c.cls] || 0) + w;
      if (c.cls === "Aktien") for (const k in c.regions) stockRegions[k] = (stockRegions[k] || 0) + c.regions[k] * w;
      return { ...p, ...c, weight: w };
    }).sort((a, b) => b.weight - a.weight);
    return { total, items, regions, sectors, classes, stockRegions };
  }

  function sortedEntries(obj) {
    return Object.entries(obj).filter(([, v]) => v > 0.0005).sort((a, b) => {
      const last = ["Nicht zuordenbar", "Unbekannt"];
      if (last.includes(a[0]) !== last.includes(b[0])) return last.includes(a[0]) ? 1 : -1;
      return b[1] - a[1];
    });
  }

  function donut(id, entries, centerText) {
    if (state.charts[id]) state.charts[id].destroy();
    if (!window.Chart) return;
    const css = getComputedStyle(document.documentElement);
    state.charts[id] = new Chart($("#" + id), {
      type: "doughnut",
      data: {
        labels: entries.map(e => e[0]),
        datasets: [{ data: entries.map(e => +(e[1] * 100).toFixed(2)), backgroundColor: entries.map((e, i) => colorFor(e[0], i)), borderColor: css.getPropertyValue("--surface").trim() || "#fff", borderWidth: 2 }]
      },
      options: {
        cutout: "62%", maintainAspectRatio: false,
        plugins: {
          legend: { display: false },
          tooltip: { callbacks: { label: ctx => ` ${ctx.label}: ${ctx.raw.toLocaleString("de-DE")} %` } }
        }
      },
      plugins: centerText ? [{
        id: "center", afterDraw(chart) {
          const { ctx, chartArea: a } = chart;
          ctx.save(); ctx.textAlign = "center"; ctx.textBaseline = "middle";
          ctx.fillStyle = css.getPropertyValue("--text").trim();
          ctx.font = "600 15px system-ui, sans-serif";
          ctx.fillText(centerText, (a.left + a.right) / 2, (a.top + a.bottom) / 2);
          ctx.restore();
        }
      }] : []
    });
  }

  function breakdownTable(sel, entries, total) {
    $(sel).innerHTML = entries.map(([k, v], i) =>
      `<tr><td><span class="dot" style="background:${colorFor(k, i)}"></span>${esc(k)}</td><td class="num">${fmtPct(v)}</td><td class="num muted">${fmtEur(v * total)}</td></tr>`).join("");
  }

  function renderOverview() {
    const a = analyze();
    if (!a.items.length) {
      $("#kpis").innerHTML = `<div class="card empty-card">Noch keine Positionen mit Wert. <button class="btn small" data-goto2="import">Zum Import</button></div>`;
      $("[data-goto2]").addEventListener("click", () => showTab("import"));
      ["chartRegion", "chartSector", "chartClass"].forEach(id => state.charts[id] && state.charts[id].destroy());
      ["#tblRegion", "#tblSector", "#tblClass", "#barsPositions", "#insights"].forEach(s => $(s).innerHTML = "");
      return;
    }
    const top = a.items[0];
    const top10 = a.items.slice(0, 10).reduce((s, i) => s + i.weight, 0);
    $("#kpis").innerHTML = [
      ["Depotwert", fmtEur(a.total)],
      ["Positionen", a.items.length],
      ["Größte Position", fmtPct(top.weight), top.name],
      ["Aktienquote", fmtPct(a.classes["Aktien"] || 0)]
    ].map(([l, v, s]) => `<div class="kpi"><div class="kpi-label">${l}</div><div class="kpi-value">${esc(v)}</div>${s ? `<div class="kpi-sub" title="${esc(s)}">${esc(s)}</div>` : ""}</div>`).join("");

    const reg = sortedEntries(a.regions), sec = sortedEntries(a.sectors), cls = sortedEntries(a.classes);
    donut("chartRegion", reg, reg.length + " Regionen");
    donut("chartSector", sec, sec.length + " Branchen");
    donut("chartClass", cls, fmtEur(a.total));
    breakdownTable("#tblRegion", reg, a.total);
    breakdownTable("#tblSector", sec, a.total);
    breakdownTable("#tblClass", cls, a.total);

    renderPositionsView(a);

    renderInsights(a);
  }

  // ---------- Einzelpositionen: Depot oder durchgerechnet ----------
  let posView = "depot";
  $$(".seg-btn").forEach(btn => btn.addEventListener("click", () => {
    posView = btn.dataset.view;
    $$(".seg-btn").forEach(x => x.classList.toggle("active", x === btn));
    renderPositionsView(analyze());
  }));

  function lookThrough(a) {
    const HD = window.DEPOT_HOLDINGS;
    const byIsin = {};
    for (const k in HD.TITLES) if (HD.TITLES[k][1]) byIsin[HD.TITLES[k][1]] = k;
    const map = new Map();
    const add = (key, name, w, kind) => {
      if (!map.has(key)) map.set(key, { name, direct: 0, via: 0, funds: new Set() });
      const e = map.get(key); e[kind] += w.v; if (w.fund) e.funds.add(w.fund);
    };
    let restEq = 0, other = {};
    a.items.forEach(i => {
      if (i.cls === "Aktien" && i.type === "Aktie") {
        const k = byIsin[i.isin];
        add(k || i.isin || i.name.toLowerCase(), k ? HD.TITLES[k][0] : i.name, { v: i.weight }, "direct");
        return;
      }
      const h = HD.BY_PROFILE[i.profileKey];
      if (i.cls === "Aktien" && h) {
        let covered = 0;
        for (const k in h) { add(k, HD.TITLES[k][0], { v: i.weight * h[k] / 100, fund: i.name }, "via"); covered += h[k] / 100; }
        restEq += i.weight * Math.max(0, 1 - covered);
      } else if (i.cls === "Aktien") restEq += i.weight;
      else other[i.cls] = (other[i.cls] || 0) + i.weight;
    });
    const list = [...map.values()].map(e => ({ ...e, total: e.direct + e.via })).sort((x, y) => y.total - x.total);
    return { list, restEq, other };
  }

  function renderPositionsView(a) {
    const look = posView === "look";
    $("#lookNote").hidden = !look; $("#lookLegend").hidden = !look; $("#lookRest").hidden = !look;
    if (!look) {
      const max = a.items[0].weight;
      $("#barsPositions").innerHTML = a.items.map(i => `
        <div class="bar-row" title="${esc(i.name)}">
          <div class="bar-label"><span class="bar-name">${esc(i.name)}</span><span class="bar-meta">${esc(i.profileLabel || i.type)}</span></div>
          <div class="bar-track"><div class="bar-fill" style="width:${(i.weight / max) * 100}%"></div></div>
          <div class="bar-val">${fmtPct(i.weight)}<span class="muted"> · ${fmtEur(+i.value)}</span></div>
        </div>`).join("");
      return;
    }
    const lt = lookThrough(a);
    const top = lt.list.slice(0, 30);
    const max = top.length ? top[0].total : 1;
    $("#barsPositions").innerHTML = top.map(e => {
      const src = [e.direct > 0 ? "direkt " + fmtPct(e.direct, 2) : "", e.via > 0 ? `über ${e.funds.size} Fonds ${fmtPct(e.via, 2)}` : ""].filter(Boolean).join(" + ");
      return `<div class="bar-row" title="${esc(e.name)}${e.funds.size ? " – enthalten in: " + esc([...e.funds].join(", ")) : ""}">
        <div class="bar-label"><span class="bar-name">${esc(e.name)}</span><span class="bar-meta">${esc(src)}</span></div>
        <div class="bar-track"><div class="bar-fill direct" style="width:${(e.direct / max) * 100}%"></div><div class="bar-fill via" style="width:${(e.via / max) * 100}%"></div></div>
        <div class="bar-val">${fmtPct(e.total, 2)}<span class="muted"> · ${fmtEur(e.total * a.total)}</span></div>
      </div>`;
    }).join("") || `<p class="muted">Keine Aktien oder Aktienfonds im Depot.</p>`;
    const shown = top.reduce((x, e) => x + e.total, 0);
    const parts = [`Die ${top.length} größten Titel machen zusammen ${fmtPct(shown)} des Depots aus.`];
    if (lt.restEq > 0.001) parts.push(`${fmtPct(lt.restEq)} verteilen sich auf viele kleinere Aktien in den Fonds.`);
    const o = Object.entries(lt.other).filter(([, v]) => v > 0.001).map(([k, v]) => `${k} ${fmtPct(v)}`);
    if (o.length) parts.push(`Nicht in Einzeltitel aufgeteilt: ${o.join(", ")}.`);
    $("#lookRest").textContent = parts.join(" ");
  }

  // ---------- Hinweise (regelbasiert) ----------
  function renderInsights(a) {
    const out = [];
    const add = (level, title, text) => out.push({ level, title, text });
    const broad = new Set(["world", "allworld", "sp500", "usa", "europe", "em", "dividend", "bondEur", "bondGlobal", "bondUs", "moneymarket"]);
    const stocks = a.items.filter(i => i.cls === "Aktien" && i.type === "Aktie");
    const eq = a.classes["Aktien"] || 0;

    const bigStock = stocks.filter(i => i.weight > 0.10);
    if (bigStock.length) add("warn", "Klumpenrisiko bei Einzelaktien", `${bigStock.map(i => i.name).join(", ")} ${bigStock.length > 1 ? "machen jeweils" : "macht"} mehr als 10 % des Depots aus. Fällt ein einzelnes Unternehmen stark, wirkt sich das spürbar auf das ganze Depot aus.`);
    const bigNonBroad = a.items.filter(i => i.weight > 0.25 && !broad.has(i.profileKey) && i.type !== "Aktie");
    if (bigNonBroad.length) add("warn", "Große Position in einem Spezialthema", `${bigNonBroad.map(i => i.name).join(", ")} hat mehr als 25 % Anteil, ist aber kein breit gestreuter Markt-ETF.`);
    const stockShare = stocks.reduce((s, i) => s + i.weight, 0);
    if (stockShare > 0.4) add("info", "Hoher Anteil an Einzelaktien", `Einzelaktien machen ${fmtPct(stockShare)} aus. Das erfordert mehr Beobachtung und bringt mehr Einzelrisiko als breite ETFs.`);

    const eqTotal = Object.values(a.stockRegions).reduce((s, v) => s + v, 0) || 1;
    const na = (a.stockRegions["Nordamerika"] || 0) / eqTotal;
    if (eq > 0.2 && na > 0.75) add("info", "Starker Fokus auf Nordamerika", `Rund ${fmtPct(na, 0)} des Aktienteils entfallen auf Nordamerika (der Weltmarkt liegt bei etwa 63 bis 74 %). Prüfe, ob diese Gewichtung bewusst gewählt ist.`);
    const em = (a.stockRegions["Schwellenländer"] || 0) / eqTotal;
    if (eq > 0.3 && em < 0.03) add("info", "Kaum Schwellenländer", "Der Aktienteil enthält fast keine Schwellenländer. Sie machen am Weltmarkt etwa 10 bis 12 % aus.");
    const eu = (a.stockRegions["Europa"] || 0) / eqTotal;
    if (eq > 0.3 && eu > 0.45) add("info", "Heimatmarkt-Neigung", `Europa macht ${fmtPct(eu, 0)} des Aktienteils aus, deutlich mehr als sein Gewicht am Weltmarkt (rund 15 %).`);

    const it = a.sectors["Informationstechnologie"] || 0;
    if (it > 0.33) add("warn", "Hoher Technologie-Anteil", `Informationstechnologie macht ${fmtPct(it)} des Depots aus. Technologiewerte schwanken oft stärker und bewegen sich häufig gemeinsam.`);
    const maxSector = sortedEntries(a.sectors).find(([k]) => !["Anleihen", "Liquidität", "Unbekannt", "Informationstechnologie"].includes(k));
    if (maxSector && maxSector[1] > 0.3) add("info", `Schwerpunkt ${maxSector[0]}`, `Die Branche ${maxSector[0]} hat ${fmtPct(maxSector[1])} Anteil.`);

    const overlapKeys = a.items.filter(i => ["world", "allworld", "sp500", "usa", "nasdaq"].includes(i.profileKey));
    if (overlapKeys.length >= 2) add("info", "Überschneidungen zwischen ETFs", `${overlapKeys.map(i => i.profileLabel).join(", ")} enthalten zu großen Teilen dieselben Unternehmen (z. B. Apple, Microsoft, NVIDIA). Mehr ETFs bedeuten hier nicht automatisch mehr Streuung.`);
    if (a.items.length > 25) add("info", "Viele Positionen", `Mit ${a.items.length} Positionen wird das Depot unübersichtlich. Oft lässt sich die gleiche Streuung mit wenigen breiten ETFs erreichen.`);

    const lt = lookThrough(a);
    const bigLook = lt.list.filter(e => e.total > 0.05 && e.via > 0);
    if (bigLook.length) add("info", "Versteckte Schwerpunkte in Fonds", `Über alle Fonds und direkten Aktien zusammen ${bigLook.length > 1 ? "machen" : "macht"} ${bigLook.map(e => `${e.name} ${fmtPct(e.total)}`).join(", ")} des Depots aus (Näherung). Siehe Einzelpositionen, Ansicht „In Fonds enthalten“.`);

    const unk = a.sectors["Unbekannt"] || 0;
    if (unk > 0.03) add("todo", "Branche nicht zugeordnet", `${fmtPct(unk)} des Depots konnten keiner Branche zugeordnet werden. Lege die Branche im Import-Schritt fest, damit die Auswertung stimmt.`);

    const cash = a.classes["Liquidität"] || 0, crypto = a.classes["Krypto"] || 0, bonds = a.classes["Anleihen"] || 0;
    if (cash > 0.25) add("info", "Hoher Liquiditätsanteil", `${fmtPct(cash)} liegen in Liquidität oder Geldmarkt. Das ist stabil, wächst langfristig aber meist langsamer als die Inflation plus Aktienrendite.`);
    if (crypto > 0.1) add("warn", "Hoher Krypto-Anteil", `Krypto macht ${fmtPct(crypto)} aus. Kryptowerte können innerhalb kurzer Zeit sehr stark schwanken.`);
    if (eq > 0.9 && bonds + cash < 0.05) add("info", "Fast reines Aktiendepot", "Ohne Anleihen oder Liquidität im Depot hängt die Entwicklung fast vollständig am Aktienmarkt. Rückgänge von 30 bis 50 % sind historisch vorgekommen.");

    const broadShare = a.items.filter(i => ["world", "allworld"].includes(i.profileKey)).reduce((s, i) => s + i.weight, 0);
    if (broadShare >= 0.5) add("good", "Breite Basis", `${fmtPct(broadShare, 0)} liegen in weltweit gestreuten ETFs. Das ist eine solide, breit gestreute Grundlage.`);
    if (!out.some(o => o.level === "warn")) add("good", "Keine auffälligen Klumpenrisiken", "Es gibt keine Einzelposition, die das Depot dominiert.");

    $("#insights").innerHTML = out.map(o => `<li class="ins ${o.level}"><strong>${esc(o.title)}</strong><span>${esc(o.text)}</span></li>`).join("");
  }

  // ---------- Veranlagungsvorschlag ----------
  const BASE = {
    konservativ: { dev: 25, em: 5, bonds: 55, gold: 0, cash: 15 },
    ausgewogen: { dev: 50, em: 10, bonds: 32, gold: 0, cash: 8 },
    wachstum: { dev: 68, em: 12, bonds: 15, gold: 0, cash: 5 },
    offensiv: { dev: 83, em: 14, bonds: 0, gold: 0, cash: 3 }
  };
  const BUCKETS = {
    dev: { label: "Aktien Industrieländer", idx: "MSCI World / FTSE Developed World", ret: 0.06 },
    em: { label: "Aktien Schwellenländer", idx: "MSCI Emerging Markets (IMI)", ret: 0.06 },
    world: { label: "Aktien weltweit", idx: "FTSE All-World / MSCI ACWI (IMI)", ret: 0.06 },
    bonds: { label: "Anleihen", idx: "Euro-Staatsanleihen oder globale Anleihen (EUR-abgesichert)", ret: 0.025 },
    gold: { label: "Gold", idx: "Physisch hinterlegtes Gold-ETC", ret: 0.03 },
    cash: { label: "Liquidität", idx: "Tagesgeld oder Geldmarkt-ETF", ret: 0.015 },
    other: { label: "Sonstiges (z. B. Krypto)", idx: "", ret: 0.03 }
  };

  function readForm() {
    return {
      risk: $("#pRisk").value, horizon: +$("#pHorizon").value,
      lump: Math.max(0, +$("#pLump").value || 0), monthly: Math.max(0, +$("#pMonthly").value || 0),
      emergency: $("#pEmergency").value === "ja", esg: $("#pEsg").checked,
      simple: $("#pSimple").checked, gold: $("#pGold").checked
    };
  }

  function targetAllocation(f) {
    const t = { ...BASE[f.risk] };
    const notes = [];
    const eqCap = f.horizon <= 3 ? 30 : f.horizon <= 7 ? 65 : 100;
    let eq = t.dev + t.em;
    if (eq > eqCap) {
      const factor = eqCap / eq; const freed = eq - eqCap;
      t.dev = Math.round(t.dev * factor); t.em = eqCap - t.dev;
      t.bonds += Math.round(freed * 0.6); t.cash += freed - Math.round(freed * 0.6);
      notes.push(`Wegen des kurzen Anlagehorizonts ist die Aktienquote auf ${eqCap} % begrenzt. Bei kurzen Zeiträumen bleibt wenig Zeit, Kursrückgänge aufzuholen.`);
    }
    if (f.gold) {
      const g = f.risk === "konservativ" ? 5 : 7;
      if (t.bonds >= g) t.bonds -= g; else { t.dev -= g - t.bonds; t.bonds = 0; }
      t.gold = g;
    }
    if (!f.emergency) {
      notes.push("Ohne Notgroschen empfiehlt es sich allgemein, zuerst etwa drei bis sechs Monatsausgaben als Reserve auf einem Tagesgeldkonto aufzubauen, bevor Geld in schwankende Anlagen fließt.");
    }
    if (f.simple) { t.world = t.dev + t.em; delete t.dev; delete t.em; }
    const sum = Object.values(t).reduce((a, b) => a + b, 0);
    for (const k in t) t[k] = t[k] / sum;
    return { t, notes };
  }

  function currentBuckets(a, simple) {
    const b = {};
    const add = (k, v) => { b[k] = (b[k] || 0) + v; };
    a.items.forEach(i => {
      const v = +i.value;
      if (i.cls === "Aktien") {
        const emShare = i.regions["Schwellenländer"] || 0;
        if (simple) add("world", v); else { add("em", v * emShare); add("dev", v * (1 - emShare)); }
      } else if (i.cls === "Anleihen") add("bonds", v);
      else if (i.cls === "Rohstoffe") add("gold", v);
      else if (i.cls === "Liquidität") add("cash", v);
      else add("other", v);
    });
    return b;
  }

  function renderTarget() {
    const f = readForm();
    const { t } = targetAllocation(f);
    const entries = Object.entries(t).filter(([, v]) => v > 0).map(([k, v]) => [BUCKETS[k].label, v]);
    donut("chartTarget", entries, f.risk[0].toUpperCase() + f.risk.slice(1));
    $("#targetTable").innerHTML = `<table class="breakdown">${entries.map(([k, v], i) => `<tr><td><span class="dot" style="background:${colorFor(k, i)}"></span>${esc(k)}</td><td class="num">${fmtPct(v, 0)}</td></tr>`).join("")}</table>`;
    return t;
  }
  ["#pRisk", "#pHorizon", "#pGold", "#pSimple", "#pEmergency"].forEach(s => $(s).addEventListener("change", renderTarget));

  $("#proposalForm").addEventListener("submit", e => {
    e.preventDefault();
    const f = readForm();
    const a = analyze();
    const { t, notes } = targetAllocation(f);
    const cur = currentBuckets(a, f.simple);
    const newTotal = a.total + f.lump;
    const keys = [...new Set([...Object.keys(t), ...Object.keys(cur)])].filter(k => (t[k] || 0) > 0 || (cur[k] || 0) > 0)
      .sort((x, y) => Object.keys(BUCKETS).indexOf(x) - Object.keys(BUCKETS).indexOf(y));

    // Einmalbetrag: zuerst Untergewichte auffüllen
    const deficits = {}; let defSum = 0;
    keys.forEach(k => { const d = Math.max(0, (t[k] || 0) * newTotal - (cur[k] || 0)); deficits[k] = d; defSum += d; });
    const lumpAlloc = {};
    keys.forEach(k => {
      if (!f.lump) { lumpAlloc[k] = 0; return; }
      lumpAlloc[k] = defSum > 0 ? f.lump * Math.min(1, defSum / f.lump) * (deficits[k] / defSum) : 0;
    });
    const used = Object.values(lumpAlloc).reduce((x, y) => x + y, 0);
    if (f.lump - used > 1) keys.forEach(k => lumpAlloc[k] += (f.lump - used) * (t[k] || 0));

    // Sparrate: nach Zielgewicht, leicht zugunsten der Untergewichte verschoben
    const after = {}; keys.forEach(k => after[k] = (cur[k] || 0) + lumpAlloc[k]);
    const afterTotal = newTotal || 1;
    const monthlyW = {}; let mwSum = 0;
    keys.forEach(k => {
      const gap = (t[k] || 0) - after[k] / afterTotal;
      monthlyW[k] = Math.max(0, (t[k] || 0) + (a.total ? gap * 0.5 : 0));
      mwSum += monthlyW[k];
    });
    keys.forEach(k => monthlyW[k] = mwSum ? monthlyW[k] / mwSum : 0);

    const rows = keys.map(k => {
      const curW = a.total ? (cur[k] || 0) / a.total : 0;
      const diff = (t[k] || 0) - curW;
      const b = BUCKETS[k];
      return `<tr>
        <td><strong>${b.label}</strong>${b.idx ? `<div class="muted small">${esc(b.idx)}${f.esg && ["dev", "em", "world", "bonds"].includes(k) ? " (ESG/SRI-Variante)" : ""}</div>` : ""}</td>
        <td class="num">${a.total ? fmtPct(curW, 0) : "–"}</td>
        <td class="num">${fmtPct(t[k] || 0, 0)}</td>
        <td class="num ${Math.abs(diff) < 0.03 ? "" : diff > 0 ? "pos" : "neg"}">${a.total ? (diff > 0 ? "+" : "") + (diff * 100).toFixed(0) + " %-P." : "–"}</td>
        <td class="num">${f.lump ? fmtEur(lumpAlloc[k]) : "–"}</td>
        <td class="num">${f.monthly ? fmtEur(Math.round(f.monthly * monthlyW[k])) : "–"}</td>
      </tr>`;
    }).join("");

    const over = keys.filter(k => a.total && (cur[k] || 0) / a.total - (t[k] || 0) > 0.07);
    const steps = [];
    if (!f.emergency) steps.push("Zuerst eine Reserve von drei bis sechs Monatsausgaben auf einem Tagesgeldkonto aufbauen.");
    if (f.lump) steps.push(`Den Einmalbetrag von ${fmtEur(f.lump)} wie in der Tabelle aufteilen. Untergewichtete Bausteine werden zuerst aufgefüllt.`);
    if (f.monthly) steps.push(`Die Sparrate von ${fmtEur(f.monthly)} pro Monat wie angegeben aufteilen. Ein Sparplan je Baustein reicht.`);
    if (over.length) steps.push(`${over.map(k => BUCKETS[k].label).join(", ")} ${over.length > 1 ? "sind" : "ist"} deutlich übergewichtet. Statt zu verkaufen, kann man neues Geld vorerst in die anderen Bausteine lenken. Ein Verkauf kann Steuern auslösen (in Österreich 27,5 % KESt auf Kursgewinne).`);
    steps.push("Etwa einmal pro Jahr prüfen, ob die Aufteilung noch zum Ziel passt, und bei Abweichungen über rund 5 Prozentpunkte nachjustieren.");

    $("#proposalBody").innerHTML = `
      ${notes.map(n => `<p class="note">${esc(n)}</p>`).join("")}
      <div class="table-scroll"><table class="proposal">
        <thead><tr><th>Baustein</th><th class="num">Aktuell</th><th class="num">Ziel</th><th class="num">Abweichung</th><th class="num">Einmalbetrag</th><th class="num">Sparrate / Monat</th></tr></thead>
        <tbody>${rows}</tbody>
      </table></div>
      <h3>Mögliche nächste Schritte</h3>
      <ol class="steps">${steps.map(s => `<li>${esc(s)}</li>`).join("")}</ol>
      <h3>Worauf man bei der Produktauswahl allgemein achtet</h3>
      <ul class="checklist">
        <li>Laufende Kosten (TER), Fondsgröße und Handelbarkeit vergleichen.</li>
        <li>In Österreich: Ist der ETF ein steuerlicher <strong>Meldefonds</strong>? Sonst droht eine pauschale Besteuerung.</li>
        <li>Thesaurierend oder ausschüttend, je nachdem ob Erträge laufend gebraucht werden.</li>
        <li>Bei Anleihen-ETFs auf Währungsabsicherung in Euro achten.</li>
        <li>Basisinformationsblatt (KID) lesen, bevor man investiert.</li>
      </ul>
      <p class="disclaimer inline"><strong>Keine Anlageberatung.</strong> Dieser Vorschlag ist ein schematisches Rechenbeispiel auf Basis weniger Angaben und berücksichtigt weder deine gesamte finanzielle Situation noch Steuern oder Kosten. Für eine individuelle Empfehlung wende dich an eine zugelassene Beratung.</p>`;
    $("#proposalResult").hidden = false;

    renderProjection(f, t, newTotal);
    $("#aiCard").hidden = false;
    $("#proposalResult").scrollIntoView({ behavior: "smooth", block: "start" });
    state.lastProposal = { f, t, cur, total: a.total };
  });

  function renderProjection(f, t, start) {
    const r = Object.entries(t).reduce((s, [k, w]) => s + w * BUCKETS[k].ret, 0);
    const years = f.horizon;
    const scen = [["Vorsichtig", r - 0.02], ["Mittel", r], ["Günstig", r + 0.02]];
    const labels = Array.from({ length: years + 1 }, (_, i) => i === 0 ? "Heute" : "Jahr " + i);
    const series = scen.map(([name, rate]) => {
      const m = Math.pow(1 + rate, 1 / 12) - 1; let v = start; const arr = [v];
      for (let y = 1; y <= years; y++) { for (let i = 0; i < 12; i++) v = v * (1 + m) + f.monthly; arr.push(Math.round(v)); }
      return { name, rate, arr };
    });
    const paid = Array.from({ length: years + 1 }, (_, y) => Math.round(start + f.monthly * 12 * y));
    if (state.charts.chartProjection) state.charts.chartProjection.destroy();
    const css = getComputedStyle(document.documentElement);
    const grid = css.getPropertyValue("--border").trim(), txt = css.getPropertyValue("--muted").trim();
    const colors = ["#e5683f", "#2f6fdb", "#2bb39a"];
    state.charts.chartProjection = new Chart($("#chartProjection"), {
      type: "line",
      data: {
        labels,
        datasets: [
          ...series.map((s, i) => ({ label: `${s.name} (${(s.rate * 100).toFixed(1).replace(".", ",")} % p.a.)`, data: s.arr, borderColor: colors[i], backgroundColor: colors[i], tension: 0.25, pointRadius: 0, borderWidth: i === 1 ? 3 : 2 })),
          { label: "Eingezahlt", data: paid, borderColor: txt, borderDash: [5, 5], pointRadius: 0, borderWidth: 1.5 }
        ]
      },
      options: {
        maintainAspectRatio: false, interaction: { mode: "index", intersect: false },
        scales: {
          y: { ticks: { color: txt, callback: v => fmtEur(v) }, grid: { color: grid } },
          x: { ticks: { color: txt, maxTicksLimit: 8 }, grid: { display: false } }
        },
        plugins: {
          legend: { labels: { color: txt, boxWidth: 12 } },
          tooltip: { callbacks: { label: c => ` ${c.dataset.label}: ${fmtEur(c.raw)}` } }
        }
      }
    });
    $("#projectionCard").hidden = false;
  }

  $("#btnAiOpinion").addEventListener("click", async () => {
    const key = $("#apiKey").value.trim();
    const box = $("#aiOpinion");
    if (!key) { box.innerHTML = `<p class="note">Bitte im Import-Schritt unter „KI“ einen API-Key eintragen.</p>`; return; }
    const a = analyze();
    const lp = state.lastProposal || {};
    const r2 = o => Object.fromEntries(sortedEntries(o).map(([k, v]) => [k, Math.round(v * 1000) / 10 + " %"]));
    const summary = {
      depotwert_eur: Math.round(a.total),
      anlageklassen: r2(a.classes), regionen: r2(a.regions), branchen: r2(a.sectors),
      positionen: a.items.slice(0, 30).map(i => ({ name: i.name, art: i.type, index: i.profileLabel || undefined, anteil: Math.round(i.weight * 1000) / 10 + " %" })),
      angaben: lp.f ? { risiko: lp.f.risk, horizont_jahre: lp.f.horizon, sparrate_monat: lp.f.monthly, einmalbetrag: lp.f.lump, notgroschen: lp.f.emergency } : undefined,
      zielaufteilung: lp.t ? Object.fromEntries(Object.entries(lp.t).map(([k, v]) => [BUCKETS[k].label, Math.round(v * 100) + " %"])) : undefined
    };
    const btn = $("#btnAiOpinion"); btn.disabled = true; box.innerHTML = `<p class="muted">Einschätzung wird erstellt …</p>`;
    try {
      const text = await window.DepotAI.opinion(key, summary);
      box.innerHTML = mdLite(text);
    } catch (e) { box.innerHTML = `<p class="note">Fehler: ${esc(e.message)}</p>`; }
    btn.disabled = false;
  });

  // sehr einfache Markdown-Darstellung
  function mdLite(t) {
    const lines = esc(t).split("\n");
    let html = "", inList = false;
    lines.forEach(l => {
      const li = l.match(/^\s*[-*•]\s+(.*)/) || l.match(/^\s*\d+\.\s+(.*)/);
      if (li) { if (!inList) { html += "<ul>"; inList = true; } html += `<li>${li[1]}</li>`; return; }
      if (inList) { html += "</ul>"; inList = false; }
      if (/^#{1,4}\s/.test(l)) html += `<h4>${l.replace(/^#+\s/, "")}</h4>`;
      else if (l.trim()) html += `<p>${l}</p>`;
    });
    if (inList) html += "</ul>";
    return html.replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>");
  }

  // ---------- Start ----------
  load();
  renderTable();
  renderThumbs();
  window.matchMedia("(prefers-color-scheme: dark)").addEventListener("change", () => {
    if ($("#tab-overview").classList.contains("active")) renderOverview();
  });
})();
