/** Texterkennung im Browser (Tesseract.js). Bilder verlassen den Browser nicht. */
import { createWorker, PSM } from "tesseract.js";
import { parseLayout } from "./core/ocrTable";
import { findTotal, parseText } from "./core/ocrText";
import type { OcrWord, ParsedRow } from "./core/types";

export interface OcrResult { rows: ParsedRow[]; total: number; rawText: string; method: "tabelle" | "text" }

/** Kleine Bilder vergrößern (ganzzahlig, damit die Schrift scharf bleibt), dunkle Designs invertieren. */
async function prepare(file: Blob): Promise<HTMLCanvasElement | Blob> {
  const bmp = await createImageBitmap(file);
  const scale = bmp.width < 1200 ? 2 : 1;
  const c = document.createElement("canvas");
  c.width = bmp.width * scale;
  c.height = bmp.height * scale;
  const ctx = c.getContext("2d")!;
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(bmp, 0, 0, c.width, c.height);
  const data = ctx.getImageData(0, 0, c.width, c.height);
  let sum = 0;
  for (let i = 0; i < data.data.length; i += 16) sum += data.data[i] * 0.3 + data.data[i + 1] * 0.59 + data.data[i + 2] * 0.11;
  const dark = sum / (data.data.length / 16) < 110;
  if (!dark && scale === 1) return file;
  if (dark) {
    for (let i = 0; i < data.data.length; i += 4) {
      data.data[i] = 255 - data.data[i];
      data.data[i + 1] = 255 - data.data[i + 1];
      data.data[i + 2] = 255 - data.data[i + 2];
    }
    ctx.putImageData(data, 0, 0);
  }
  return c;
}

export async function recognize(files: Blob[], onProgress: (p: number, msg: string) => void): Promise<OcrResult> {
  let step = 0;
  const total = files.length * 2;
  const worker = await createWorker("deu+eng", 1, {
    logger: m => { if (m.status === "recognizing text") onProgress((step + m.progress) / total, "Texterkennung läuft …"); }
  });
  const layoutRows: ParsedRow[] = [];
  let rowsText = "";
  let sparseText = "";
  try {
    for (let i = 0; i < files.length; i++) {
      onProgress(step / total, `Bild ${i + 1} von ${files.length} wird gelesen …`);
      const img = await prepare(files[i]);
      // Durchgang 1: verstreuter Text mit Wortpositionen (für Tabellen mit Spalten)
      await worker.setParameters({ tessedit_pageseg_mode: PSM.SPARSE_TEXT });
      const r1 = await worker.recognize(img);
      sparseText += r1.data.text + "\n";
      const words: OcrWord[] = (r1.data.words ?? []).map(w => ({ t: w.text, x0: w.bbox.x0, y0: w.bbox.y0, x1: w.bbox.x1, y1: w.bbox.y1 }));
      layoutRows.push(...parseLayout(words));
      step++;
      // Durchgang 2: zeilenweise, als Ersatzweg für Listen ohne Tabelle
      await worker.setParameters({ tessedit_pageseg_mode: PSM.SINGLE_BLOCK, preserve_interword_spaces: "1" });
      rowsText += (await worker.recognize(img)).data.text + "\n";
      step++;
    }
  } finally {
    await worker.terminate();
  }
  const dedup = new Map<string, ParsedRow>();
  for (const r of layoutRows) {
    const k = r.isin || `${r.name.toLowerCase()}|${r.value}`;
    if (!dedup.has(k)) dedup.set(k, r);
  }
  const fromTable = [...dedup.values()];
  const fromText = parseText(rowsText);
  const useTable = fromTable.length >= 2 || !fromText.length;
  return {
    rows: useTable ? fromTable : fromText,
    total: findTotal(rowsText + "\n" + sparseText),
    rawText: rowsText,
    method: useTable ? "tabelle" : "text"
  };
}
