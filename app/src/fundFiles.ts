import { itemsToLines } from "./core/pdfLines";
import { parseReport } from "./core/reportParse";
import { parseProviderCsv, parseProviderRows, spreadsheetXmlRows } from "./core/providerCsv";
import type { FundData } from "./core/fundTypes";

export interface FundFileResult {
  data: FundData | null;
  warnings: string[];
}

async function pdfLines(file: File): Promise<string[]> {
  const pdfjs = await import("pdfjs-dist");
  const worker = (await import("pdfjs-dist/build/pdf.worker.min.mjs?url")).default;
  pdfjs.GlobalWorkerOptions.workerSrc = worker;
  const doc = await pdfjs.getDocument({ data: new Uint8Array(await file.arrayBuffer()) }).promise;
  const lines: string[] = [];
  for (let p = 1; p <= doc.numPages; p++) {
    const tc = await (await doc.getPage(p)).getTextContent();
    lines.push(...itemsToLines(tc.items.filter((i): i is typeof i & { str: string; transform: number[] } => "str" in i)));
  }
  await doc.destroy();
  return lines;
}

/** Fondsbericht (PDF) oder Bestandsliste (CSV/XLS) lesen. Alles passiert lokal im Browser. */
export async function readFundFile(file: File): Promise<FundFileResult> {
  const name = file.name.toLowerCase();
  const loadedAt = new Date().toISOString();
  try {
    if (name.endsWith(".pdf") || file.type === "application/pdf") {
      const r = parseReport(await pdfLines(file));
      return { data: r.data && { ...r.data, fileName: file.name, loadedAt }, warnings: r.warnings };
    }
    const text = await file.text();
    const r = /^\s*<\?xml|<Workbook/i.test(text.slice(0, 500)) ? parseProviderRows(spreadsheetXmlRows(text)) : parseProviderCsv(text);
    return { data: r.data && { ...r.data, fileName: file.name, loadedAt }, warnings: r.warnings };
  } catch (e) {
    return { data: null, warnings: [`Datei „${file.name}“ konnte nicht gelesen werden: ${(e as Error).message}`] };
  }
}
