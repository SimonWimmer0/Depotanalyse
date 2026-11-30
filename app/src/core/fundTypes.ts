/** Art eines Bestandteils in einem Fonds */
export type HoldingKind = "Aktie" | "Anleihe" | "Fonds" | "Liquidität/Derivate" | "Sonstiges";

export interface FundHolding {
  isin?: string;
  name: string;
  ticker?: string;
  /** Anteil am Fondsvermögen, 0..1 */
  weight: number;
  kind: HoldingKind;
  sector?: string;
  /** ISO-2-Ländercode */
  country?: string;
  currency?: string;
}

/** Bestandsdaten eines Fonds aus einer echten Anbieterquelle */
export interface FundData {
  /** alle ISINs (Anteilsklassen), für die diese Bestandsliste gilt */
  isins: string[];
  name: string;
  /** z. B. "Raiffeisen Halbjahresbericht" oder "iShares Bestandsliste" */
  source: string;
  fileName: string;
  /** Stand der Daten, JJJJ-MM-TT */
  asOf: string;
  /** wann geladen, ISO-Zeit */
  loadedAt: string;
  holdings: FundHolding[];
}
