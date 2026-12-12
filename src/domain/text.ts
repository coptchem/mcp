// Czech and English wording for tool output. Jan uses the server in the field in Czech, so Czech
// is the default; English exists so the code is reusable by others. No dashes in any string.
// Sentences the Flatter engine itself writes (warnings, reliability reasons) are Czech in both
// languages: they are passed through as data, not translated.
import type {
  AreaBand,
  Category,
  DispositionStep,
  GeoLevel,
  ReliabilityBand,
  Transaction,
} from "../flatter/types.js";

export const LANGUAGES = ["cs", "en"] as const;
export type Language = (typeof LANGUAGES)[number];

const TRANSACTION_LABEL: Record<Language, Record<Transaction, string>> = {
  cs: { prodej: "prodej", pronajem: "pronájem" },
  en: { prodej: "sale", pronajem: "rent" },
};

const CATEGORY_LABEL: Record<Language, Record<Category, string>> = {
  cs: { byt: "byt", dum: "dům", pozemek: "pozemek", komercni: "komerční", garaz: "garáž" },
  en: { byt: "flat", dum: "house", pozemek: "land", komercni: "commercial", garaz: "garage" },
};

const GEO_LEVEL_LABEL: Record<Language, Record<GeoLevel, string>> = {
  cs: {
    gps3: "okruh 3 km od adresy",
    obec: "obec",
    gps8: "okruh 8 km od adresy",
    okres: "okres",
    gps20: "okruh 20 km od adresy",
    kraj: "kraj",
    cr: "celá ČR",
  },
  en: {
    gps3: "3 km around the address",
    obec: "municipality",
    gps8: "8 km around the address",
    okres: "district",
    gps20: "20 km around the address",
    kraj: "region",
    cr: "whole country",
  },
};

const DISPOSITION_STEP_LABEL: Record<Language, Record<DispositionStep, string>> = {
  cs: {
    presna: "přesná dispozice",
    skupina: "podobné dispozice",
    bez: "bez rozlišení dispozice",
    nezadana: "",
  },
  en: {
    presna: "exact disposition",
    skupina: "similar dispositions",
    bez: "all dispositions",
    nezadana: "",
  },
};

const AREA_BAND_LABEL: Record<Language, Record<AreaBand, string>> = {
  cs: { pas_65_135: "plocha ±35 %", pas_30_300: "plocha 0,3 až 3 násobek", bez: "" },
  en: { pas_65_135: "area within 35 %", pas_30_300: "area 0.3 to 3 times", bez: "" },
};

const RELIABILITY_LABEL: Record<Language, Record<ReliabilityBand, string>> = {
  cs: { vysoka: "vysoká", stredni: "střední", nizka: "nízká" },
  en: { vysoka: "high", stredni: "medium", nizka: "low" },
};

export const t = {
  transaction: (lang: Language, v: Transaction) => TRANSACTION_LABEL[lang][v],
  category: (lang: Language, v: Category) => CATEGORY_LABEL[lang][v],
  geoLevel: (lang: Language, v: GeoLevel) => GEO_LEVEL_LABEL[lang][v],
  dispositionStep: (lang: Language, v: DispositionStep) => DISPOSITION_STEP_LABEL[lang][v],
  areaBand: (lang: Language, v: AreaBand) => AREA_BAND_LABEL[lang][v],
  reliability: (lang: Language, v: ReliabilityBand) => RELIABILITY_LABEL[lang][v],
};

/** Formats CZK with thin spaces as thousands separators, "7 236 000 Kč" / "CZK 7,236,000". */
export function formatKc(value: number, lang: Language): string {
  if (lang === "cs") return `${new Intl.NumberFormat("cs-CZ").format(value)} Kč`;
  return `CZK ${new Intl.NumberFormat("en-GB").format(value)}`;
}

/** "183 700 Kč/m2" / "183,700 CZK/m2". */
export function formatPerM2(value: number, lang: Language): string {
  const locale = lang === "cs" ? "cs-CZ" : "en-GB";
  return `${new Intl.NumberFormat(locale).format(value)} ${MESSAGES[lang].perM2}`;
}

export function formatRange(low: number, high: number, lang: Language): string {
  const joiner = lang === "cs" ? "až" : "to";
  return `${formatKc(low, lang)} ${joiner} ${formatKc(high, lang)}`;
}

