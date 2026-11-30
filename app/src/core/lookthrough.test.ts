import { lookThrough, breakdown, nameKey } from "./lookthrough";
import { parseHoldingLine, parseReport } from "./reportParse";
import { parseProviderCsv, parseLooseDate, parseWeight } from "./providerCsv";
import { itemsToLines } from "./pdfLines";
import type { FundData } from "./fundTypes";
import type { Position } from "./types";

// Alle Daten hier sind synthetisch (öffentliche Beispiel-ISINs, erfundene Gewichte).
const today = new Date("2026-11-30T00:00:00Z");
const pos = (isin: string, name: string, value: number, assetClass: Position["assetClass"]): Position =>
  ({ id: isin, isin, name, value, currency: "EUR", assetClass, assetClassSource: "manuell" });
const fund = (isins: string[], name: string, asOf: string, holdings: FundData["holdings"]): FundData =>
  ({ isins, name, asOf, holdings, source: "Test", fileName: "t", loadedAt: "" });
const byIsin = (fs: FundData[]) => new Map(fs.flatMap(f => f.isins.map(i => [i, f] as const)));

const APPLE = "US0378331005", MSFT = "US5949181045", NESTLE = "CH0038863350";

describe("Durchschau", () => {
  it("zerlegt Fonds und fasst gleiche Titel über das Depot zusammen", () => {
    const f1 = fund(["AT0000000001"], "Fonds A", "2026-10-31", [
      { isin: APPLE, name: "APPLE INC", weight: 0.5, kind: "Aktie" },
      { isin: MSFT, name: "MICROSOFT CORP", weight: 0.4, kind: "Aktie" }
    ]);
    const f2 = fund(["IE0000000002"], "ETF B", "2026-11-27", [
      { name: "Apple Inc", ticker: "AAPL", weight: 0.3, kind: "Aktie", sector: "Informationstechnologie", country: "US" },
      { isin: NESTLE, name: "NESTLE SA", weight: 0.7, kind: "Aktie", sector: "Basiskonsumgüter", country: "CH" }
    ]);
    f1.holdings[0].ticker = "AAPL";
    const r = lookThrough([
      pos("AT0000000001", "Fonds A", 1000, "Aktienfonds/ETF"),
      pos("IE0000000002", "ETF B", 1000, "Aktienfonds/ETF"),
      pos(APPLE, "Apple", 500, "Aktie")
    ], byIsin([f1, f2]), { today });
    const apple = r.exposures.find(e => e.isin === APPLE)!;
    expect(apple.value).toBeCloseTo(500 + 500 + 300);
    expect(apple.direct).toBeCloseTo(500);
    expect(apple.contributions.map(c => [c.fundName, Math.round(c.value)])).toEqual([["Fonds A", 500], ["ETF B", 300]]);
    expect(apple.sector).toBe("Informationstechnologie");
    // Rest von Fonds A (10 %) als Liquidität ausgewiesen, Summe bleibt 100 %
    expect(r.residualTotal).toBeCloseTo(100);
    const sum = r.exposures.reduce((s, e) => s + e.value, 0) + r.opaqueTotal;
    expect(sum).toBeCloseTo(r.total);
    expect(r.opaque).toEqual([]);
  });

  it("schaut rekursiv durch Fonds in Fonds und erkennt Zirkelbezüge", () => {
    const dach = fund(["AT0000000010"], "Dachfonds", "2026-09-30", [
      { isin: "AT0000000011", name: "Zielfonds 1", weight: 0.6, kind: "Fonds" },
      { isin: "AT0000000012", name: "Zielfonds 2 (ohne Daten)", weight: 0.3, kind: "Fonds" },
      { isin: APPLE, name: "APPLE INC", weight: 0.1, kind: "Aktie" }
    ]);
    const ziel1 = fund(["AT0000000011"], "Zielfonds 1", "2026-09-30", [
      { isin: MSFT, name: "MICROSOFT CORP", weight: 0.5, kind: "Aktie" },
      { isin: "AT0000000010", name: "Dachfonds", weight: 0.5, kind: "Fonds" }
    ]);
    const r = lookThrough([pos("AT0000000010", "Dachfonds", 1000, "Mischfonds")], byIsin([dach, ziel1]), { today });
    expect(r.exposures.find(e => e.isin === MSFT)!.value).toBeCloseTo(300);
    expect(r.exposures.find(e => e.isin === MSFT)!.contributions[0].fundName).toBe("Dachfonds");
    const reasons = Object.fromEntries(r.opaque.map(o => [o.reason, Math.round(o.value)]));
    expect(reasons).toEqual({ "Zirkelbezug": 300, "Unterfonds ohne Daten": 300 });
    expect(r.exposures.reduce((s, e) => s + e.value, 0) + r.opaqueTotal).toBeCloseTo(1000);
  });

  it("schätzt nichts: fehlende und veraltete Fondsdaten bleiben nicht durchschaubar", () => {
    const alt = fund(["AT0000000020"], "Alter Fonds", "2025-03-31", [{ isin: APPLE, name: "APPLE", weight: 1, kind: "Aktie" }]);
    const r = lookThrough([
      pos("AT0000000020", "Alter Fonds", 400, "Aktienfonds/ETF"),
      pos("AT0000000021", "Fonds ohne Daten", 600, "Mischfonds"),
      pos(MSFT, "Microsoft", 1000, "Aktie")
    ], byIsin([alt]), { today });
    expect(r.opaque.map(o => [o.name, o.reason])).toEqual([["Alter Fonds", "veraltet"], ["Fonds ohne Daten", "keine Daten"]]);
    expect(r.opaqueTotal).toBe(1000);
    expect(r.exposures.map(e => e.isin)).toEqual([MSFT]);
    const sec = breakdown(r, "sector");
    expect(sec.find(s => s.label === "Nicht durchschaubar")!.weight).toBeCloseTo(0.5);
    expect(sec.find(s => s.label === "Branche nicht zugeordnet")!.weight).toBeCloseTo(0.5);
    expect(breakdown(r, "country").find(s => s.label === "USA")!.value).toBe(1000);
  });

  it("führt direkt gehaltene Aktie und ETF-Bestand ohne ISIN über den Namen zusammen", () => {
    const etf = fund(["IE0000000003"], "ETF C", "2026-11-01", [{ name: "NOVO NORDISK CLASS B", ticker: "NOVOB", weight: 1, kind: "Aktie", sector: "Gesundheitswesen", country: "DK" }]);
    const r = lookThrough([pos("IE0000000003", "ETF C", 100, "Aktienfonds/ETF"), pos("DK0062498333", "Novo Nordisk A/S", 50, "Aktie")], byIsin([etf]), { today });
    expect(r.exposures).toHaveLength(1);
    expect(r.exposures[0]).toMatchObject({ isin: "DK0062498333", value: 150, direct: 50, sector: "Gesundheitswesen" });
  });

  it("begrenzt die Tiefe", () => {
    const chain = [0, 1, 2, 3].map(i => fund([`AT000000003${i}`], `F${i}`, "2026-10-01", [{ isin: `AT000000003${i + 1}`, name: `F${i + 1}`, weight: 1, kind: "Fonds" }]));
    const r = lookThrough([pos("AT0000000030", "F0", 100, "Mischfonds")], byIsin(chain), { today, maxDepth: 3 });
    expect(r.opaque[0].reason).toBe("zu tief verschachtelt");
  });

  it("vergleicht Namen unabhängig von Rechtsform", () => {
    expect(nameKey("ALPHABET INC-CL A")).toBe(nameKey("Alphabet Inc. Class A"));
  });
});

