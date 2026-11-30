import { describe, expect, it } from "vitest";
import { formatEur, formatPct, parseAmount } from "./format";
import { fixIsin, isinValid } from "./isin";
import { parseLayout } from "./ocrTable";
import { findTotal, parseText } from "./ocrText";
import { importCsv, rowsToPositions } from "./tableImport";
import { inferAssetClass, summarize } from "./portfolio";
import { ROWS, buildWords } from "./__fixtures__/bankTable";
import type { Position } from "./types";

describe("Zahlenformat", () => {
  it("liest deutsches und englisches Format", () => {
    expect(parseAmount("1.234,56")).toBe(1234.56);
    expect(parseAmount("1,234.56")).toBe(1234.56);
    expect(parseAmount("13.233,20 €")).toBe(13233.2);
    expect(parseAmount("6.000,000")).toBe(6000);
    expect(parseAmount("12,5")).toBe(12.5);
    expect(parseAmount("1.234")).toBe(1234);
    expect(parseAmount("-3.410,85")).toBe(-3410.85);
    expect(parseAmount("abc")).toBeNaN();
  });
  it("gibt österreichisches Format aus", () => {
    expect(formatEur(1234.5)).toBe("1.234,50 €");
    expect(formatEur(1234567.891)).toBe("1.234.567,89 €");
    expect(formatEur(-0.5)).toBe("-0,50 €");
    expect(formatPct(0.12345)).toBe("12,3 %");
  });
});

describe("ISIN", () => {
  it("prüft die Prüfziffer", () => {
    for (const i of ["US0378331005", "IE00B4L5Y983", "AT0000A34DD2", "DE000PAH0038", "IE00BKTLJC87"]) expect(isinValid(i)).toBe(true);
    expect(isinValid("US0378331006")).toBe(false);
    expect(isinValid("XX")).toBe(false);
  });
  it("repariert O statt 0", () => {
    expect(fixIsin("ATOOO0A296N9")).toBe("AT0000A296N9");
    expect(fixIsin("DEOOOPAHOO38")).toBe("DE000PAH0038");
    expect(fixIsin("IEOOB4L5Y983")).toBe("IE00B4L5Y983");
  });
  it("bevorzugt bekannte ISINs bei mehrdeutigen Fehlern", () => {
    expect(fixIsin("ATO000A30QD0", new Set(["AT0000A3QQD0"]))).toBe("AT0000A3QQD0");
    expect(fixIsin("JEOOBKTLJC87", new Set(["IE00BKTLJC87"]))).toBe("IE00BKTLJC87");
  });
  it("lehnt Unbrauchbares ab", () => {
    expect(fixIsin("HELLOWORLD12")).toBeNull();
    expect(fixIsin("AT00")).toBeNull();
  });
});

describe("Tabellen-Erkennung (Bank-Screenshot)", () => {
  const rows = parseLayout(buildWords());
  it("findet jede Position genau einmal, Ansparplan-Zeilen nicht", () => {
    expect(rows).toHaveLength(ROWS.length);
  });
  it("liest den Kurswert, nicht Änderung oder Kurs", () => {
    expect(rows.map(r => r.value)).toEqual(ROWS.map(r => parseAmount(r.value)));
  });
  it("ordnet ISIN und Bezeichnung richtig zu", () => {
    expect(rows.map(r => r.isin)).toEqual(ROWS.map(r => r.isin));
    expect(rows.map(r => r.name)).toEqual(ROWS.map(r => r.name));
  });
  it("liefert die anderen Zahlen der Zeile als Auswahl", () => {
    expect(rows[0].cands).toContain(257.18);
    expect(rows[0].cands).toContain(13233.2);
    expect(rows[0].cands).not.toContain(150);
  });
  it("kommt ohne Überschrift aus (rechte Zahlenspalte)", () => {
    const noHead = buildWords().filter(w => !/^(Kurswert|aktuell|in|Wertpapier)$/.test(w.t) || w.y0 > 120);
    const r = parseLayout(noHead);
    expect(r.map(x => x.value)).toEqual(ROWS.map(x => parseAmount(x.value)));
  });
});

