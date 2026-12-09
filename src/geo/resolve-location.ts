import { expandShortMapsLink, looksLikeUrl, parseGoogleMapsLink } from "./maps-link.js";
import type { Geocoder, ResolvedLocation } from "./types.js";

export interface ResolveLocationDeps {
  geocoder: Geocoder;
  fetch?: typeof fetch;
}

export type ResolveLocationResult =
  | { ok: true; location: ResolvedLocation; source: "coordinates" | "address" }
  | { ok: false; reason: "unsupported_link" | "not_found" | "outside_coverage" };

/**
 * Turns an address or a Google Maps link into a ResolvedLocation. Links are parsed first; only
 * maps.app.goo.gl and goo.gl/maps short links are followed, with redirects capped.
 */
export async function resolveLocation(
  input: string,
  deps: ResolveLocationDeps,
): Promise<ResolveLocationResult> {
  const text = input.trim();

  if (looksLikeUrl(text)) {
    let parsed = parseGoogleMapsLink(text);
    if (parsed?.kind === "short") {
      parsed = await expandShortMapsLink(parsed.url, deps.fetch);
    }
    if (!parsed || parsed.kind === "short") return { ok: false, reason: "unsupported_link" };

    if (parsed.kind === "coordinates") {
      const location = await deps.geocoder.reverse(parsed.lat, parsed.lon);
      return location
        ? { ok: true, location, source: "coordinates" }
        : { ok: false, reason: "outside_coverage" };
    }
    return geocodeText(parsed.query, deps.geocoder);
  }

  return geocodeText(text, deps.geocoder);
}

async function geocodeText(query: string, geocoder: Geocoder): Promise<ResolveLocationResult> {
  const location = await geocoder.geocode(query);
  return location ? { ok: true, location, source: "address" } : { ok: false, reason: "not_found" };
}
