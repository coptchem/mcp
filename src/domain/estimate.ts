// Price band arithmetic. Pure, no I/O. Estimate = area x median CZK/m2, band = area x p25 / p75.
import type { PriceContext } from "../flatter/types.js";

export interface EstimateBand {
  /** CZK, rounded to whole thousands so the output does not pretend to be more exact than the data. */
  lowKc: number;
  medianKc: number;
  highKc: number;
}

export const ROUNDING_KC = 1000;

export function computeEstimate(cell: PriceContext, areaM2: number): EstimateBand {
  if (!(areaM2 > 0)) throw new RangeError("areaM2 must be positive");
  return {
    lowKc: roundTo(cell.lowM2 * areaM2, ROUNDING_KC),
    medianKc: roundTo(cell.medianM2 * areaM2, ROUNDING_KC),
    highKc: roundTo(cell.highM2 * areaM2, ROUNDING_KC),
  };
}

export function roundTo(value: number, step: number): number {
  return Math.round(value / step) * step;
}
