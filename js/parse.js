/* Zahlen lesen, Text in Positionen zerlegen, Positionen klassifizieren */
(function () {
  const D = window.DEPOT_DATA;
  const ISIN_RE = /\b([A-Z]{2}[A-Z0-9]{9}[0-9])\b/;

  // Zahl im deutschen oder englischen Format lesen: "1.234,56", "1 234,56", "1,234.56", "1234"
  function parseAmount(str) {
    if (str == null) return NaN;
    let s = String(str).replace(/[€$£\s ']/g, "").replace(/EUR|USD|CHF/gi, "");
    s = s.replace(/[Oo](?=[\d.,])|(?<=[\d.,])[Oo]/g, "0"); // OCR: O statt 0
    if (!s) return NaN;
    const lastComma = s.lastIndexOf(","), lastDot = s.lastIndexOf(".");
    if (lastComma > -1 && lastDot > -1) {
      if (lastComma > lastDot) s = s.replace(/\./g, "").replace(",", ".");
      else s = s.replace(/,/g, "");
    } else if (lastComma > -1) {
      s = s.split(",").length > 2 ? s.replace(/,/g, "") : s.replace(",", ".");
    } else if (lastDot > -1) {
      const parts = s.split(".");
      if (parts.length > 2 || (parts[1] && parts[1].length === 3)) s = s.replace(/\./g, "");
    }
    const n = parseFloat(s);
    return isFinite(n) ? n : NaN;
  }

  // ISIN-Prüfziffer (Luhn) – hilft, OCR-Fehler zu erkennen
  function isinValid(isin) {
    if (!/^[A-Z]{2}[A-Z0-9]{9}\d$/.test(isin)) return false;
    const digits = isin.split("").map(c => /[A-Z]/.test(c) ? (c.charCodeAt(0) - 55).toString() : c).join("");
    let sum = 0, dbl = false;
    for (let i = digits.length - 1; i >= 0; i--) {
      let d = +digits[i];
      if (dbl) { d *= 2; if (d > 9) d -= 9; }
      sum += d; dbl = !dbl;
    }
    return sum % 10 === 0;
  }

  // Typische OCR-Verwechslungen in ISINs reparieren.
  // Akzeptiert wird: gültige Prüfziffer, bevorzugt eine ISIN aus der eigenen Datenbank.
  const CONF = { O: ["0", "Q"], Q: ["0", "O"], D: ["0"], "0": ["O", "Q", "D"], S: ["5"], "5": ["S"], E: ["8"], B: ["8"], "8": ["B"], I: ["1"], L: ["1"], "1": ["I", "L"], Z: ["2"], "2": ["Z"], G: ["6"], "6": ["G"], T: ["7"] };
  function fixIsin(raw) {
    const s = String(raw).toUpperCase().replace(/[^A-Z0-9]/g, "");
    const known = x => D.FUNDS[x] || D.STOCKS[x];
    const r = fixIsinOne(s);
    if (r && known(r)) return r;
    // Länderkürzel-Verwechslungen (J/I, 0/O am Anfang)
    for (const alt of [s.replace(/^J/, "I"), s.replace(/^I/, "J"), s.replace(/^1/, "I"), s.replace(/^L/, "I")]) {
      if (alt === s) continue;
      const r2 = fixIsinOne(alt);
      if (r2 && known(r2)) return r2;
    }
    return r;
  }
  function fixIsinOne(s) {
    if (s.length !== 12) return null;
    const known = x => D.FUNDS[x] || D.STOCKS[x];
    if (isinValid(s) && known(s)) return s;
    // Länderkennung: nur Buchstaben; Prüfziffer: nur Ziffer
    const toL = { "0": "O", "1": "I", "5": "S", "8": "B", "2": "Z", "6": "G" };
    const toD = { O: "0", Q: "0", D: "0", I: "1", L: "1", S: "5", B: "8", E: "8", Z: "2", G: "6", T: "7" };
    const cc = s.slice(0, 2).split("").map(c => toL[c] || c).join("");
    const chk = toD[s[11]] || s[11];
    // häufigster Fall: O/Q/D statt 0 im Mittelteil
    const zeros = cc + s.slice(2, 11).replace(/[OQD]/g, "0") + chk;
    if (isinValid(zeros) && (known(zeros) || !isinValid(s))) return zeros;
    const body = s.slice(2, 11).split("");
    const opts = body.map(c => CONF[c] ? [c, ...CONF[c]] : [c]);
    let n = opts.reduce((a, o) => a * o.length, 1);
    let firstValid = null;
    if (n <= 60000) {
      for (let k = 0; k < n; k++) {
        let x = k, cand = cc;
        for (const o of opts) { cand += o[x % o.length]; x = Math.floor(x / o.length); }
        cand += chk;
        if (isinValid(cand)) {
          if (known(cand)) return cand;
          if (!firstValid) firstValid = cand;
        }
      }
    }
    if (isinValid(s) && /^[A-Z]{2}/.test(s)) return s;
    // Ohne Datenbanktreffer: nur übernehmen, wenn die Variante mit möglichst wenig Änderungen gültig ist
    const simple = cc + s.slice(2, 11) + chk;
    if (isinValid(simple)) return simple;
    return /^[A-Z]{2}\d/.test(simple) || /^[A-Z]{2}[A-Z0-9]{9}\d$/.test(simple) ? simple : (firstValid || null);
  }

  // ISINs aus Text sammeln, jeweils mit der davorstehenden Namenszeile
  function harvestIsins(text) {
    const lines = text.split(/\r?\n/).map(l => l.trim()).filter(Boolean);
    const res = [];
    lines.forEach((l, i) => {
      const toks = l.toUpperCase().match(/\b[A-Z0-9]{12}\b/g) || [];
      toks.forEach(t => {
        if (!/^[A-Z0-9]{2}/.test(t) || !/\d/.test(t.slice(2))) return;
        const isin = fixIsin(t);
        if (!isin) return;
        let name = cleanName(l.replace(t, " "));
        for (let j = i - 1; j >= 0 && name.replace(/[^A-Za-zÄÖÜäöü]/g, "").length < 3; j--) name = cleanName(lines[j]);
        res.push({ isin, name });
      });
    });
    return res;
  }

  function nameSim(a, b) {
    const tok = s => new Set(String(s).toLowerCase().replace(/[^a-z0-9äöü]+/g, " ").split(" ").filter(w => w.length > 1));
    const A = tok(a), B = tok(b);
    if (!A.size || !B.size) return 0;
    let inter = 0; A.forEach(w => { if (B.has(w)) inter++; });
    return inter / Math.min(A.size, B.size);
  }

  // Positionen ohne ISIN mit gesammelten ISINs ergänzen
  function attachIsins(positions, pairs) {
    const used = new Set(positions.map(p => p.isin).filter(Boolean));
    positions.forEach(p => {
      if (p.isin) return;
      let best = null, bestScore = 0.5;
      pairs.forEach(q => {
        if (used.has(q.isin)) return;
        const sc = nameSim(p.name, q.name);
        if (sc > bestScore) { best = q; bestScore = sc; }
      });
      if (best) { p.isin = best.isin; used.add(best.isin); }
    });
    return positions;
  }

  const AMOUNT_RE = /[-+]?\d{1,3}(?:[.\s'’]\d{3})+(?:[.,]\d{1,4})?|[-+]?\d+[.,]\d{1,4}|[-+]?\d{4,}/g;
  const SKIP_LINE = /^(depot|gesamt|summe|total|depotwert|depot\s*wert|portfolio|kontostand|verfügbar|stand|datum|uhrzeit|wertpapier\b|bezeichnung|name\s|stück|anzahl|kurs|einstand|g\/v|gewinn|verlust|performance|heute|seit|übersicht|meine|positionen|sortieren|filter)/i;
  const HEADER_WORDS = /\b(stück|stk|anzahl|kurs|wert|einstand|kaufkurs|marktwert|gewinn|verlust|g\/v|entwicklung|whg|währung|isin|wkn|bezeichnung)\b/gi;

  function amountsIn(line) {
    const res = [];
    let m;
    AMOUNT_RE.lastIndex = 0;
    while ((m = AMOUNT_RE.exec(line))) {
      const after = line.slice(m.index + m[0].length, m.index + m[0].length + 4);
      const before = line.slice(Math.max(0, m.index - 4), m.index);
      const isPct = /^\s?%/.test(after);
      const isCur = /^\s?(€|eur)/i.test(after) || /(€|eur)\s?$/i.test(before);
      const isQty = /^\s?(stk|stück|sik|5tk|st\.|x\b|anteile)/i.test(after);
      const v = parseAmount(m[0]);
      if (!isNaN(v)) res.push({ v, isPct, isCur, isQty, signed: /^[-+]/.test(m[0]), raw: m[0], idx: m.index });
    }
    return res;
  }

  function cleanName(s) {
    return s.replace(ISIN_RE, " ").replace(/[+-]?\d[\d.,]*\s?%/g, " ").replace(/\b\d+([.,]\d+)?\s*(stk|stück|sik|5tk|x|anteile)\b\.?/gi, " ").replace(AMOUNT_RE, " ").replace(/\s[+-]?\d{1,3}(?=\s|$)/g, " ").replace(HEADER_WORDS, " ")
      .replace(/[€%|]|EUR\b|USD\b/g, " ").replace(/\b(WKN|ISIN)[:\s]*\S*/gi, " ")
      .replace(/\s{2,}/g, " ").replace(/^[\s\-–•·:;,.]+|[\s\-–•·:;,]+$/g, "").trim();
  }

  // OCR-Text -> Positionen { name, isin, value }
  function parseText(text) {
    const lines = text.split(/\r?\n/).map(l => l.replace(/\s+/g, " ").trim()).filter(Boolean);

    // Variante 1: strukturierter Text "Name; ISIN; Wert" oder Tab-getrennt
    const structured = lines.filter(l => /[;\t]/.test(l));
    if (structured.length && structured.length >= lines.length * 0.6) {
      return structured.map(l => {
        const cols = l.split(/[;\t]/).map(c => c.trim());
        let isin = "", value = NaN, name = "";
        cols.forEach(c => {
          const u = c.toUpperCase().replace(/\s/g, "");
          if (!isin && /^[A-Z]{2}[A-Z0-9]{9}\d$/.test(u)) isin = u;
          else if (/^[-+]?[\d.,\s'€]+(EUR)?$/i.test(c) && /\d/.test(c)) { const v = parseAmount(c); if (!isNaN(v)) value = v; }
          else if (!name && /[a-zA-ZäöüÄÖÜ]{2,}/.test(c)) name = c;
        });
        return { name: name || isin, isin, value: isNaN(value) ? 0 : value };
      }).filter(p => p.name && !/^(name|bezeichnung)$/i.test(p.name));
    }

    // Variante 2: freier OCR-Text
    const out = [];
    let cur = null;
    const push = () => {
      if (cur && cur.value > 0 && (cur.name || cur.isin)) out.push({ ...cur, cands: [...new Set(cur.cands)] });
      cur = null;
    };
    for (const line of lines) {
      if (SKIP_LINE.test(line) && !ISIN_RE.test(line)) continue;
      const isinM = line.toUpperCase().match(/\b[A-Z0-9]{2}[A-Z0-9]{9}[0-9OISLB]\b/g) || [];
      const isin = isinM.map(fixIsin).find(Boolean) || "";
      const amts = amountsIn(line.replace(/\b[A-Z]{2}[A-Z0-9]{9}[0-9OISLB]\b/g, " "));
      const name = cleanName(line);
      const hasName = /[A-Za-zÄÖÜäöü]{3,}/.test(name) && name.replace(/[^A-Za-zÄÖÜäöü]/g, "").length >= 3;

      // Kandidat für den Positionswert: bevorzugt €-Beträge, keine Prozente/Stückzahlen/Vorzeichen-Beträge
      const cand = amts.filter(a => !a.isPct && !a.isQty && !a.signed && a.v > 0);
      const curAmts = cand.filter(a => a.isCur);
      const pool = curAmts.length ? curAmts : cand.filter(a => /[.,]\d{2}$/.test(a.raw) || a.v >= 10);
      const best = pool.length ? pool.reduce((a, b) => (b.v > a.v ? b : a)) : null;
      const addC = () => { if (cur) cand.forEach(a => cur.cands.push(a.v)); };

      if (isin) {
        if (cur && (cur.isin || (cur.value && hasName))) push();
        if (!cur) cur = { name: "", isin: "", value: 0, cands: [] };
        cur.isin = isin; addC();
        if (hasName && !cur.name) cur.name = name;
        if (best && !cur.value) cur.value = best.v;
        continue;
      }
      if (hasName && name.length > 2) {
        if (cur && (cur.value || cur.isin) && (cur.name || cur.isin)) {
          // neue Zeile mit Name: vorherige Position abschließen, wenn sie schon einen Wert hat
          if (cur.value) push();
        }
        if (!cur) cur = { name: "", isin: "", value: 0, cands: [] };
        addC();
        if (!cur.name) cur.name = name;
        else if (!cur.value && !cur.isin && best) cur.name = name; // vorige Zeile war nur eine Überschrift
        else if (!cur.value && name.length < 40 && !best) cur.name += " " + name;
        if (best && !cur.value) cur.value = best.v;
      } else if (cur && cand.length && (!cur.value || cur.cands.length < 8)) {
        addC();
        if (best && !cur.value) cur.value = best.v;
      }
    }
    push();
    // Duplikate (z. B. bei überlappenden Screenshots) zusammenführen
    const seen = new Map();
    out.forEach(p => {
      const key = p.isin || p.name.toLowerCase();
      if (!seen.has(key)) seen.set(key, p);
    });
    return [...seen.values()].map(p => ({ ...p, name: p.name.slice(0, 80) }));
  }

  // ---------- Tabellen-Erkennung über Wortpositionen ----------
  // words: [{ t, x0, y0, x1, y1 }] aus der Texterkennung (Bildkoordinaten).
  // Idee: Die Spalte "Kurswert"/"Marktwert" wird über die Überschrift gefunden. Jede Zahl in
  // dieser Spalte ist eine Position; Name und ISIN stehen links in der Wertpapier-Spalte
  // auf Höhe derselben Tabellenzeile.
  const NOISE_LINE = /produkteinstufung|laufzeit|ansparplan|auszahlungsplan|konto|iban|wertsicherung|letzte durchf|wkn|handelsplatz|^\W*$/i;
  const VALUE_HEAD = /^(kurswert|marktwert|gesamtwert|depotwert|positionswert|wert|betrag|bewertung)/i;
  const NAME_HEAD = /^(wertpapier|bezeichnung|name|titel|instrument|position)/i;

  function groupLines(words) {
    const sorted = [...words].sort((a, b) => (a.y0 + a.y1) - (b.y0 + b.y1));
    const lines = [];
    sorted.forEach(w => {
      const yc = (w.y0 + w.y1) / 2, h = w.y1 - w.y0;
      const line = lines.find(l => Math.abs(l.yc - yc) < Math.max(4, h * 0.45));
      if (line) { line.words.push(w); line.yc = (line.yc * (line.words.length - 1) + yc) / line.words.length; }
      else lines.push({ yc, words: [w] });
    });
    lines.forEach(l => { l.words.sort((a, b) => a.x0 - b.x0); l.text = l.words.map(w => w.t).join(" "); l.x0 = l.words[0].x0; });
    return lines.sort((a, b) => a.yc - b.yc);
  }

  function parseLayout(words) {
    words = (words || []).filter(w => w.t && w.t.trim());
    if (words.length < 5) return [];
    const num = w => {
      const t = w.t.replace(/[€]|EUR/gi, "");
      if (!/^[+-]?\d{1,3}([.\s']\d{3})*,\d{2,4}$|^[+-]?\d+,\d{2,4}$|^[+-]?\d{1,3}(,\d{3})*\.\d{2}$/.test(t)) return NaN;
      if (/%/.test(w.t)) return NaN;
      return parseAmount(t);
    };
    const nums = words.map(w => ({ ...w, v: num(w), xc: (w.x0 + w.x1) / 2, yc: (w.y0 + w.y1) / 2 })).filter(w => !isNaN(w.v));
    if (nums.length < 1) return [];

    // Spalte für den Positionswert
    const heads = words.filter(w => VALUE_HEAD.test(w.t));
    const headY = heads.length ? Math.min(...heads.map(h => h.y1)) : -1;
    let col;
    const head = heads.find(h => /^kurswert|^marktwert|^positionswert/i.test(h.t)) || heads.find(h => /^(gesamtwert|wert|betrag|bewertung)/i.test(h.t));
    if (head) {
      // Überschrift kann mehrere Wörter haben ("Kurswert aktuell in EUR"): rechts davon auf derselben Zeile mitnehmen
      const same = words.filter(w => Math.abs((w.y0 + w.y1) / 2 - (head.y0 + head.y1) / 2) < 8 && w.x0 >= head.x0 && w.x0 - head.x1 < 200);
      const right = Math.max(head.x1, ...same.map(w => w.x1));
      col = n => n.x1 >= head.x0 + 5 && n.x0 <= right + 80 && n.y0 > head.y1 && !n.t.startsWith("+") && !n.t.startsWith("-");
    } else {
      // ohne Überschrift: die am weitesten rechts stehende, rechtsbündige Zahlenspalte ohne Vorzeichen
      const plain = nums.filter(n => !/^[+-]/.test(n.t));
      if (!plain.length) return [];
      const maxX = Math.max(...plain.map(n => n.x1));
      col = n => Math.abs(n.x1 - maxX) < 30 && !/^[+-]/.test(n.t);
    }
    let vals = nums.filter(col).sort((a, b) => a.yc - b.yc);
    // doppelte Treffer in derselben Zeile entfernen
    vals = vals.filter((v, i) => !vals.slice(0, i).some(u => Math.abs(u.yc - v.yc) < 6));
    if (!vals.length) return [];

    // Wertpapier-Spalte
    const nameHead = words.find(w => NAME_HEAD.test(w.t) && (headY < 0 || Math.abs(w.y1 - headY) < 40));
    const isinWords = words.filter(w => w.t.replace(/[^A-Za-z0-9]/g, "").length === 12 && fixIsin(w.t));
    let nx0 = nameHead ? nameHead.x0 - 15 : (isinWords.length ? Math.min(...isinWords.map(w => w.x0)) - 15 : 0);
    // rechte Grenze: nächste Überschrift rechts der Namensspalte oder die erste Zahlenspalte
    let nx1;
    if (nameHead) {
      const nextHead = words.filter(w => Math.abs(w.y1 - nameHead.y1) < 12 && w.x0 > nameHead.x1 + 40).sort((a, b) => a.x0 - b.x0)[0];
      nx1 = nextHead ? nextHead.x0 - 10 : Infinity;
    } else {
      nx1 = Math.min(...vals.map(v => v.x0)) - 10;
      const leftNums = nums.filter(n => n.x0 > nx0 + 60 && n.x1 < nx1);
      if (leftNums.length) nx1 = Math.min(nx1, Math.min(...leftNums.map(n => n.x0)) - 10);
    }
    const nameWords = words.filter(w => w.x0 >= nx0 && w.x0 < nx1 && (headY < 0 || w.y0 > headY));
    const lines = groupLines(nameWords);

    const gaps = vals.slice(1).map((v, i) => v.yc - vals[i].yc).sort((a, b) => a - b);
    const rowH = gaps.length ? gaps[Math.floor(gaps.length / 2)] : 60;

    return vals.map((v, i) => {
      const top = Math.max(i ? (vals[i - 1].yc + v.yc) / 2 : -Infinity, v.yc - 0.75 * rowH, headY);
      const bot = Math.min(i < vals.length - 1 ? (v.yc + vals[i + 1].yc) / 2 : Infinity, v.yc + 0.6 * rowH);
      const rowLines = lines.filter(l => l.yc >= top && l.yc <= bot);
      let isin = "", isinLine = null;
      for (const l of rowLines) {
        for (const w of l.words) {
          const c = w.t.replace(/[^A-Za-z0-9]/g, "");
          if (c.length === 12 && /\d/.test(c.slice(2))) { const f = fixIsin(c); if (f) { isin = f; isinLine = l; break; } }
        }
        if (isin) break;
      }
      const candidates = rowLines.filter(l => l !== isinLine && !NOISE_LINE.test(l.text) && /[A-Za-zÄÖÜäöü]{2,}/.test(l.text));
      // bevorzugt die Zeile direkt unter der ISIN, sonst die nächstgelegene zum Wert
      let nameLine = null;
      if (isinLine) nameLine = candidates.filter(l => l.yc > isinLine.yc).sort((a, b) => a.yc - b.yc)[0] || candidates.sort((a, b) => b.yc - a.yc)[0];
      else nameLine = candidates.sort((a, b) => Math.abs(a.yc - v.yc) - Math.abs(b.yc - v.yc))[0];
      const name = nameLine ? cleanName(nameLine.text).replace(/\s+/g, " ").trim() : "";
      const cands = nums.filter(n => n.yc >= top && n.yc <= bot && n.x0 >= nx1 && !/^[+-]/.test(n.t))
        .sort((a, b) => a.x0 - b.x0).map(n => n.v);
      return { name: name || isin || "Unbekannte Position", isin, value: v.v, cands: [...new Set(cands)], layout: true };
    }).filter(p => p.value > 0);
  }

  // Depot-Gesamtwert aus dem Screenshot lesen (zur Kontrolle der Summe)
  function findTotal(text) {
    let best = 0;
    text.split(/\r?\n/).forEach(l => {
      if (!/(gesamt|depotwert|depot\s*wert|summe|total|portfoliowert|depotvolumen|vermögen|kurswert)/i.test(l)) return;
      amountsIn(l).filter(a => !a.isPct && !a.signed && !a.isQty).forEach(a => { if (a.v > best) best = a.v; });
    });
    return best;
  }

  // Einheitliche Wert-Spalte wählen: Depot-Auszüge haben meist mehrere Beträge je Zeile
  // (Kurs, Kurswert, Einstandswert). Gewählt wird die Spalte, deren Summe am besten zum
  // Depotwert passt, sonst die Spalte, die in den meisten Zeilen der größte Betrag ist.
  function chooseColumn(positions, total) {
    const lens = {};
    positions.forEach(p => { const n = (p.cands || []).length; if (n >= 2) lens[n] = (lens[n] || 0) + 1; });
    const L = +Object.keys(lens).sort((a, b) => lens[b] - lens[a])[0];
    if (!L || lens[L] < 2) return { column: null };
    const rows = positions.filter(p => p.cands && p.cands.length === L);
    const others = positions.filter(p => !rows.includes(p)).reduce((a, p) => a + (p.value || 0), 0);
    let k = null;
    if (total > 0) {
      let bestErr = 0.03;
      for (let i = 0; i < L; i++) {
        const sum = others + rows.reduce((a, p) => a + p.cands[i], 0);
        const err = Math.abs(sum - total) / total;
        if (err < bestErr) { bestErr = err; k = i; }
      }
    }
    if (k === null) {
      const votes = new Array(L).fill(0);
      rows.forEach(p => votes[p.cands.indexOf(Math.max(...p.cands))]++);
      k = votes.indexOf(Math.max(...votes));
    }
    rows.forEach(p => { p.value = p.cands[k]; });
    return { column: k, length: L, matchedTotal: total > 0 && Math.abs(others + rows.reduce((a, p) => a + p.cands[k], 0) - total) / total < 0.03 };
  }

  function normalize(obj) {
    const sum = Object.values(obj).reduce((a, b) => a + (b || 0), 0);
    const r = {};
    if (!sum) return r;
    for (const k in obj) if (obj[k]) r[k] = obj[k] / sum;
    return r;
  }

  // Position -> { type, profileKey, regions{}, sectors{}, cls, source }
  function classify(p) {
    const isin = (p.isin || "").toUpperCase();
    const name = p.name || "";
    let profileKey = D.FUNDS[isin] || null;
    let source = profileKey ? "isin" : null;
    let type = p.type || null;
    const looksFund = D.FUND_HINT.test(name);
    const stock = D.STOCKS[isin];

    if (!profileKey && !stock && (looksFund || type === "ETF" || type === "Fonds" || type === "Anleihe" || type === "Rohstoff" || type === "Krypto" || type === "Liquidität")) {
      for (const [re, key] of D.NAME_RULES) if (re.test(name)) { profileKey = key; source = "name"; break; }
    }
    if (!profileKey && !stock && !type) {
      // auch ohne Fonds-Hinweis: eindeutige Begriffe wie Gold, Bitcoin, Geldmarkt
      for (const [re, key] of D.NAME_RULES.slice(0, 4)) if (re.test(name)) { profileKey = key; source = "name"; break; }
    }

    let regions, sectors, cls;
    if (profileKey) {
      const pr = D.PROFILES[profileKey];
      regions = normalize(pr.regions); sectors = normalize(pr.sectors); cls = pr.cls;
      if (!type) type = { Anleihen: "Anleihe", Rohstoffe: "Rohstoff", Krypto: "Krypto", "Liquidität": "Liquidität" }[cls] || "ETF";
      if (type === "ETF" && profileKey === "gold") type = "Rohstoff";
    } else {
      if (!type) type = looksFund ? "ETF" : "Aktie";
      cls = D.CLASS_OF_TYPE[type] || "Aktien";
      let region = stock && stock[1] ? stock[1] : D.COUNTRY_REGION[isin.slice(0, 2)];
      if (p.aiRegion && D.REGIONS.includes(p.aiRegion)) region = region || p.aiRegion;
      let sector = stock ? stock[0] : null;
      if (!sector && p.aiSector && D.SECTORS.includes(p.aiSector)) sector = p.aiSector;
      if (!sector) for (const [re, s] of D.SECTOR_RULES) if (re.test(name)) { sector = s; break; }
      if (cls === "Anleihen") sector = "Anleihen";
      if (cls === "Rohstoffe") { sector = "Rohstoffe"; region = "Nicht zuordenbar"; }
      if (cls === "Krypto") { sector = "Krypto"; region = "Nicht zuordenbar"; }
      if (cls === "Liquidität") { sector = "Liquidität"; region = "Nicht zuordenbar"; }
      var uncertain = !region || !sector;
      regions = { [region || "Sonstige"]: 1 };
      sectors = { [sector || "Unbekannt"]: 1 };
      source = stock ? "isin" : (p.aiSector ? "ki" : "schätzung");
    }

    // manuelle Festlegung gewinnt
    if (p.regionOverride) regions = { [p.regionOverride]: 1 };
    if (p.sectorOverride) sectors = { [p.sectorOverride]: 1 };
    if (p.type) cls = D.CLASS_OF_TYPE[p.type] && !profileKey ? D.CLASS_OF_TYPE[p.type] : cls;
    if (p.type === "Anleihe") cls = "Anleihen";

    if (p.regionOverride && p.sectorOverride) uncertain = false;
    return { type, profileKey, regions, sectors, cls, source, uncertain: !!uncertain && !(p.regionOverride && p.sectorOverride),
      profileLabel: profileKey ? D.PROFILES[profileKey].label : null };
  }

  window.DepotParse = { parseAmount, parseText, classify, isinValid, fixIsin, normalize, harvestIsins, attachIsins, findTotal, chooseColumn, parseLayout };
})();
