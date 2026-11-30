/* Stammdaten: Regionen, Branchen, Index-Profile und bekannte Wertpapiere.
   Alle Aufteilungen sind gerundete Näherungswerte. */
(function () {
  const REGIONS = ["Nordamerika", "Europa", "Japan", "Asien-Pazifik", "Schwellenländer", "Sonstige", "Nicht zuordenbar"];
  const SECTORS = [
    "Informationstechnologie", "Finanzen", "Gesundheit", "Zyklischer Konsum", "Industrie",
    "Kommunikation", "Basiskonsum", "Energie", "Grundstoffe", "Versorger", "Immobilien",
    "Anleihen", "Rohstoffe", "Krypto", "Liquidität", "Unbekannt"
  ];
  const TYPES = ["Aktie", "ETF", "Fonds", "Anleihe", "Rohstoff", "Krypto", "Liquidität"];

  // Anlageklasse je Art
  const CLASS_OF_TYPE = {
    Aktie: "Aktien", ETF: "Aktien", Fonds: "Aktien", Anleihe: "Anleihen",
    Rohstoff: "Rohstoffe", Krypto: "Krypto", "Liquidität": "Liquidität"
  };

  const S = (it, fin, hc, cd, ind, com, st, en, mat, ut, re) => ({
    "Informationstechnologie": it, "Finanzen": fin, "Gesundheit": hc, "Zyklischer Konsum": cd,
    "Industrie": ind, "Kommunikation": com, "Basiskonsum": st, "Energie": en,
    "Grundstoffe": mat, "Versorger": ut, "Immobilien": re
  });

  // Index-Profile: Region, Branche, Anlageklasse
  const PROFILES = {
    world: { label: "MSCI World", cls: "Aktien",
      regions: { "Nordamerika": 74, "Europa": 15, "Japan": 5.5, "Asien-Pazifik": 3, "Sonstige": 2.5 },
      sectors: S(26, 16, 10, 10, 11, 8.5, 6, 3.5, 3.5, 2.8, 2.2) },
    allworld: { label: "FTSE All-World / MSCI ACWI", cls: "Aktien",
      regions: { "Nordamerika": 63, "Europa": 14, "Japan": 6, "Asien-Pazifik": 3, "Schwellenländer": 12, "Sonstige": 2 },
      sectors: S(25, 17, 9.5, 10.5, 11, 8.5, 5.5, 4, 3.5, 3, 2.5) },
    em: { label: "Schwellenländer", cls: "Aktien",
      regions: { "Schwellenländer": 100 },
      sectors: S(24, 22, 3.5, 13, 7, 10, 5, 4.5, 6, 3, 2) },
    sp500: { label: "S&P 500", cls: "Aktien",
      regions: { "Nordamerika": 100 },
      sectors: S(33, 13, 10, 10.5, 8, 10, 5.5, 3, 2, 2.5, 2) },
    usa: { label: "USA", cls: "Aktien",
      regions: { "Nordamerika": 100 },
      sectors: S(31, 13, 10, 10.5, 9, 9.5, 5.5, 3.5, 2.5, 2.5, 2.5) },
    nasdaq: { label: "Nasdaq-100", cls: "Aktien",
      regions: { "Nordamerika": 97, "Sonstige": 3 },
      sectors: S(50, 0, 6, 18, 4, 16, 5, 0, 0, 1, 0) },
    europe: { label: "Europa", cls: "Aktien",
      regions: { "Europa": 100 },
      sectors: S(8, 22, 14, 9, 18, 3.5, 9, 5, 6, 4.5, 1) },
    dax: { label: "DAX", cls: "Aktien",
      regions: { "Europa": 100 },
      sectors: S(15, 20, 7, 12, 26, 6, 2, 0, 6, 5, 1) },
    atx: { label: "ATX", cls: "Aktien",
      regions: { "Europa": 100 },
      sectors: S(1, 45, 0, 1, 14, 5, 0, 14, 12, 7, 1) },
    japan: { label: "Japan", cls: "Aktien",
      regions: { "Japan": 100 },
      sectors: S(13, 15, 7, 18, 23, 8, 5, 1, 5, 1.5, 3) },
    pacific: { label: "Pazifik ex Japan", cls: "Aktien",
      regions: { "Asien-Pazifik": 100 },
      sectors: S(1, 40, 7, 6, 10, 4, 4, 3, 14, 3, 8) },
    china: { label: "China", cls: "Aktien",
      regions: { "Schwellenländer": 100 },
      sectors: S(9, 17, 4, 30, 6, 21, 4, 3, 3, 2, 1) },
    india: { label: "Indien", cls: "Aktien",
      regions: { "Schwellenländer": 100 },
      sectors: S(11, 28, 6, 13, 9, 4, 6, 9, 8, 4, 2) },
    tech: { label: "Technologie", cls: "Aktien",
      regions: { "Nordamerika": 85, "Europa": 5, "Japan": 3, "Schwellenländer": 7 },
      sectors: { "Informationstechnologie": 100 } },
    semis: { label: "Halbleiter", cls: "Aktien",
      regions: { "Nordamerika": 75, "Europa": 10, "Schwellenländer": 15 },
      sectors: { "Informationstechnologie": 100 } },
    health: { label: "Gesundheit", cls: "Aktien",
      regions: { "Nordamerika": 70, "Europa": 22, "Japan": 5, "Sonstige": 3 },
      sectors: { "Gesundheit": 100 } },
    cleanenergy: { label: "Saubere Energie", cls: "Aktien",
      regions: { "Nordamerika": 40, "Europa": 30, "Schwellenländer": 20, "Sonstige": 10 },
      sectors: { "Versorger": 55, "Informationstechnologie": 25, "Industrie": 20 } },
    dividend: { label: "Dividenden Welt", cls: "Aktien",
      regions: { "Nordamerika": 45, "Europa": 25, "Japan": 8, "Asien-Pazifik": 6, "Schwellenländer": 14, "Sonstige": 2 },
      sectors: S(9, 27, 11, 6, 10, 5, 11, 8, 5, 6, 2) },
    robotics: { label: "Automatisierung & Robotik", cls: "Aktien",
      regions: { "Nordamerika": 50, "Japan": 25, "Europa": 18, "Schwellenländer": 7 },
      sectors: { "Informationstechnologie": 55, "Industrie": 40, "Gesundheit": 5 } },
    defense: { label: "Verteidigung", cls: "Aktien",
      regions: { "Nordamerika": 55, "Europa": 40, "Sonstige": 5 },
      sectors: { "Industrie": 90, "Informationstechnologie": 10 } },
    reit: { label: "Immobilien (REITs)", cls: "Aktien",
      regions: { "Nordamerika": 65, "Europa": 12, "Japan": 10, "Asien-Pazifik": 10, "Sonstige": 3 },
      sectors: { "Immobilien": 100 } },
    bondEur: { label: "Euro-Anleihen", cls: "Anleihen",
      regions: { "Europa": 100 }, sectors: { "Anleihen": 100 } },
    bondGlobal: { label: "Globale Anleihen", cls: "Anleihen",
      regions: { "Nordamerika": 45, "Europa": 28, "Japan": 10, "Asien-Pazifik": 5, "Schwellenländer": 7, "Sonstige": 5 },
      sectors: { "Anleihen": 100 } },
    bondUs: { label: "US-Anleihen", cls: "Anleihen",
      regions: { "Nordamerika": 100 }, sectors: { "Anleihen": 100 } },
    bondEm: { label: "Schwellenländer-Anleihen", cls: "Anleihen",
      regions: { "Schwellenländer": 100 }, sectors: { "Anleihen": 100 } },
    moneymarket: { label: "Geldmarkt", cls: "Liquidität",
      regions: { "Nicht zuordenbar": 100 }, sectors: { "Liquidität": 100 } },
    gold: { label: "Gold", cls: "Rohstoffe",
      regions: { "Nicht zuordenbar": 100 }, sectors: { "Rohstoffe": 100 } },
    commodities: { label: "Rohstoffe", cls: "Rohstoffe",
      regions: { "Nicht zuordenbar": 100 }, sectors: { "Rohstoffe": 100 } },
    crypto: { label: "Krypto", cls: "Krypto",
      regions: { "Nicht zuordenbar": 100 }, sectors: { "Krypto": 100 } },
    cash: { label: "Liquidität", cls: "Liquidität",
      regions: { "Nicht zuordenbar": 100 }, sectors: { "Liquidität": 100 } }
  };

  // Bekannte ETFs / ETCs nach ISIN -> Profil
  const FUNDS = {
    IE00B4L5Y983: "world", LU0274208692: "world", IE00BJ0KDQ92: "world", IE00BFY0GT14: "world",
    IE00BKX55T58: "world", IE00BP3QZ601: "world", IE00BL25JP72: "world", IE00BYX2JD69: "world",
    LU1681043599: "world", IE00B0M62Q58: "world", IE000BI8OT95: "world", IE00BFNM3P36: "world",
    IE00BK5BQT80: "allworld", IE00B3RBWM25: "allworld", IE00B3YLTY66: "allworld", IE00B6R52259: "allworld",
    IE000716YHJ7: "allworld",
    IE00BKM4GZ66: "em", IE00B4L5YC18: "em", IE00B0M63177: "em", IE00B3VVMM84: "em", LU0292107645: "em",
    IE00BTJRMP35: "em",
    IE00B5BMR087: "sp500", IE00BFMXXD54: "sp500", IE00B3XXRP09: "sp500", IE00B6YX5C33: "sp500",
    LU0490618542: "sp500", IE000XZSV718: "sp500",
    IE00B53SZB19: "nasdaq", IE00BFZXGZ54: "nasdaq", IE0032077012: "nasdaq",
    IE00B4K48X80: "europe", IE00B945VV12: "europe", LU0908500753: "europe", IE00B1YZSC51: "europe",
    LU0274209237: "europe", DE0002635307: "europe",
    DE0005933931: "dax", LU0274211480: "dax",
    IE00B4L5YX21: "japan", IE00B95PGT31: "japan", LU0274209740: "japan",
    IE00B52MJY50: "pacific", IE00B9F5YL18: "pacific",
    IE00BJ5JPG56: "china", IE00BHZRR147: "india",
    IE00B3WJKG14: "tech", IE00BM67HT60: "tech", IE00BMC38736: "semis",
    IE00BM67HK77: "health", IE00BYZK4776: "health",
    IE00B1XNHC34: "cleanenergy", IE00B8GKDB10: "dividend", IE00B9CQXS71: "dividend",
    IE00BYZK4552: "robotics", IE000YYE6WK5: "defense", IE00B1FZS350: "reit",
    IE00B3F81R35: "bondEur", IE00B4WXJJ64: "bondEur", IE00BZ163G84: "bondEur", LU0290355717: "bondEur",
    IE00BDBRDM35: "bondGlobal", IE00BG47KH54: "bondGlobal", IE00B3DKXQ41: "bondEur",
    IE00B1FZS798: "bondUs", IE00B2NPKV68: "bondEm",
    LU0290358497: "moneymarket", LU1190417599: "moneymarket",
    DE000A0S9GB0: "gold", IE00B579F325: "gold", DE000EWG0LD1: "gold", IE00B4ND3602: "gold", JE00B1VS3770: "gold",
    IE00BDFL4P12: "commodities",
    DE000A27Z304: "crypto", GB00BLD4ZL17: "crypto", CH0454664001: "crypto"
  };

  // Bekannte Einzelaktien: ISIN -> [Branche, Region (optional, falls ISIN-Land irreführt)]
  const STOCKS = {
    US0378331005: ["Informationstechnologie"], US5949181045: ["Informationstechnologie"], US67066G1040: ["Informationstechnologie"],
    US0231351067: ["Zyklischer Konsum"], US02079K3059: ["Kommunikation"], US02079K1079: ["Kommunikation"],
    US30303M1027: ["Kommunikation"], US88160R1014: ["Zyklischer Konsum"], US0846707026: ["Finanzen"],
    US46625H1005: ["Finanzen"], US92826C8394: ["Finanzen"], US57636Q1040: ["Finanzen"],
    US4781601046: ["Gesundheit"], US5324571083: ["Gesundheit"], US91324P1021: ["Gesundheit"],
    US7427181091: ["Basiskonsum"], US1912161007: ["Basiskonsum"], US7134481081: ["Basiskonsum"],
    US5801351017: ["Zyklischer Konsum"], US9311421039: ["Basiskonsum"], US64110L1061: ["Kommunikation"],
    US0079031078: ["Informationstechnologie"], US11135F1012: ["Informationstechnologie"], US4581401001: ["Informationstechnologie"],
    US30231G1022: ["Energie"], US1667641005: ["Energie"], US7561091049: ["Immobilien"],
    US69608A1088: ["Informationstechnologie"], US2546871060: ["Kommunikation"], US6541061031: ["Zyklischer Konsum"],
    US7170811035: ["Gesundheit"], US00287Y1091: ["Gesundheit"], US22160K1051: ["Basiskonsum"],
    US4370761029: ["Zyklischer Konsum"], US68389X1054: ["Informationstechnologie"], US79466L3024: ["Informationstechnologie"],
    US00724F1012: ["Informationstechnologie"], US0970231058: ["Industrie"], US1491231015: ["Industrie"],
    US7475251036: ["Informationstechnologie"], US8835561023: ["Gesundheit"], US0605051046: ["Finanzen"],
    IE000S9YS762: ["Grundstoffe", "Nordamerika"], IE00B4BNMY34: ["Informationstechnologie", "Nordamerika"],
    IE00BTN1Y115: ["Gesundheit", "Nordamerika"],
    DE0007164600: ["Informationstechnologie"], DE0007236101: ["Industrie"], DE0008404005: ["Finanzen"],
    DE000BASF111: ["Grundstoffe"], DE000BAY0017: ["Gesundheit"], DE0005190003: ["Zyklischer Konsum"],
    DE0007100000: ["Zyklischer Konsum"], DE0007664039: ["Zyklischer Konsum"], DE0005557508: ["Kommunikation"],
    DE0005552004: ["Industrie"], DE0008430026: ["Finanzen"], DE0006231004: ["Informationstechnologie"],
    DE000A1EWWW0: ["Zyklischer Konsum"], DE0007030033: ["Industrie"], DE000ENER6Y0: ["Industrie"],
    DE0005140008: ["Finanzen"], DE000ENAG999: ["Versorger"], DE0007037129: ["Versorger"],
    DE0008402215: ["Finanzen"], DE0005785604: ["Gesundheit"], DE000A1ML7J1: ["Immobilien"],
    NL0000235190: ["Industrie"], NL0010273215: ["Informationstechnologie"], NL0011585146: ["Zyklischer Konsum"],
    FR0000121014: ["Zyklischer Konsum"], FR0000120271: ["Energie"], FR0000120321: ["Basiskonsum"],
    FR0000120578: ["Gesundheit"], FR0000131104: ["Finanzen"], FR0000121972: ["Industrie"],
    CH0038863350: ["Basiskonsum"], CH0012005267: ["Gesundheit"], CH0012032048: ["Gesundheit"],
    CH0244767585: ["Finanzen"], CH0210483332: ["Zyklischer Konsum"],
    DK0062498333: ["Gesundheit"], GB00BP6MXD84: ["Energie"], GB00B10RZP78: ["Basiskonsum"],
    GB0009895292: ["Gesundheit"], GB0007980591: ["Energie"], GB0005405286: ["Finanzen"],
    AT0000652011: ["Finanzen"], AT0000743059: ["Energie"], AT0000746409: ["Versorger"],
    AT0000937503: ["Grundstoffe"], AT0000606306: ["Finanzen"], AT0000730007: ["Industrie"],
    AT0000831706: ["Grundstoffe"], AT0000APOST4: ["Industrie"], AT0000720008: ["Kommunikation"],
    AT0000BAWAG2: ["Finanzen"], AT0000821103: ["Finanzen"], AT0000908504: ["Finanzen"],
    AT0000644505: ["Grundstoffe"], AT0000969985: ["Informationstechnologie"],
    AT0000641352: ["Immobilien"], AT0000785407: ["Industrie"],
    US8740391003: ["Informationstechnologie", "Schwellenländer"], US01609W1027: ["Zyklischer Konsum", "Schwellenländer"],
    US7960508882: ["Informationstechnologie", "Schwellenländer"], KYG875721634: ["Kommunikation", "Schwellenländer"],
    CNE100000296: ["Zyklischer Konsum", "Schwellenländer"], US7223041028: ["Zyklischer Konsum", "Schwellenländer"],
    JP3633400001: ["Zyklischer Konsum"], JP3435000009: ["Zyklischer Konsum"], JP3756600007: ["Kommunikation"]
  };

  const COUNTRY_REGION = {
    US: "Nordamerika", CA: "Nordamerika",
    DE: "Europa", AT: "Europa", FR: "Europa", NL: "Europa", CH: "Europa", GB: "Europa", IT: "Europa",
    ES: "Europa", SE: "Europa", DK: "Europa", FI: "Europa", NO: "Europa", BE: "Europa", IE: "Europa",
    LU: "Europa", PT: "Europa", PL: "Europa", CZ: "Europa", JE: "Europa", GG: "Europa",
    JP: "Japan", AU: "Asien-Pazifik", NZ: "Asien-Pazifik", HK: "Asien-Pazifik", SG: "Asien-Pazifik",
    CN: "Schwellenländer", TW: "Schwellenländer", IN: "Schwellenländer", BR: "Schwellenländer",
    KR: "Schwellenländer", ZA: "Schwellenländer", MX: "Schwellenländer", ID: "Schwellenländer",
    TH: "Schwellenländer", SA: "Schwellenländer", CL: "Schwellenländer", TR: "Schwellenländer",
    IL: "Sonstige", KY: "Sonstige", BM: "Sonstige"
  };

  // Schlüsselwörter im Namen -> Profil (Reihenfolge = Priorität)
  const NAME_RULES = [
    [/bitcoin|ethereum|krypto|crypto|solana|\bbtc\b|\beth\b/i, "crypto"],
    [/geldmarkt|money\s*market|overnight|\bestr\b|€str|tagesgeld|cash|verrechnungskonto|liquidit/i, "moneymarket"],
    [/gold/i, "gold"],
    [/rohstoff|commodit|silber|silver|platin/i, "commodities"],
    [/(emerging|schwellen|em\s*imi|msci\s*em\b).*(bond|anleihe)|(bond|anleihe).*(emerging|schwellen)/i, "bondEm"],
    [/(treasury|us\s*govt|\$\s*bond|usd.*bond)/i, "bondUs"],
    [/(euro|eur|eurozone|€).*(bond|anleihe|govt|gov\b|corp|rent)|(bond|anleihe|rent).*(euro|eur\b)/i, "bondEur"],
    [/bond|anleihe|aggregate|renten|govt|treasury|obligation/i, "bondGlobal"],
    [/all[\s-]*world|acwi|all\s*country|global\s*all\s*cap/i, "allworld"],
    [/emerging|schwellen|\bem\b|\bmsci\s*em/i, "em"],
    [/china/i, "china"], [/india|indien/i, "india"],
    [/nasdaq/i, "nasdaq"],
    [/s\s*&\s*p\s*500|s&p500|sp500|s\.?\s*p\.?\s*500/i, "sp500"],
    [/semiconductor|halbleiter/i, "semis"],
    [/information\s*tech|technology|tech\b|digital/i, "tech"],
    [/health|gesundheit|healthcare|biotech/i, "health"],
    [/clean\s*energy|renewable|erneuerbar|solar|wasserstoff|hydrogen/i, "cleanenergy"],
    [/dividend|dividende|high\s*yield|aristocrat/i, "dividend"],
    [/robot|automation/i, "robotics"],
    [/defen[cs]e|verteidigung|aerospace/i, "defense"],
    [/reit|real\s*estate|immobilien|property/i, "reit"],
    [/\bdax\b|germany|deutschland/i, "dax"],
    [/\batx\b|austria|österreich/i, "atx"],
    [/japan|nikkei|topix/i, "japan"],
    [/pacific|pazifik|asia\s*pac/i, "pacific"],
    [/europe|europa|stoxx|euro\s*stoxx|emu|eurozone/i, "europe"],
    [/\busa\b|\bus\b|america|amerika|russell/i, "usa"],
    [/world|welt|developed|global/i, "world"]
  ];

  const FUND_HINT = /\b(etf|etc|etn|ucits|fonds|fund|index|ishares|vanguard|xtrackers|amundi|spdr|lyxor|invesco|vaneck|wisdomtree|hanetf|l&g|ossiam|franklin|msci|ftse|stoxx|thes|dist|acc|ausschütt|thesaur)\b/i;

  const SECTOR_RULES = [
    [/bank|financ|versicher|insurance|assur|rück|reinsur|sparkasse/i, "Finanzen"],
    [/pharma|health|medic|bio|therap|gesund/i, "Gesundheit"],
    [/oil|öl|gas|energy|petrol|mineralöl/i, "Energie"],
    [/semi|software|micro|tech|digital|cloud|data|systems|electronics/i, "Informationstechnologie"],
    [/telecom|telekom|media|communic|netflix|entertain/i, "Kommunikation"],
    [/immobil|real estate|reit|property|wohnen|vonovia/i, "Immobilien"],
    [/utility|versorg|power|strom|energie ag|wasser/i, "Versorger"],
    [/auto|motor|luxury|retail|hotel|travel|reise/i, "Zyklischer Konsum"],
    [/food|nahrung|beverage|getränk|brau|consumer|super ?market/i, "Basiskonsum"],
    [/chemi|stahl|steel|metal|mining|bergbau|material|papier|zement|baustoff/i, "Grundstoffe"],
    [/industr|aero|airbus|machin|maschin|logist|post|bau|engineering|rail/i, "Industrie"]
  ];

  window.DEPOT_DATA = {
    REGIONS, SECTORS, TYPES, CLASS_OF_TYPE, PROFILES, FUNDS, STOCKS, COUNTRY_REGION,
    NAME_RULES, FUND_HINT, SECTOR_RULES,
    CLASSES: ["Aktien", "Anleihen", "Rohstoffe", "Krypto", "Liquidität"]
  };
})();
