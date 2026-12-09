import { z } from "zod";

import type { FlatterClient } from "./client.js";
import type { PriceContext, PriceContextQuery } from "./types.js";
import { LOCATION_LEVELS, FLAT_DISPOSITIONS, LAND_DISPOSITIONS } from "./types.js";

export interface HttpFlatterClientOptions {
  /** Base URL of the Flatter API, from FLATTER_API_BASE_URL. Never hardcoded. */
  baseUrl: string;
  /** Service key from FLATTER_SERVICE_KEY, sent as a bearer token. */
  serviceKey: string;
  fetch?: typeof fetch;
  timeoutMs?: number;
}

/**
 * Shape of GET /api/catalog/price-context as described in docs/brief.md. The endpoint returns
 * nothing usable (null fields or 404) when no cell passes the minimum sample count.
 * TODO(flatter-v2): confirm field and query parameter names once the service-key route exists.
 */
const priceContextResponseSchema = z.object({
  lowM2: z.number().positive(),
  medianM2: z.number().positive(),
  highM2: z.number().positive(),
  samples: z.number().int().nonnegative(),
  level: z.enum(LOCATION_LEVELS),
  levelName: z.string().min(1),
  disposition: z
    .enum([...FLAT_DISPOSITIONS, ...LAND_DISPOSITIONS])
    .nullable()
    .default(null),
});

export class HttpFlatterClient implements FlatterClient {
  private readonly fetchImpl: typeof fetch;
  private readonly timeoutMs: number;

  constructor(private readonly options: HttpFlatterClientOptions) {
    this.fetchImpl = options.fetch ?? fetch;
    this.timeoutMs = options.timeoutMs ?? 8000;
  }

  async getPriceContext(query: PriceContextQuery): Promise<PriceContext | null> {
    const url = new URL("catalog/price-context", ensureTrailingSlash(this.options.baseUrl));
    url.searchParams.set("transaction", query.transaction);
    url.searchParams.set("category", query.category);
    if (query.disposition) url.searchParams.set("disposition", query.disposition);
    if (query.location.pragueDistrict) {
      url.searchParams.set("praha_cast", query.location.pragueDistrict);
    }
    url.searchParams.set("obec", query.location.municipality);
    url.searchParams.set("okres", query.location.district);
    url.searchParams.set("kraj", query.location.region);

    const response = await this.fetchImpl(url, {
      headers: {
        Authorization: `Bearer ${this.options.serviceKey}`,
        Accept: "application/json",
      },
      signal: AbortSignal.timeout(this.timeoutMs),
    });
    if (response.status === 404) return null;
    if (!response.ok) {
      // Never echo the URL: it would leak the private host into logs and tool output.
      throw new Error(`Flatter price-context request failed with HTTP ${String(response.status)}`);
    }
    const body: unknown = await response.json();
    if (body === null) return null;
    const parsed = priceContextResponseSchema.safeParse(body);
    if (!parsed.success) {
      throw new Error("Flatter price-context response has an unexpected shape");
    }
    if (parsed.data.samples === 0) return null;
    return parsed.data;
  }
}

function ensureTrailingSlash(url: string): string {
  return url.endsWith("/") ? url : `${url}/`;
}