export const MESSAGES = {
  cs: {
    estimateTitle: "Odhad ceny",
    location: "Lokalita",
    estimate: "Odhad",
    range: "rozpětí",
    perM2: "Kč/m2",
    asking: "Nabídková cena",
    reliability: "Spolehlivost",
    comparables: "Srovnatelné",
    comparablesCount: (used: number, active: number, withdrawn: number) =>
      `${String(used)} inzerátů (${String(active)} aktivních, ${String(withdrawn)} stažených)`,
    trimmed: (n: number) => `${String(n)} extrémů vyřazeno`,
    methodTotalPrice: "odhad z celkových cen srovnatelných",
    caveats: "Upozornění",
    noEstimate:
      "Flatter nemá pro tuto lokalitu a typ nemovitosti dostatek srovnatelných inzerátů, odhad proto neuvádím. Zkus širší lokalitu nebo jiný typ.",
    apiUnavailable: "Flatter API teď neodpovídá, odhad není k dispozici. Zkus to prosím za chvíli.",
    apiRejected: (detail: string) => `Flatter API zadání odmítlo: ${detail}`,
    unsupportedLink:
      "Odkaz se nepodařilo přečíst. Podporované jsou odkazy Google Maps včetně krátkých maps.app.goo.gl.",
    notFound: "Adresu se nepodařilo najít. Zkus ji upřesnit (ulice, číslo, obec).",
    outsideCoverage: "Bod leží mimo pokrytá data (Česká republika).",
    flatRequiresDisposition: "U bytu je potřeba zadat dispozici (např. 2+kk).",
    dispositionNotForCategory:
      "Zadaná dispozice k tomuto typu nemovitosti nepatří. Byt: 1+kk až 6+1, atyp, pokoj. Dům: rodinny, chata-chalupa, ostatni. Pozemek: stavebni, zahrada, louka, les, pole, komercni, ostatni. Komerční a garáž: bez dispozice.",
    caveatSource:
      "Odhad vychází z nabídkových cen inzerátů na Flatter.cz za posledních 12 měsíců (živých i stažených) a z nich odvozené obvyklé realizační ceny, ne z evidovaných prodejů.",
    caveatFallbackLevel: (level: string) =>
      `Pro nejbližší okolí adresy nebylo dost dat, srovnatelné pochází z úrovně: ${level}.`,
    caveatSimilarDispositions:
      "Pro zadanou dispozici nebylo dost dat, použity podobné dispozice (např. 2+kk a 2+1).",
    caveatNoDisposition:
      "Pro zadanou dispozici nebylo dost dat, srovnáváno bez rozlišení dispozice.",
    caveatHouseNoSubtype:
      "Typ domu nebyl zadán, srovnatelné zahrnují rodinné domy, chaty i ostatní objekty dohromady. Pro přesnější odhad zadej rodinny, chata-chalupa nebo ostatni.",
    caveatHouseArea:
      "U domů je plocha užitná (podlahová), ne plocha pozemku; inzeráty s plochou pozemku místo užitné engine vyřazuje.",
    caveatAttributes: (names: string) =>
      `Tyto údaje odhad nezohledňuje (data je neobsahují): ${names}.`,
    resolvedTitle: "Lokalita",
    coordinates: "Souřadnice",
    municipality: "Obec",
    district: "Okres",
    region: "Kraj",
    pragueDistrict: "Městská část",
  },
  en: {
    estimateTitle: "Price estimate",
    location: "Location",
    estimate: "Estimate",
    range: "range",
    perM2: "CZK/m2",
    asking: "Asking price",
    reliability: "Reliability",
    comparables: "Comparables",
    comparablesCount: (used: number, active: number, withdrawn: number) =>
      `${String(used)} listings (${String(active)} live, ${String(withdrawn)} withdrawn)`,
    trimmed: (n: number) => `${String(n)} outliers removed`,
    methodTotalPrice: "estimate from total prices of the comparables",
    caveats: "Caveats",
    noEstimate:
      "Flatter has too few comparable listings for this location and property type, so no estimate is given. Try a wider location or another type.",
    apiUnavailable:
      "The Flatter API is not responding, no estimate is available. Please try again shortly.",
    apiRejected: (detail: string) => `The Flatter API rejected the input: ${detail}`,
    unsupportedLink:
      "The link could not be read. Google Maps links are supported, including short maps.app.goo.gl links.",
    notFound: "The address was not found. Add more detail (street, number, municipality).",
    outsideCoverage: "The point is outside the covered data (Czech Republic).",
    flatRequiresDisposition: "A flat needs a disposition (for example 2+kk).",
    dispositionNotForCategory:
      "The disposition does not belong to this property type. Flat: 1+kk to 6+1, atyp, pokoj. House: rodinny, chata-chalupa, ostatni. Land: stavebni, zahrada, louka, les, pole, komercni, ostatni. Commercial and garage: none.",
    caveatSource:
      "The estimate is based on asking prices of Flatter.cz listings from the last 12 months (live and withdrawn) and the usual realized price derived from them, not on recorded sales.",
    caveatFallbackLevel: (level: string) =>
      `Not enough data close to the address, comparables come from the level: ${level}.`,
    caveatSimilarDispositions:
      "Not enough data for the requested disposition, similar dispositions were used (for example 2+kk and 2+1).",
    caveatNoDisposition:
      "Not enough data for the requested disposition, compared across all dispositions.",
    caveatHouseNoSubtype:
      "No house type given, the comparables mix family houses, cottages and other buildings. Pass rodinny, chata-chalupa or ostatni for a sharper estimate.",
    caveatHouseArea:
      "For houses the area is the floor area, not the plot; listings carrying the plot area instead are excluded by the engine.",
    caveatAttributes: (names: string) =>
      `These attributes are not reflected in the estimate (the data does not contain them): ${names}.`,
    resolvedTitle: "Location",
    coordinates: "Coordinates",
    municipality: "Municipality",
    district: "District",
    region: "Region",
    pragueDistrict: "City part",
  },
} satisfies Record<Language, unknown>;
