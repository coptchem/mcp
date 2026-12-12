// Rounding of the engine's figures for display. Pure, no I/O. The engine returns exact integers
// (9 919 753 CZK); the output must not pretend to be more exact than the data, so prices are
// rounded to a step that scales with their size and the same rounded values go into the
// structured content, so text and data never disagree.

/** Prices in CZK: 10 000 above a million, 1 000 above 100 000, 100 above 10 000, else 10. */
export function roundPrice(valueKc: number): number {
  if (valueKc >= 1_000_000) return roundTo(valueKc, 10_000);
  if (valueKc >= 100_000) return roundTo(valueKc, 1_000);
  if (valueKc >= 10_000) return roundTo(valueKc, 100);
  return roundTo(valueKc, 10);
}

/** CZK per m2: 100 above 10 000 (sales), whole crowns below (rents). */
export function roundPerM2(valueKc: number): number {
  if (valueKc >= 10_000) return roundTo(valueKc, 100);
  return Math.round(valueKc);
}

export function roundTo(value: number, step: number): number {
  return Math.round(value / step) * step;
}
