// Domain types shared by the Flatter clients and the tools. They mirror the result of the Flatter
// valuation API (POST /oceneni, the market valuation engine of the Flatter backend), not the raw
// HTTP payload (that is parsed and validated in parse.ts).

export const TRANSACTIONS = ["prodej", "pronajem"] as const;
export type Transaction = (typeof TRANSACTIONS)[number];

export const CATEGORIES = ["byt", "dum", "pozemek", "komercni", "garaz"] as const;
export type Category = (typeof CATEGORIES)[number];

/**
 * Where the engine found enough comparables, from the most local to the widest. The engine walks
 * them in this order: a 3 km circle around the point, the municipality, 8 km, the district, 20 km,
 * the region, and the whole country only when explicitly allowed (this server never allows it).
 */
export const GEO_LEVELS = ["gps3", "obec", "gps8", "okres", "gps20", "kraj", "cr"] as const;
export type GeoLevel = (typeof GEO_LEVELS)[number];

/** How far the engine had to relax the disposition to find comparables. */
export const DISPOSITION_STEPS = ["presna", "skupina", "bez", "nezadana"] as const;
export type DispositionStep = (typeof DISPOSITION_STEPS)[number];

/** Area filter the engine applied: plus or minus 35 %, 0.3 to 3 times (non-building land), none. */
export const AREA_BANDS = ["pas_65_135", "pas_30_300", "bez"] as const;
export type AreaBand = (typeof AREA_BANDS)[number];

export const RELIABILITY_BANDS = ["vysoka", "stredni", "nizka"] as const;
export type ReliabilityBand = (typeof RELIABILITY_BANDS)[number];

/** Administrative names a geocoder resolves for a point. Prague parts are "Praha 1" to "Praha 22". */
export interface AdminLocation {
  pragueDistrict?: string;
  municipality: string;
  district: string;
  region: string;
}

export interface ValuationQuery {
  transaction: Transaction;
  category: Category;
  /**
   * Subcategory as stored in Flatter's data: flats "1+kk" to "5+1", "6-a-vice", "atyp", "pokoj";
   * houses "rodinny", "chata-chalupa", "ostatni"; land "stavebni", "zahrada", "louka", "les",
   * "pole", "komercni", "ostatni". Undefined = compare across the whole category.
   */
  disposition?: string;
  location: AdminLocation;
  /** Coordinates of the point. With them the engine starts from a 3 km circle around the address. */
  gps?: { lat: number; lon: number };
  /** Usable floor area for flats and houses, plot area for land, in m2. */
  areaM2: number;
}

export interface ValuationEstimate {
  /** Estimated realized price in CZK (asking prices corrected by the engine's calibrated discount). */
  priceKc: number;
  /** Estimated asking price in CZK, null when the engine could not derive it. */
  askingPriceKc: number | null;
  /** Interquartile band of the estimate in CZK, null when the engine had no spread to report. */
  lowKc: number | null;
  highKc: number | null;
  pricePerM2Kc: number | null;
  askingPricePerM2Kc: number | null;
  /** per_m2 = CZK per m2 times the area; total_price = median of total prices of the comparables. */
  method: "per_m2" | "total_price";
  reliability: {
    /** 0 to 100, heuristic score of the engine. */
    score: number;
    band: ReliabilityBand;
    /** Forecast standard deviation proxy, null when not computed. */
    fsd: number | null;
    /** Reasons the engine gives for a lower score, in Czech, as it wrote them. */
    reasons: string[];
  };
}

export interface ValuationComparables {
  /** Comparables used after trimming outliers. */
  used: number;
  /** Outliers removed by the engine's MAD rule. */
  trimmed: number;
  /** Live listings among the used comparables. */
  active: number;
  /** Listings withdrawn within the engine's time window (closest proxy of a realized price). */
  withdrawn: number;
  /** Median days the withdrawn listings were on the market, null when unknown. */
  medianDaysListed: number | null;
}

/** Parsed and validated result of one valuation. `estimate` is null when the data is too thin. */
export interface Valuation {
  estimate: ValuationEstimate | null;
  comparables: ValuationComparables;
  search: {
    geoLevel: GeoLevel;
    dispositionStep: DispositionStep;
    areaBand: AreaBand;
  };
  /** Warnings of the engine, in Czech, as it wrote them (dashes replaced by commas). */
  warnings: string[];
}
