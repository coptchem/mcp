// Domain types shared by the Flatter clients and the tools. They mirror the price_map_agg cells
// described in docs/brief.md, not the raw HTTP payloads (those are parsed in http-client.ts).

export const TRANSACTIONS = ["prodej", "pronajem"] as const;
export type Transaction = (typeof TRANSACTIONS)[number];

export const CATEGORIES = ["byt", "dum", "pozemek", "komercni", "garaz"] as const;
export type Category = (typeof CATEGORIES)[number];

/** Disposition values as they appear in Flatter's aggregated data. */
export const FLAT_DISPOSITIONS = ["1", "2", "3", "4", "5+", "pokoj"] as const;
export const LAND_DISPOSITIONS = [
  "stavebni",
  "zahrada",
  "louka",
  "les",
  "pole",
  "komercni",
  "ostatni",
] as const;
export type DataDisposition =
  (typeof FLAT_DISPOSITIONS)[number] | (typeof LAND_DISPOSITIONS)[number];

/** Geographic level of a price cell, from the most local to the widest. */
export const LOCATION_LEVELS = ["praha_cast", "obec", "okres", "kraj"] as const;
export type LocationLevel = (typeof LOCATION_LEVELS)[number];

/** Administrative names a geocoder resolves for a point. Prague parts are "Praha 1" to "Praha 22". */
export interface AdminLocation {
  pragueDistrict?: string;
  municipality: string;
  district: string;
  region: string;
}

export interface PriceContextQuery {
  transaction: Transaction;
  category: Category;
  disposition?: DataDisposition;
  location: AdminLocation;
}

/** One usable price cell as returned by Flatter's price-context cascade. */
export interface PriceContext {
  level: LocationLevel;
  /** Name of the area the cell covers, for example "Praha 2" or "Brno". */
  levelName: string;
  /** Disposition of the cell, null when the cascade fell back to the cell without disposition. */
  disposition: DataDisposition | null;
  samples: number;
  /** CZK per m2, p25 / median / p75 of the cell. */
  lowM2: number;
  medianM2: number;
  highM2: number;
}