describe("Fondsbericht (Vermögensaufstellung)", () => {
  it("liest eine Wertpapierzeile", () => {
    const h = parseHoldingLine("Aktien US0378331005 APPLE INC AAPL USD 90.400 90.400 171,480000 14.353.511,11 0,89 %")!;
    expect(h).toMatchObject({ isin: APPLE, name: "APPLE INC", ticker: "AAPL", currency: "USD", kind: "Aktie" });
    expect(h.weight).toBeCloseTo(0.0089);
    expect(parseHoldingLine("Aktien PTBCP0AM0015 BANCO COMERCIAL PORTUGUES - R BCP EUR 3.460.439 0,891600 3.085.327,41 1,59 %")!.name).toBe("BANCO COMERCIAL PORTUGUES-R");
    expect(parseHoldingLine("Investmentzertifikate OGAW AT0000A261J1 RAIFFEISEN-TESTFONDS (I) T EUR 1.000 100,000000 100.000,00 0,39 %")!.kind).toBe("Fonds");
    expect(parseHoldingLine("Summe Fondsvermögen 193.709.498,69 100,00 %")).toBeNull();
  });

  it("liest Stand, Fondsname, Anteilsklassen und Positionen", () => {
    const lines = [
      "Testfonds - Aktien", "(ein Anlagefonds von Test", "Capital Management Österreich )", "Halbjahresbericht", "Berichtszeitraum 01.11.2025 – 30.04.2026",
      "Inhaltsverzeichnis", "Vermögensaufstellung in EUR per 30.04.2026 ........ 7",
      "Vermögensaufstellung in EUR per 30.04.2026",
      "Wertpapierart OGAW/§ 166 ISIN Wertpapierbezeichnung Währung Bestand Käufe Verkäufe Kurs Kurswert in EUR Anteil am",
      "Aktien US0378331005 APPLE INC AAPL USD 90.400 171,480000 14.353.511,11 60,00 %",
      "Aktien US5949181045 MICROSOFT CORP",
      "MSFT USD 154.597 420,720000 9.000.000,00 38,00 %",
      "Summe Fondsvermögen 23.900.000,00 100,00 %",
      "AT0000A00001 R Ausschüttung EUR 149,32 43.290,169",
      "AT0000A00002 R Vollthesaurierung Ausland EUR 141,73 36.208,511",
      "Während des Berichtszeitraumes getätigte Käufe und Verkäufe in Wertpapieren, soweit sie nicht in der Vermögensaufstellung genannt sind:",
      "Aktien CA3759161035 GILDAN ACTIVEWEAR INC GIL CAD 1.000 1.000 0,00 0,00 %"
    ];
    const r = parseReport(lines);
    expect(r.data).toMatchObject({ name: "Testfonds-Aktien", asOf: "2026-04-30", source: "Halbjahresbericht", isins: ["AT0000A00001", "AT0000A00002"] });
    expect(r.data!.holdings.map(h => h.isin)).toEqual([APPLE, MSFT]);
    expect(r.sumWeights).toBeCloseTo(0.98);
  });

  it("setzt Zeilen auch auf gedrehten Seiten richtig zusammen", () => {
    // Querformat: Text läuft entlang y, Zeilen unterscheiden sich in x
    const it = (s: string, x: number, y: number) => ({ str: s, transform: [0, 6, -6, 0, x, y] });
    const lines = itemsToLines([it("0,89 %", 107.6, 800), it("Aktien", 107.6, 24), it("APPLE INC", 107.6, 323), it("Aktien", 116, 24), it("US0378331005", 107.6, 270)]);
    expect(lines).toEqual(["Aktien US0378331005 APPLE INC 0,89 %", "Aktien"]);
  });
});

