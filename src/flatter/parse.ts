// Validates the JSON of POST /oceneni (Flatter valuation API, contract v2 of the Flatter backend,
// recorded on 2026-12-12 in fixtures/valuations.json) and maps it to the domain types. Shared by
// the HTTP client and the fixture client, so both paths go through the same validation.
import { z } from "zod";

import type { Valuation } from "./types.js";
import { AREA_BANDS, DISPOSITION_STEPS, GEO_LEVELS, RELIABILITY_BANDS } from "./types.js";

/** Sentences of the engine go to Claude verbatim: cap their number and length, defence in depth. */
const engineTexts = z.array(z.string().max(300)).max(20).default([]);

const statsSchema = z.object({
  pocet: z.number().int().nonnegative(),
  medianova_doba_inzerce_dni: z.number().nullable().optional(),
});

export const valuationResponseSchema = z.object({
  urovne_hledani: z.object({
    geo: z.enum(GEO_LEVELS),
    dispozice: z.enum(DISPOSITION_STEPS),
    plocha: z.enum(AREA_BANDS),
  }),
  odhad: z
    .object({
      cena_kc: z.number().int().positive(),
      cena_nabidkova_kc: z.number().int().positive().nullable(),
      interval_kc: z.object({ od: z.number().int(), do: z.number().int() }).nullable(),
      cena_m2_kc: z.number().int().positive().nullable(),
      cena_m2_nabidkova_kc: z.number().int().positive().nullable(),
      metoda: z.string().nullable(),
      spolehlivost: z.object({
        skore: z.number().min(0).max(100),
        pasmo: z.enum(RELIABILITY_BANDS),
        fsd_odhad: z.number().nullable().optional(),
        duvody: engineTexts,
      }),
    })
    .nullable(),
  srovnatelne: z.object({
    pouzito_celkem: z.number().int().nonnegative(),
    orezano_extremu: z.number().int().nonnegative(),
    aktivni: statsSchema.optional(),
    stazene: statsSchema.optional(),
  }),
  varovani: engineTexts,
});

export type ValuationResponse = z.infer<typeof valuationResponseSchema>;

/** Parses an API response. Throws a plain Error (no payload echoed) when the shape is unexpected. */
export function parseValuation(body: unknown): Valuation {
  const parsed = valuationResponseSchema.safeParse(body);
  if (!parsed.success) {
    throw new Error("Flatter valuation response has an unexpected shape");
  }
  const r = parsed.data;
  const o = r.odhad;
  return {
    estimate: o
      ? {
          priceKc: o.cena_kc,
          askingPriceKc: o.cena_nabidkova_kc,
          lowKc: o.interval_kc?.od ?? null,
          highKc: o.interval_kc?.do ?? null,
          pricePerM2Kc: o.cena_m2_kc,
          askingPricePerM2Kc: o.cena_m2_nabidkova_kc,
          method: o.metoda?.startsWith("cena_m2") ? "per_m2" : "total_price",
          reliability: {
            score: o.spolehlivost.skore,
            band: o.spolehlivost.pasmo,
            fsd: o.spolehlivost.fsd_odhad ?? null,
            reasons: o.spolehlivost.duvody.map(withoutDashes),
          },
        }
      : null,
    comparables: {
      used: r.srovnatelne.pouzito_celkem,
      trimmed: r.srovnatelne.orezano_extremu,
      active: r.srovnatelne.aktivni?.pocet ?? 0,
      withdrawn: r.srovnatelne.stazene?.pocet ?? 0,
      medianDaysListed: r.srovnatelne.stazene?.medianova_doba_inzerce_dni ?? null,
    },
    search: {
      geoLevel: r.urovne_hledani.geo,
      dispositionStep: r.urovne_hledani.dispozice,
      areaBand: r.urovne_hledani.plocha,
    },
    warnings: r.varovani.map(withoutDashes),
  };
}

/**
 * The engine writes Czech sentences with em dashes; the tool output must not contain them. Control
 * characters and line breaks are dropped too, so one sentence stays one caveat line.
 */
function withoutDashes(text: string): string {
  return text
    .replace(/[\p{Cc}\s]+/gu, " ")
    .replace(/\s*[\u2013\u2014]\s*/g, ", ")
    .trim();
}
