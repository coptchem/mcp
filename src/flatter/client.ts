import type { PriceContext, PriceContextQuery } from "./types.js";

/**
 * Read-only access to Flatter market data. Two implementations exist: HttpFlatterClient talks to
 * the real API with a service key, FixtureFlatterClient serves recorded data for tests and offline
 * development. Tools depend only on this interface.
 */
export interface FlatterClient {
  /** Returns the best usable price cell for the query, or null when Flatter has no usable cell. */
  getPriceContext(query: PriceContextQuery): Promise<PriceContext | null>;
}
