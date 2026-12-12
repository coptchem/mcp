import type { FlatterClient } from "./client.js";
import { parseValuation } from "./parse.js";
import type { Category, Transaction, Valuation, ValuationQuery } from "./types.js";

/** One recorded valuation. See fixtures/valuations.json. */
export interface FixtureValuation {
  name: string;
  match: {
    transaction: Transaction;
    category: Category;
    disposition: string | null;
    municipality: string;
    areaM2: number;
  };
  /** Raw body of POST /oceneni as the API returned it (sample listings removed). */
  response: unknown;
}

/** What the API returns when fewer than three comparables exist anywhere in the cascade. */
export const NO_DATA_RESPONSE = {
  urovne_hledani: { geo: "kraj", dispozice: "nezadana", plocha: "pas_65_135" },
  odhad: null,
  srovnatelne: { pouzito_celkem: 0, orezano_extremu: 0 },
  varovani: ["nedostatek srovnatelných (0 < 3), odhad neposkytnut"],
};

/**
 * Serves recorded valuations for tests and offline development. A query matches a recording on
 * transaction, category, disposition and municipality; anything else gets the "no data" answer,
 * so the no-data path is always exercisable without the network.
 */
export class FixtureFlatterClient implements FlatterClient {
  constructor(private readonly cases: readonly FixtureValuation[]) {}

  estimate(query: ValuationQuery): Promise<Valuation> {
    const hit = this.cases.find(
      (c) =>
        c.match.transaction === query.transaction &&
        c.match.category === query.category &&
        (c.match.disposition ?? undefined) === query.disposition &&
        c.match.municipality === query.location.municipality,
    );
    return Promise.resolve(parseValuation(hit ? hit.response : NO_DATA_RESPONSE));
  }
}
