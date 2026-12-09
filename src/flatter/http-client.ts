import { z } from "zod";

import type { FlatterClient } from "./client.js";
import type { DataDisposition, PriceContext, PriceContextQuery } from "./types.js";
import { FLAT_DISPOSITIONS, LAND_DISPOSITIONS, LOCATION_LEVELS } from "./types.js";

export interface HttpFlatterClientOptions {
  /** Base URL of the Flatter API, from FLATTER_API_BASE_URL. Never hardcoded. */
  baseUrl: string;
  /** Service key from FLATTER_SERVICE_KEY, sent as a bearer token. */
  serviceKey: string;
  fetch?: typeof fetch;
  timeoutMs?: number;
}

/**
 * Response of GET /api/catalog/price-context in flatter-v2
 * (server/services/catalog/price-context.js, contract confirmed 2026-12-09).
 * `cells` is empty when no cell passes Flatter's minimum sample count.
 * `lowM2` / `highM2` are p25 / p75 in mode "quartile" or median +- bandPct % in mode "band".
 */
const cellSchema = z.object({
  disposition: z.enum([...FLAT_DISPOSITIONS, ...LAND_DISPOSITIONS]).nullable(),
  level: z.enum(LOCATION_LEVELS),
  geoId: z.string().min(1),
  samples: z.number().int().nonnegative(),
  medianM2: z.number().positive(),
  lowM2: z.number().positive(),
  highM2: z.number().positive(),
  medianKc: z.number().nullable(),
  lowKc: z.number().nullable(),
  highKc: z.number().nullable(),
});

export const priceContextResponseSchema = z.object({
  mode: z.enum(["quartile", "band"]).nullable(),
  bandPct: z.number().optional(),
  cells: z.array(cellSchema),
});

/**
 * Flatter keys the endpoint by filter subcategory ("2+kk"), not by the data disposition ("2").
 * Any subcategory that maps to the same data disposition gives the same cell, so one
 * representative per disposition is enough.
 */
const SUBCATEGORY_FOR_DISPOSITION: Record<DataDisposition, string> = {
  "1": "1+kk",
  "2": "2+kk",
  "3": "3+kk",
  "4": "4+kk",
  "5+": "5+kk",
  pokoj: "pokoj",
  stavebni: "stavebni",
  zahrada: "zahrada",
  louka: "louka",
  les: "les",
  pole: "pole",
  komercni: "komercni",
  ostatni: "ostatni",
};

export class HttpFlatterClient implements FlatterClient {
  private readonly fetchImpl: typeof fetch;
  private readonly timeoutMs: number;

  constructor(private readonly options: HttpFlatterClientOptions) {
    this.fetchImpl = options.fetch ?? fetch;
    this.timeoutMs = options.timeoutMs ?? 8000;
  }

  async getPriceContext(query: PriceContextQuery): Promise<PriceContext | null> {
    const url = new URL("catalog/price-context", ensureTrailingSlash(this.options.baseUrl));
    url.searchParams.set("type", query.transaction);
    url.searchParams.set("category", query.category);
    if (query.disposition) {
      url.searchParams.set("subcategory", SUBCATEGORY_FOR_DISPOSITION[query.disposition]);
    }
    // Flatter's cascade reads the Prague city part from `district` ("Praha 2") with city "Praha".
    url.searchParams.set("city", query.location.municipality);
    url.searchParams.set("district", query.location.pragueDistrict ?? query.location.district);
    url.searchParams.set("region", query.location.region);

    const response = await this.fetchImpl(url, {
      headers: {
        Authorization: `Bearer ${this.options.serviceKey}`,
        Accept: "application/json",
      },
      signal: AbortSignal.timeout(this.timeoutMs),
    });
    if (!response.ok) {
      // Never echo the URL: it would leak the private host into logs and tool output.
      throw new Error(`Flatter price-context request failed with HTTP ${String(response.status)}`);
    }
    const parsed = priceContextResponseSchema.safeParse(await response.json());
    if (!parsed.success) {
      throw new Error("Flatter price-context response has an unexpected shape");
    }
    // The endpoint returns one cell per requested disposition; we ask for at most one.
    const cell = parsed.data.cells[0];
    if (!cell || cell.samples === 0) return null;
    return {
      level: cell.level,
      levelName: cell.geoId,
      disposition: cell.disposition,
      samples: cell.samples,
      lowM2: cell.lowM2,
      medianM2: cell.medianM2,
      highM2: cell.highM2,
    };
  }
}

function ensureTrailingSlash(url: string): string {
  return url.endsWith("/") ? url : `${url}/`;
}
