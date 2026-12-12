// Maps the dispositions people say ("2+kk", "6+1", "chata") to the subcategory values Flatter's
// data is keyed by, and checks they fit the category. Pure, no I/O.
import type { Category } from "../flatter/types.js";

/** Flats: 1+kk to 6+1, atypical and a single room. Stored as written except 6+ (one bucket). */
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
  "atyp",
  "pokoj",
] as const;

/** Houses: family house, cottage or chalet, other buildings. */
export const HOUSE_INPUT_DISPOSITIONS = ["rodinny", "chata-chalupa", "ostatni"] as const;

export const LAND_INPUT_DISPOSITIONS = [
  "stavebni",
  "zahrada",
  "louka",
  "les",
  "pole",
  "komercni",
  "ostatni",
] as const;

/** Every value the tool input accepts ("ostatni" is shared by houses and land). */
export const INPUT_DISPOSITIONS = [
  ...FLAT_INPUT_DISPOSITIONS,
  "rodinny",
  "chata-chalupa",
  "stavebni",
  "zahrada",
  "louka",
  "les",
  "pole",
  "komercni",
  "ostatni",
] as const;
export type InputDisposition = (typeof INPUT_DISPOSITIONS)[number];

export type DispositionMapping =
  | { ok: true; disposition: string | undefined }
  | { ok: false; reason: "flat_requires_disposition" | "disposition_not_for_category" };

/**
 * Flats require a disposition (the brief treats it as required input). Houses and land accept
 * their subtype and may leave it out. Commercial and garages have none; passing one is an error so
 * Claude does not believe it was taken into account.
 */
export function mapDisposition(
  category: Category,
  input: InputDisposition | undefined,
): DispositionMapping {
  const includes = (list: readonly string[]) => input !== undefined && list.includes(input);
  switch (category) {
    case "byt":
      if (!input) return { ok: false, reason: "flat_requires_disposition" };
      if (!includes(FLAT_INPUT_DISPOSITIONS)) {
        return { ok: false, reason: "disposition_not_for_category" };
      }
      return { ok: true, disposition: input.startsWith("6+") ? "6-a-vice" : input };
    case "dum":
      if (!input) return { ok: true, disposition: undefined };
      if (!includes(HOUSE_INPUT_DISPOSITIONS)) {
        return { ok: false, reason: "disposition_not_for_category" };
      }
      return { ok: true, disposition: input };
    case "pozemek":
      if (!input) return { ok: true, disposition: undefined };
      if (!includes(LAND_INPUT_DISPOSITIONS)) {
        return { ok: false, reason: "disposition_not_for_category" };
      }
      return { ok: true, disposition: input };
    case "komercni":
    case "garaz":
      if (input) return { ok: false, reason: "disposition_not_for_category" };
      return { ok: true, disposition: undefined };
  }
}
