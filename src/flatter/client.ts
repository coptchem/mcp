import type { Valuation, ValuationQuery } from "./types.js";

/**
 * Read-only access to Flatter's valuation engine. Two implementations exist: HttpFlatterClient
 * talks to the Flatter valuation API with an API key, FixtureFlatterClient serves recorded
 * responses for tests and offline development. Tools depend only on this interface.
 */
export interface FlatterClient {
  /**
   * Values one property. Resolves with `estimate: null` when the data is too thin; rejects with
   * FlatterApiError (or a transport error) when the API could not be asked.
   */
  estimate(query: ValuationQuery): Promise<Valuation>;
}

/** HTTP failure of the Flatter valuation API. Never carries the URL or the key. */
export class FlatterApiError extends Error {
  constructor(
    public readonly status: number,
    /** Message of the API for client errors (HTTP 400, validation of the input), else undefined. */
    public readonly detail?: string,
  ) {
    super(`Flatter valuation API responded with HTTP ${String(status)}`);
    this.name = "FlatterApiError";
  }
}
