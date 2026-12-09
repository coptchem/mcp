// Maps the dispositions people say ("2+kk", "3+1", "stavební pozemek") to the disposition values
// Flatter's aggregated data is keyed by. Pure, no I/O.
import type { Category, DataDisposition } from "../flatter/types.js";

/** Values accepted on tool input. Flats: 1+kk to 6+1 and "pokoj" (room). Land: the land type. */
export const FLAT_INPUT_DISPOSITIONS = [
  "1+kk",
  "1+1",
  "2+kk",
  "2+1",
  "3+kk",
  "3+1",
  "4+kk",
  "4+1",
  "5+kk",
  "5+1",
  "6+kk",
  "6+1",
  "pokoj",
] as const;

export const LAND_INPUT_DISPOSITIONS = [
  "stavebni",
  "zahrada",
  "louka",
  "les",
  "pole",
  "komercni",
  "ostatni",
] as const;

export const INPUT_DISPOSITIONS = [...FLAT_INPUT_DISPOSITIONS, ...LAND_INPUT_DISPOSITIONS] as const;
export type InputDisposition = (typeof INPUT_DISPOSITIONS)[number];

export type DispositionMapping =
  | { ok: true; disposition: DataDisposition | undefined }
  | { ok: false; reason: "flat_requires_disposition" | "disposition_not_for_category" };

/**
 * Flats require a disposition (the brief treats it as required input). Land accepts a land type.
 * Houses, commercial and garages are priced without disposition; passing one is an error so Claude
 * does not believe it was taken into account.
 */
export function mapDisposition(
  category: Category,
  input: InputDisposition | undefined,
): DispositionMapping {
  if (category === "byt") {
    if (!input) return { ok: false, reason: "flat_requires_disposition" };
    if (!(FLAT_INPUT_DISPOSITIONS as readonly string[]).includes(input)) {
      return { ok: false, reason: "disposition_not_for_category" };
    }
    if (input === "pokoj") return { ok: true, disposition: "pokoj" };
    const rooms = Number(input.split("+")[0]);
    return { ok: true, disposition: rooms >= 5 ? "5+" : (String(rooms) as DataDisposition) };
  }
  if (category === "pozemek") {
    if (!input) return { ok: true, disposition: undefined };
    if (!(LAND_INPUT_DISPOSITIONS as readonly string[]).includes(input)) {
      return { ok: false, reason: "disposition_not_for_category" };
    }
    return { ok: true, disposition: input as DataDisposition };
  }
  if (input) return { ok: false, reason: "disposition_not_for_category" };
  return { ok: true, disposition: undefined };
}
