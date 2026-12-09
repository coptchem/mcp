import type { AdminLocation } from "../flatter/types.js";

/** A point on the map with the administrative names Flatter's price cells are keyed by. */
export interface ResolvedLocation {
  lat: number;
  lon: number;
  /** Human readable label, for example "Korunní 1200/12, Praha 2, Vinohrady". */
  label: string;
  admin: AdminLocation;
}

export interface Geocoder {
  /** Free-text address to location. Null when nothing matches. */
  geocode(query: string): Promise<ResolvedLocation | null>;
  /** Coordinates to administrative names. Null when the point is outside covered territory. */
  reverse(lat: number, lon: number): Promise<ResolvedLocation | null>;
}
