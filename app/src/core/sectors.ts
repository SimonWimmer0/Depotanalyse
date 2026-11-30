/** Branchenbezeichnungen der Anbieter (deutsch/englisch) auf einheitliche deutsche Namen bringen */
const RULES: [RegExp, string][] = [
  [/cash|deriv|liquid|money market|geldmarkt|futures|fx/i, "Liquidität/Derivate"],
  [/^it$|information|informationstechn|technolog/i, "Informationstechnologie"],
  [/financ|finanz/i, "Finanzen"],
  [/health|gesundheit/i, "Gesundheitswesen"],
  [/industr/i, "Industrie"],
  [/staples|nichtzykl|nicht-zykl|nicht zykl|basiskonsum/i, "Basiskonsumgüter"],
  [/discretionary|zykl|konsum|nicht-basis/i, "Zyklische Konsumgüter"],
  [/communic|kommunik|telekom|telecom/i, "Kommunikation"],
  [/energ/i, "Energie"],
  [/material|grundstoff|rohstoff/i, "Grundstoffe"],
  [/utilit|versorg/i, "Versorger"],
  [/real estate|immobil/i, "Immobilien"]
];
export function normalizeSector(s: string | undefined): string | undefined {
  const t = (s ?? "").trim();
  if (!t || t === "-" || /^other|^sonstig/i.test(t)) return undefined;
  for (const [re, name] of RULES) if (re.test(t)) return name;
  return t;
}
