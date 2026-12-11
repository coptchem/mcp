// Czech and English wording for tool output. Jan uses the server in the field in Czech, so Czech
// is the default; English exists so the code is reusable by others. No dashes in any string.
import type { Category, LocationLevel, Transaction } from "../flatter/types.js";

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

const LEVEL_LABEL: Record<Language, Record<LocationLevel, string>> = {
  cs: { praha_cast: "městská část Prahy", obec: "obec", okres: "okres", kraj: "kraj" },
  en: { praha_cast: "Prague city part", obec: "municipality", okres: "district", kraj: "region" },
};

export const t = {
  transaction: (lang: Language, v: Transaction) => TRANSACTION_LABEL[lang][v],
  category: (lang: Language, v: Category) => CATEGORY_LABEL[lang][v],
  level: (lang: Language, v: LocationLevel) => LEVEL_LABEL[lang][v],
};

/** Formats CZK with thin spaces as thousands separators, "7 236 000 Kč" / "CZK 7,236,000". */
export function formatKc(value: number, lang: Language): string {
  if (lang === "cs") return `${new Intl.NumberFormat("cs-CZ").format(value)} Kč`;
  return `CZK ${new Intl.NumberFormat("en-GB").format(value)}`;
}

export function formatRange(low: number, high: number, lang: Language): string {
  const joiner = lang === "cs" ? "až" : "to";
  return `${formatKc(low, lang)} ${joiner} ${formatKc(high, lang)}`;
}

export const MESSAGES = {
  cs: {
    estimateTitle: "Odhad ceny",
    location: "Lokalita",
    cellUsed: "Použitá data",
    samples: (n: number) => `${String(n)} inzerátů`,
    withDisposition: (d: string) => `dispozice ${d}`,
    withoutDisposition: "bez rozlišení dispozice",
    pricePerM2: "Cena za m2",
    median: "medián",
    estimate: "Odhad",
    caveats: "Upozornění",
    noCell:
      "Flatter nemá pro tuto lokalitu a typ nemovitosti dostatek dat, odhad proto neuvádím. Zkus širší lokalitu nebo jiný typ.",
    unsupportedLink:
      "Odkaz se nepodařilo přečíst. Podporované jsou odkazy Google Maps včetně krátkých maps.app.goo.gl.",
    notFound: "Adresu se nepodařilo najít. Zkus ji upřesnit (ulice, číslo, obec).",
    outsideCoverage: "Bod leží mimo pokrytá data (Česká republika).",
    flatRequiresDisposition: "U bytu je potřeba zadat dispozici (např. 2+kk).",
    dispositionNotForCategory: "Dispozice se pro tento typ nemovitosti nepoužívá, vynech ji.",
    caveatListingPrices:
      "Pásmo vychází z nabídkových cen inzerátů na Flatter.cz, ne z realizovaných prodejů.",
    caveatFallbackLevel: (level: string) =>
      `Pro přesnější lokalitu nebylo dost dat, použita úroveň: ${level}.`,
    caveatNoDisposition:
      "Data pro zadanou dispozici nebyla k dispozici, použita cena bez dispozice.",
    caveatHouseArea:
      "U domů je cena za m2 z užitné plochy (inzeráty s plochou pozemku místo užitné jsou vyřazeny); pásmo zahrnuje rodinné domy, chaty i ostatní objekty dohromady.",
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
    cellUsed: "Data used",
    samples: (n: number) => `${String(n)} listings`,
    withDisposition: (d: string) => `disposition ${d}`,
    withoutDisposition: "all dispositions",
    pricePerM2: "Price per m2",
    median: "median",
    estimate: "Estimate",
    caveats: "Caveats",
    noCell:
      "Flatter has no usable data for this location and property type, so no estimate is given. Try a wider location or another type.",
    unsupportedLink:
      "The link could not be read. Google Maps links are supported, including short maps.app.goo.gl links.",
    notFound: "The address was not found. Add more detail (street, number, municipality).",
    outsideCoverage: "The point is outside the covered data (Czech Republic).",
    flatRequiresDisposition: "A flat needs a disposition (for example 2+kk).",
    dispositionNotForCategory: "Disposition does not apply to this property type, leave it out.",
    caveatListingPrices:
      "The band is based on asking prices of listings on Flatter.cz, not on realized sales.",
    caveatFallbackLevel: (level: string) =>
      `Not enough data for the exact location, level used: ${level}.`,
    caveatNoDisposition:
      "No data for the requested disposition, the price without disposition was used.",
    caveatHouseArea:
      "For houses CZK per m2 is based on floor area (listings carrying plot area instead are excluded); the band mixes family houses, cottages and other buildings.",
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
