import type { FlatterClient } from "./client.js";
import type {
  DataDisposition,
  LocationLevel,
  PriceContext,
  PriceContextQuery,
  Transaction,
  Category,
} from "./types.js";
import { LOCATION_LEVELS } from "./types.js";

/** One recorded price_map_agg cell. See fixtures/price-cells.json. */
export interface FixtureCell {
  transaction: Transaction;
  category: Category;
  disposition: DataDisposition | null;
  level: LocationLevel;
  levelName: string;
  samples: number;
  lowM2: number;
  medianM2: number;
  highM2: number;
}

export interface FixtureClientOptions {
  /** Cells with fewer samples are skipped, like Flatter's own minimum sample setting. */
  minSamples?: number;
}

/**
 * Serves recorded cells and replays the cascade Flatter's price-context endpoint performs:
 * city part > municipality > district > region, cell with the disposition before the cell without.
 */
export class FixtureFlatterClient implements FlatterClient {
  private readonly minSamples: number;

  constructor(
    private readonly cells: readonly FixtureCell[],
    options: FixtureClientOptions = {},
  ) {
    this.minSamples = options.minSamples ?? 1;
  }

  getPriceContext(query: PriceContextQuery): Promise<PriceContext | null> {
    for (const level of LOCATION_LEVELS) {
      const name = levelName(query, level);
      if (!name) continue;
      const candidates = this.cells.filter(
        (c) =>
          c.transaction === query.transaction &&
          c.category === query.category &&
          c.level === level &&
          c.levelName === name &&
          c.samples >= this.minSamples,
      );
      const withDisposition = query.disposition
        ? candidates.find((c) => c.disposition === query.disposition)
        : undefined;
      const cell = withDisposition ?? candidates.find((c) => c.disposition === null);
      if (cell) return Promise.resolve(toPriceContext(cell));
    }
    return Promise.resolve(null);
  }
}

function levelName(query: PriceContextQuery, level: LocationLevel): string | undefined {
  switch (level) {
    case "praha_cast":
      return query.location.pragueDistrict;
    case "obec":
      return query.location.municipality;
    case "okres":
      return query.location.district;
    case "kraj":
      return query.location.region;
  }
}

function toPriceContext(cell: FixtureCell): PriceContext {
  return {
    level: cell.level,
    levelName: cell.levelName,
    disposition: cell.disposition,
    samples: cell.samples,
    lowM2: cell.lowM2,
    medianM2: cell.medianM2,
    highM2: cell.highM2,
  };
}
