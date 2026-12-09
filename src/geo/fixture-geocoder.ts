import type { Geocoder, ResolvedLocation } from "./types.js";

/** One recorded geocoding answer. See fixtures/locations.json. */
export interface FixtureLocation extends ResolvedLocation {
  /** Address strings (lower-cased, trimmed) that resolve to this location. */
  queries: string[];
}

/**
 * Deterministic geocoder for tests and offline development. Text queries match case-insensitively
 * on the recorded strings; reverse geocoding picks the nearest recorded point within ~2 km.
 */
export class FixtureGeocoder implements Geocoder {
  constructor(private readonly locations: readonly FixtureLocation[]) {}

  geocode(query: string): Promise<ResolvedLocation | null> {
    const needle = query.trim().toLowerCase();
    const hit = this.locations.find((l) => l.queries.some((q) => q.toLowerCase() === needle));
    return Promise.resolve(hit ? strip(hit) : null);
  }

  reverse(lat: number, lon: number): Promise<ResolvedLocation | null> {
    let best: FixtureLocation | undefined;
    let bestDistance = Number.POSITIVE_INFINITY;
    for (const l of this.locations) {
      const d = haversineMeters(lat, lon, l.lat, l.lon);
      if (d < bestDistance) {
        best = l;
        bestDistance = d;
      }
    }
    return Promise.resolve(best && bestDistance <= 2000 ? strip(best) : null);
  }
}

function strip(l: FixtureLocation): ResolvedLocation {
  return { lat: l.lat, lon: l.lon, label: l.label, admin: l.admin };
}

/** Great-circle distance in metres. Also used later by nearby_listings for sorting. */
export function haversineMeters(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const r = 6371000;
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
  return 2 * r * Math.asin(Math.sqrt(a));
}
