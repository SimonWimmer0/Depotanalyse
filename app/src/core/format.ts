/** Zahlen lesen und im österreichischen Format ausgeben (1.234,56 €). */

/** Liest Beträge im deutschen ("1.234,56") oder englischen ("1,234.56") Format. */
export function parseAmount(input: unknown): number {
  if (input == null) return NaN;
  if (typeof input === "number") return isFinite(input) ? input : NaN;
  let s = String(input).replace(/[€$£\s  ']/g, "").replace(/EUR|USD|CHF/gi, "");
  if (!s) return NaN;
  const lastComma = s.lastIndexOf(",");
  const lastDot = s.lastIndexOf(".");
  if (lastComma > -1 && lastDot > -1) {
    s = lastComma > lastDot ? s.replace(/\./g, "").replace(",", ".") : s.replace(/,/g, "");
  } else if (lastComma > -1) {
    s = s.split(",").length > 2 ? s.replace(/,/g, "") : s.replace(",", ".");
  } else if (lastDot > -1) {
    const parts = s.split(".");
    if (parts.length > 2 || parts[1].length === 3) s = s.replace(/\./g, "");
  }
  if (!/^[+-]?\d*\.?\d+$/.test(s)) return NaN;
  const n = parseFloat(s);
  return isFinite(n) ? n : NaN;
}

function group(intPart: string): string {
  return intPart.replace(/\B(?=(\d{3})+(?!\d))/g, ".");
}

/** 1234.5 -> "1.234,50" */
export function formatNumber(v: number, decimals = 2): string {
  if (!isFinite(v)) return "–";
  const neg = v < 0;
  const [i, d] = Math.abs(v).toFixed(decimals).split(".");
  return (neg ? "-" : "") + group(i) + (decimals > 0 ? "," + d : "");
}

/** 1234.5 -> "1.234,50 €" */
export function formatEur(v: number, decimals = 2): string {
  return formatNumber(v, decimals) + " €";
}

/** 0.1234 -> "12,3 %" */
export function formatPct(share: number, decimals = 1): string {
  return formatNumber(share * 100, decimals) + " %";
}