describe("Bestandsliste eines ETF-Anbieters (CSV)", () => {
  it("liest die englische Variante", () => {
    const csv = [
      "iShares Test World UCITS ETF", 'Fund Holdings as of,"Nov 27, 2026"', "", " ",
      "Ticker,Name,Sector,Asset Class,Market Value,Weight (%),Notional Value,Shares,Price,Location,Exchange,Market Currency",
      '"AAPL","APPLE INC","Information Technology","Equity","1,234,567.00","60.50","1,234,567.00","1,000","171.48","United States","NASDAQ","USD"',
      '"NESN","NESTLE SA","Consumer Staples","Equity","500,000.00","39.00","500,000.00","100","90.00","Switzerland","SIX Swiss Exchange","CHF"',
      '"EUR","EUR CASH","Cash and/or Derivatives","Cash","5,000.00","0.50","5,000.00","5,000","1.00","European Union","-","EUR"',
      "", '"The content contained herein is owned or licensed by BlackRock"'
    ].join("\n");
    const r = parseProviderCsv(csv);
    expect(r.warnings).toEqual([]);
    expect(r.data).toMatchObject({ name: "iShares Test World UCITS ETF", asOf: "2026-11-27" });
    expect(r.data!.holdings[0]).toMatchObject({ ticker: "AAPL", weight: 0.605, kind: "Aktie", sector: "Informationstechnologie", country: "US" });
    expect(r.data!.holdings[1]).toMatchObject({ sector: "Basiskonsumgüter", country: "CH" });
    expect(r.data!.holdings[2].kind).toBe("Liquidität/Derivate");
  });

  it("liest die deutsche Variante mit Semikolon", () => {
    const csv = [
      "Fondsposition per;27.Nov.2026",
      "Emittententicker;Name;Sektor;Anlageklasse;Marktwert;Gewichtung (%);Nominalwert;Nominale;Kurs;Standort;Börse;Marktwährung",
      "AAPL;APPLE INC;IT;Aktien;1.234.567,00;100,00;1.234.567,00;1.000;171,48;Vereinigte Staaten;NASDAQ;USD"
    ].join("\n");
    const r = parseProviderCsv(csv);
    expect(r.data!.asOf).toBe("2026-11-27");
    expect(r.data!.holdings[0]).toMatchObject({ weight: 1, sector: "Informationstechnologie", country: "US" });
  });

  it("Hilfsfunktionen", () => {
    expect(parseLooseDate("27.11.2026")).toBe("2026-11-27");
    expect(parseLooseDate("Mar 03, 2026")).toBe("2026-03-03");
    expect(parseWeight("0.123")).toBeCloseTo(0.123);
    expect(parseWeight("4,73")).toBeCloseTo(4.73);
  });
});