describe("Text-Erkennung (Ersatzweg)", () => {
  it("liest Name, ISIN und €-Betrag aus Zeilen", () => {
    const t = "Depotwert 20.256,00 €\nVanguard FTSE All-World UCITS ETF\nIE00BK5BQT80 150 Stk 17.730,00 € +12,4 %\nApple Inc. 12 Stk 2.526,00 € -1,2 %";
    const r = parseText(t);
    expect(r.map(x => [x.name, x.isin, x.value])).toEqual([
      ["Vanguard FTSE All-World UCITS ETF", "IE00BK5BQT80", 17730],
      ["Apple Inc.", "", 2526]
    ]);
    expect(findTotal(t)).toBe(20256);
  });
});

describe("CSV/Excel-Import", () => {
  it("erkennt Spalten, Trennzeichen und Zahlenformat", () => {
    const csv = "Bezeichnung;ISIN;Stück;Kurs;Kurswert;Währung\niShares Core MSCI World;IE00B4L5Y983;10;100,50;1.005,00;EUR\nApple;US0378331005;2;200;;USD\n";
    const { rows, issues } = importCsv(csv);
    expect(issues).toEqual([]);
    expect(rows).toHaveLength(2);
    expect(rows[0]).toMatchObject({ name: "iShares Core MSCI World", isin: "IE00B4L5Y983", value: 1005, quantity: 10, currency: "EUR" });
    expect(rows[1].value).toBe(400);
  });
  it("meldet fehlende Pflichtspalten", () => {
    const { issues } = importCsv("Bezeichnung;ISIN\nApple;US0378331005\n");
    expect(issues[0].level).toBe("error");
    expect(issues[0].message).toMatch(/Kurswert/);
  });
  it("meldet ungültige ISIN und fehlende Werte je Zeile", () => {
    const { rows, issues } = rowsToPositions([["Name", "ISIN", "Kurswert"], ["A", "US0378331006", "10"], ["B", "", ""], ["Summe", "", "10"]]);
    expect(rows).toHaveLength(1);
    expect(rows[0].isin).toBe("");
    expect(issues.map(i => i.level)).toEqual(["warning", "error"]);
    expect(issues[1].row).toBe(3);
  });
  it("kann Kommas als Trennzeichen", () => {
    const { rows } = importCsv('name,isin,market value\n"Fund, Inc",IE00B4L5Y983,"1,234.50"\n');
    expect(rows[0]).toMatchObject({ name: "Fund, Inc", value: 1234.5 });
  });
});

describe("Anlageklasse und Zusammenfassung", () => {
  it("leitet die Anlageklasse aus der Bezeichnung ab", () => {
    expect(inferAssetClass("RAIFF.-NACHH.-AKTIEN R T")).toBe("Aktienfonds/ETF");
    expect(inferAssetClass("R EUR ESG GOV BD. (SZ) T")).toBe("Anleihenfonds/ETF");
    expect(inferAssetClass("0% RC DivAktWinn122% 07/29")).toBe("Zertifikat");
    expect(inferAssetClass("PORSCHE AUTOM.HLDG VZO")).toBe("Aktie");
    expect(inferAssetClass("Xetra-Gold")).toBe("Rohstoff");
    expect(inferAssetClass("ISHSIII-EUR GOV.B.C.EO A.")).toBe("Anleihenfonds/ETF");
  });
  it("berechnet Gewichte und Gruppen", () => {
    const p = (id: string, value: number, assetClass: Position["assetClass"], currency = "EUR"): Position =>
      ({ id, name: id, isin: "", value, currency, assetClass, assetClassSource: "bezeichnung" });
    const s = summarize([p("a", 300, "Aktie"), p("b", 100, "Anleihe", "USD"), p("c", 0, "Aktie")]);
    expect(s.total).toBe(400);
    expect(s.count).toBe(2);
    expect(s.items[0].weight).toBeCloseTo(0.75);
    expect(s.byClass).toEqual([["Aktie", 0.75], ["Anleihe", 0.25]]);
    expect(s.byCurrency).toEqual([["EUR", 0.75], ["USD", 0.25]]);
  });
});
