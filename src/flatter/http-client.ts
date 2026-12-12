import type { FlatterClient } from "./client.js";
import { FlatterApiError } from "./client.js";
import { parseValuation } from "./parse.js";
import type { Valuation, ValuationQuery } from "./types.js";

export interface HttpFlatterClientOptions {
  /** Base URL of the Flatter valuation API (…/api/v1), from FLATTER_API_BASE_URL. Never hardcoded. */
  baseUrl: string;
  /** Partner key from FLATTER_API_KEY, sent as X-Api-Key. The API binds it to this server's IP. */
  apiKey: string;
  fetch?: typeof fetch;
  /** The engine runs several SQL queries per valuation; production answers in well under 5 s. */
  timeoutMs?: number;
}

/**
 * Talks to `POST {baseUrl}/oceneni` of the Flatter backend (analyticsreal.com, `valuation/`).
 * The request carries the subcategory, administrative names, coordinates and area; the engine
 * picks comparables (live and recently withdrawn listings), trims outliers and returns an estimate
 * with an interval, a reliability score and the search levels it ended on.
 */
export class HttpFlatterClient implements FlatterClient {
  private readonly fetchImpl: typeof fetch;
  private readonly timeoutMs: number;

  constructor(private readonly options: HttpFlatterClientOptions) {
    this.fetchImpl = options.fetch ?? fetch;
    this.timeoutMs = options.timeoutMs ?? 15000;
  }

  async estimate(query: ValuationQuery): Promise<Valuation> {
    const url = new URL("oceneni", ensureTrailingSlash(this.options.baseUrl));
    const body = {
      kategorie: query.category,
      transakce: query.transaction,
      ...(query.disposition ? { dispozice: query.disposition } : {}),
      obec: query.location.municipality,
      okres: query.location.district,
      kraj: query.location.region,
      ...(query.gps ? { gps: { lat: query.gps.lat, lon: query.gps.lon } } : {}),
      plocha_m2: query.areaM2,
    };

    const response = await this.fetchImpl(url, {
      method: "POST",
      headers: {
        "X-Api-Key": this.options.apiKey,
        "Content-Type": "application/json",
        Accept: "application/json",
      },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(this.timeoutMs),
    });
    if (!response.ok) {
      // Never echo the URL or the key: they would leak into logs and tool output.
      throw new FlatterApiError(response.status, await clientErrorDetail(response));
    }
    return parseValuation(await response.json());
  }
}

/** The API answers HTTP 400 with `{"chyba": "..."}` for invalid input; that text is safe to show. */
async function clientErrorDetail(response: Response): Promise<string | undefined> {
  if (response.status !== 400) return undefined;
  try {
    const body = (await response.json()) as { chyba?: unknown };
    return typeof body.chyba === "string" ? body.chyba.slice(0, 300) : undefined;
  } catch {
    return undefined;
  }
}

function ensureTrailingSlash(url: string): string {
  return url.endsWith("/") ? url : `${url}/`;
}
