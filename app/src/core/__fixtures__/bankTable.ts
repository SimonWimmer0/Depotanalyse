/**
 * Nachgebaute Wortpositionen einer Bank-Depotansicht (Aufbau wie die Raiffeisen-Depotübersicht:
 * Aktion | Wertpapier (ISIN, Name, Produkteinstufung) | Handelsplatz | Menge | WHR |
 * Kaufkurs/Kurs aktuell | Datum | Änderung (Betrag und %) | Kurswert aktuell in EUR).
 * Mit erfundenen Beträgen und öffentlichen Beispiel-ISINs, keine echten Depotdaten.
 */
import type { OcrWord } from "../types";

export interface FixtureRow {
  isinOcr: string; // so wie die Texterkennung sie liest (mit Fehlern)
  isin: string; // richtige ISIN
  name: string;
  qty: string;
  buy: string;
  now: string;
  chg: string;
  chgPct: string;
  value: string;
  savingsPlan?: boolean;
}

export const ROWS: FixtureRow[] = [
  { isinOcr: "IEOOB4L5Y983", isin: "IE00B4L5Y983", name: "ISHS CORE MSCI WLD", qty: "51,455 STK", buy: "218,22", now: "257,18", chg: "2.004,75", chgPct: "17,85 %", value: "13.233,20", savingsPlan: true },
  { isinOcr: "AT0000A34DD2", isin: "AT0000A34DD2", name: "0% RC DIVAKT 07/29", qty: "6.000,000 EUR", buy: "100,00", now: "119,79", chg: "1.187,40", chgPct: "19,79 %", value: "7.187,40" },
  { isinOcr: "IE00BKM4GZ66", isin: "IE00BKM4GZ66", name: "ISHS CORE EM IMI", qty: "86,238 STK", buy: "133,36", now: "143,61", chg: "883,96", chgPct: "7,69 %", value: "12.384,64", savingsPlan: true },
  { isinOcr: "DEOOOPAHOO38", isin: "DE000PAH0038", name: "PORSCHE AUTOM.HLDG VZO", qty: "121,000 STK", buy: "52,47", now: "24,28", chg: "-3.410,85", chgPct: "-53,72 %", value: "2.937,88" },
  { isinOcr: "IE00B3F81R35", isin: "IE00B3F81R35", name: "ISHS CORE EUR CORP BD", qty: "9,588 STK", buy: "98,67", now: "97,48", chg: "-11,41", chgPct: "-1,21 %", value: "934,64" }
];

const w = (t: string, x0: number, y0: number, width = t.length * 7): OcrWord => ({ t, x0, y0, x1: x0 + width, y1: y0 + 10 });

export function buildWords(): OcrWord[] {
  const words: OcrWord[] = [
    w("Meine", 0, 8), w("Depotdaten", 50, 8), w("Depotkonto", 200, 8),
    w("Aktion", 35, 106), w("Wertpapier", 369, 106), w("Handelsplatz", 967, 106), w("Menge", 1168, 106),
    w("WHR", 1241, 106), w("Kaufkurs", 1331, 97), w("Kurs", 1314, 115), w("aktuell", 1344, 115),
    w("Datum", 1431, 97), w("Uhrzeit", 1428, 115), w("Änderung", 1504, 106),
    w("Kurswert", 1586, 106, 52), w("aktuell", 1641, 106, 39), w("in", 1684, 106, 10), w("EUR", 1698, 106, 22)
  ];
  let y = 140;
  for (const r of ROWS) {
    words.push(w("WP", 44, y + 5), w("Aktionen", 64, y + 5));
    words.push(w(r.isinOcr, 369, y, 84));
    r.name.split(" ").reduce((x, part) => { words.push(w(part, x, y + 23)); return x + part.length * 7 + 5; }, 370);
    words.push(w("Produkteinstufung:", 369, y + 41), w("3", 486, y + 41, 5));
    words.push(w("AT/Fonds", 967, y + 18));
    const [q, unit] = r.qty.split(" ");
    words.push(w(q, 1190 - q.length * 7, y + 18), w(unit, 1192, y + 18, 22));
    words.push(w("EUR", 1246, y + 18, 22));
    words.push(w(r.buy, 1383 - r.buy.length * 7, y + 9), w(r.now, 1383 - r.now.length * 7, y + 27));
    words.push(w("27.11.2026", 1409, y + 18, 61));
    words.push(w(r.chg, 1561 - r.chg.length * 7, y + 9), w(r.chgPct.replace(" ", ""), 1544 - r.chgPct.length * 6, y + 27));
    words.push(w(r.value, 1721 - r.value.length * 7, y + 18));
    words.push(w("§", 1755, y + 18, 6));
    y += 66;
    if (r.savingsPlan) {
      words.push(w("WP", 44, y + 5), w("Aktionen", 64, y + 5));
      words.push(w("Ansparplan:", 414, y), w("150,00", 486, y, 36), w("EUR", 525, y), w("monatlich", 560, y));
      words.push(w("Konto/IBAN:", 392, y + 18), w("AT03", 470, y + 18), w("3626", 505, y + 18));
      words.push(w("Wertsicherung:", 392, y + 36), w("ja", 490, y + 36), w("05.11.2026", 600, y + 36));
      y += 56;
    }
  }
  return words;
}
