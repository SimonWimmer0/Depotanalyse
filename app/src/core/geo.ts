/** ISO-2 → [deutscher Name, Region] */
const C: Record<string, [string, string]> = {
  US: ["USA", "Nordamerika"], CA: ["Kanada", "Nordamerika"], MX: ["Mexiko", "Lateinamerika"], BR: ["Brasilien", "Lateinamerika"],
  CL: ["Chile", "Lateinamerika"], CO: ["Kolumbien", "Lateinamerika"], PE: ["Peru", "Lateinamerika"], AR: ["Argentinien", "Lateinamerika"],
  AT: ["Österreich", "Europa"], DE: ["Deutschland", "Europa"], CH: ["Schweiz", "Europa"], FR: ["Frankreich", "Europa"], IT: ["Italien", "Europa"],
  ES: ["Spanien", "Europa"], PT: ["Portugal", "Europa"], NL: ["Niederlande", "Europa"], BE: ["Belgien", "Europa"], LU: ["Luxemburg", "Europa"],
  IE: ["Irland", "Europa"], GB: ["Großbritannien", "Europa"], DK: ["Dänemark", "Europa"], SE: ["Schweden", "Europa"], NO: ["Norwegen", "Europa"],
  FI: ["Finnland", "Europa"], PL: ["Polen", "Europa"], CZ: ["Tschechien", "Europa"], HU: ["Ungarn", "Europa"], GR: ["Griechenland", "Europa"],
  RO: ["Rumänien", "Europa"], SI: ["Slowenien", "Europa"], SK: ["Slowakei", "Europa"], HR: ["Kroatien", "Europa"], JE: ["Jersey", "Europa"],
  GG: ["Guernsey", "Europa"], IM: ["Isle of Man", "Europa"], TR: ["Türkei", "Europa"], RU: ["Russland", "Europa"],
  JP: ["Japan", "Asien-Pazifik"], CN: ["China", "Asien-Pazifik"], HK: ["Hongkong", "Asien-Pazifik"], TW: ["Taiwan", "Asien-Pazifik"],
  KR: ["Südkorea", "Asien-Pazifik"], IN: ["Indien", "Asien-Pazifik"], SG: ["Singapur", "Asien-Pazifik"], AU: ["Australien", "Asien-Pazifik"],
  NZ: ["Neuseeland", "Asien-Pazifik"], ID: ["Indonesien", "Asien-Pazifik"], TH: ["Thailand", "Asien-Pazifik"], MY: ["Malaysia", "Asien-Pazifik"],
  PH: ["Philippinen", "Asien-Pazifik"], VN: ["Vietnam", "Asien-Pazifik"],
  ZA: ["Südafrika", "Afrika/Nahost"], SA: ["Saudi-Arabien", "Afrika/Nahost"], AE: ["Ver. Arab. Emirate", "Afrika/Nahost"], QA: ["Katar", "Afrika/Nahost"],
  KW: ["Kuwait", "Afrika/Nahost"], IL: ["Israel", "Afrika/Nahost"], EG: ["Ägypten", "Afrika/Nahost"],
  KY: ["Kaimaninseln", "Offshore"], BM: ["Bermuda", "Offshore"], VG: ["Brit. Jungferninseln", "Offshore"], CW: ["Curaçao", "Offshore"],
  PA: ["Panama", "Lateinamerika"], LR: ["Liberia", "Afrika/Nahost"],
  XS: ["International (XS)", "International"], EU: ["Europäische Union", "Europa"]
};

/** englische/deutsche Ländernamen aus Anbieterdateien → ISO-2 */
const NAMES: Record<string, string> = {};
for (const [code, [de]] of Object.entries(C)) NAMES[norm(de)] = code;
Object.assign(NAMES, {
  "united states": "US", "usa": "US", "vereinigte staaten": "US", "canada": "CA", "mexico": "MX", "brazil": "BR",
  "austria": "AT", "germany": "DE", "switzerland": "CH", "france": "FR", "italy": "IT", "spain": "ES", "netherlands": "NL",
  "belgium": "BE", "luxembourg": "LU", "ireland": "IE", "united kingdom": "GB", "vereinigtes konigreich": "GB", "grossbritannien": "GB",
  "denmark": "DK", "sweden": "SE", "norway": "NO", "finland": "FI", "poland": "PL", "czech republic": "CZ", "hungary": "HU",
  "greece": "GR", "japan": "JP", "china": "CN", "hong kong": "HK", "taiwan": "TW", "korea (south)": "KR", "korea": "KR",
  "south korea": "KR", "sudkorea": "KR", "india": "IN", "singapore": "SG", "australia": "AU", "new zealand": "NZ", "indonesia": "ID",
  "thailand": "TH", "malaysia": "MY", "philippines": "PH", "south africa": "ZA", "saudi arabia": "SA", "united arab emirates": "AE",
  "qatar": "QA", "kuwait": "KW", "israel": "IL", "turkey": "TR", "chile": "CL", "peru": "PE", "colombia": "CO", "portugal": "PT",
  "cayman islands": "KY", "bermuda": "BM", "jersey": "JE", "guernsey": "GG"
});

function norm(s: string) {
  return s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").trim();
}

export function countryCode(nameOrCode: string | undefined): string | undefined {
  if (!nameOrCode) return undefined;
  const t = nameOrCode.trim();
  if (/^[A-Z]{2}$/.test(t)) return t;
  return NAMES[norm(t)];
}
export const countryName = (code?: string) => (code ? C[code]?.[0] ?? code : "Nicht zugeordnet");
export const regionOf = (code?: string) => (code ? C[code]?.[1] ?? "Sonstige" : "Nicht zugeordnet");
