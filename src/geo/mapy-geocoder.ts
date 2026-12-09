import { z } from "zod";

import type { AdminLocation } from "../flatter/types.js";
import type { Geocoder, ResolvedLocation } from "./types.js";

export interface MapyGeocoderOptions {
  apiKey: string;
  /** Public API, default https://api.mapy.cz. Overridable for tests. */
  baseUrl?: string;
  fetch?: typeof fetch;
  timeoutMs?: number;
}

/**
 * Subset of the Mapy.cz REST API v1 geocode / rgeocode response we rely on.
 * TODO(verify): the regionalStructure types below are from the public docs and need to be checked
 * against a recorded real response, especially how Prague city districts ("Praha 2") appear.
 */
const mapyItemSchema = z.object({
  name: z.string(),
  label: z.string(),
  position: z.object({ lon: z.number(), lat: z.number() }),
  regionalStructure: z.array(z.object({ name: z.string(), type: z.string() })),
});
const mapyResponseSchema = z.object({ items: z.array(mapyItemSchema) });
export type MapyItem = z.infer<typeof mapyItemSchema>;

/** Mapy.cz geocoder. Czech addresses only (the price data covers the Czech Republic). */
export class MapyGeocoder implements Geocoder {
  private readonly baseUrl: string;
  private readonly fetchImpl: typeof fetch;
  private readonly timeoutMs: number;

  constructor(private readonly options: MapyGeocoderOptions) {
    this.baseUrl = options.baseUrl ?? "https://api.mapy.cz";
    this.fetchImpl = options.fetch ?? fetch;
    this.timeoutMs = options.timeoutMs ?? 8000;
  }

  async geocode(query: string): Promise<ResolvedLocation | null> {
    const url = new URL("/v1/geocode", this.baseUrl);
    url.searchParams.set("query", query);
    url.searchParams.set("lang", "cs");
    url.searchParams.set("limit", "1");
    url.searchParams.set("locality", "cz");
    return this.request(url);
  }

  async reverse(lat: number, lon: number): Promise<ResolvedLocation | null> {
    const url = new URL("/v1/rgeocode", this.baseUrl);
    url.searchParams.set("lat", String(lat));
    url.searchParams.set("lon", String(lon));
    url.searchParams.set("lang", "cs");
    return this.request(url);
  }

  private async request(url: URL): Promise<ResolvedLocation | null> {
    url.searchParams.set("apikey", this.options.apiKey);
    const response = await this.fetchImpl(url, {
      headers: { Accept: "application/json" },
      signal: AbortSignal.timeout(this.timeoutMs),
    });
    if (!response.ok) {
      throw new Error(`Mapy.cz request failed with HTTP ${String(response.status)}`);
    }
    const parsed = mapyResponseSchema.safeParse(await response.json());
    if (!parsed.success) throw new Error("Mapy.cz response has an unexpected shape");
    const item = parsed.data.items[0];
    return item ? mapyItemToLocation(item) : null;
  }
}

/** Exported for tests with recorded responses. Returns null when the item is outside Czechia. */
export function mapyItemToLocation(item: MapyItem): ResolvedLocation | null {
  const admin = adminFromRegionalStructure(item.regionalStructure);
  if (!admin) return null;
  return { lat: item.position.lat, lon: item.position.lon, label: item.label, admin };
}

function adminFromRegionalStructure(
  structure: readonly { name: string; type: string }[],
): AdminLocation | null {
  const country = structure.find((s) => s.type === "regional.country");
  if (country && !/^(česko|czechia|czech republic)$/i.test(country.name)) return null;

  const municipality = structure.find((s) => s.type === "regional.municipality")?.name;
  const regions = structure.filter((s) => s.type === "regional.region").map((s) => s.name);
  const district = regions.find((r) => /^okres /i.test(r))?.replace(/^okres /i, "");
  const region = regions.find((r) => !/^okres /i.test(r));
  if (!municipality || !region) return null;

  const pragueDistrict = structure
    .filter((s) => s.type === "regional.municipality_part")
    .map((s) => s.name)
    .find((n) => /^Praha \d{1,2}$/.test(n));

  const admin: AdminLocation = {
    municipality,
    district: district ?? municipality,
    region,
  };
  if (pragueDistrict) admin.pragueDistrict = pragueDistrict;
  return admin;
}
