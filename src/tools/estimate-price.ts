import type { CallToolResult } from "@modelcontextprotocol/sdk/types.js";
import { z } from "zod";

import { INPUT_DISPOSITIONS, mapDisposition } from "../domain/disposition.js";
import type { InputDisposition } from "../domain/disposition.js";
import { roundPerM2, roundPrice } from "../domain/estimate.js";
import { formatKc, formatPerM2, formatRange, LANGUAGES, MESSAGES, t } from "../domain/text.js";
import type { Language } from "../domain/text.js";
import { FlatterApiError } from "../flatter/client.js";
import {
  AREA_BANDS,
  CATEGORIES,
  DISPOSITION_STEPS,
  GEO_LEVELS,
  RELIABILITY_BANDS,
  TRANSACTIONS,
} from "../flatter/types.js";
import type { Category, Transaction, Valuation, ValuationQuery } from "../flatter/types.js";
import { resolveLocation } from "../geo/resolve-location.js";
import type { ResolvedLocation } from "../geo/types.js";
import type { ToolDeps } from "./deps.js";
import { describeLocation, locationToStructured } from "./resolve-location.js";

/** Attributes the data cannot price. Accepted so Claude can pass them on; reported as caveats. */
const attributesShape = {
  condition: z.string().max(100).optional().describe("Building condition, free text."),
  construction: z.string().max(100).optional().describe("Brick, panel, wood, other."),
  ownership: z.string().max(100).optional().describe("Personal or cooperative."),
  floor: z.number().int().min(-5).max(100).optional(),
  lift: z.boolean().optional(),
  balcony: z.boolean().optional(),
  parking: z.boolean().optional(),
  yearBuilt: z.number().int().min(1000).max(2100).optional(),
  plotAreaM2: z.number().positive().max(1_000_000).optional(),
  energyClass: z.string().max(10).optional(),
};

export const estimatePriceInputShape = {
  location: z
    .string()
    .trim()
    .min(3)
    .max(2000)
    .describe("Address in the Czech Republic or a Google Maps link (full or maps.app.goo.gl)."),
  transaction: z
    .enum(TRANSACTIONS)
    .default("prodej")
    .describe("prodej = sale (default), pronajem = rent."),
  category: z
    .enum(CATEGORIES)
    .describe("byt = flat, dum = house, pozemek = land, komercni = commercial, garaz = garage."),
  area_m2: z
    .number()
    .positive()
    .max(1_000_000)
    .describe("Usable floor area in m2 for flats and houses, plot area for land."),
  disposition: z
    .enum(INPUT_DISPOSITIONS)
    .optional()
    .describe(
      "Required for flats: 1+kk, 1+1, 2+kk ... 6+1, atyp or pokoj. Optional for houses: rodinny (family house), chata-chalupa (cottage), ostatni. Optional for land: stavebni, zahrada, louka, les, pole, komercni, ostatni. Omit for commercial and garages.",
    ),
  attributes: z
    .object(attributesShape)
    .optional()
    .describe("Optional details. Not priced by the data, returned as caveats."),
  language: z.enum(LANGUAGES).default("cs").describe("Language of the text output, cs or en."),
};

export const estimatePriceOutputShape = {
  location: z.object({
    lat: z.number(),
    lon: z.number(),
    label: z.string(),
    municipality: z.string(),
    district: z.string(),
    region: z.string(),
    pragueDistrict: z.string().optional(),
  }),
  /** Null when the engine found too few comparables; the text explains it and caveats carry the reason. */
  estimate: z
    .object({
      areaM2: z.number(),
      priceKc: z.number(),
      lowKc: z.number().nullable(),
      highKc: z.number().nullable(),
      askingPriceKc: z.number().nullable(),
      pricePerM2Kc: z.number().nullable(),
      askingPricePerM2Kc: z.number().nullable(),
      method: z.enum(["per_m2", "total_price"]),
      reliability: z.object({
        score: z.number(),
        band: z.enum(RELIABILITY_BANDS),
        fsd: z.number().nullable(),
      }),
    })
    .nullable(),
  comparables: z.object({
    used: z.number().int(),
    trimmed: z.number().int(),
    active: z.number().int(),
    withdrawn: z.number().int(),
    medianDaysListed: z.number().nullable(),
  }),
  search: z.object({
    geoLevel: z.enum(GEO_LEVELS),
    dispositionStep: z.enum(DISPOSITION_STEPS),
    areaBand: z.enum(AREA_BANDS),
  }),
  caveats: z.array(z.string()),
};

export const estimatePriceTool = {
  name: "estimate_price",
  title: "Estimate property price",
  description:
    "Market valuation of a property in the Czech Republic from Flatter.cz data: estimated price in CZK with an interquartile range, CZK per m2, a reliability score and the number of comparable listings (live and recently withdrawn) the estimate rests on. Give the location as an address or Google Maps link, the transaction, the category, the area in m2 and the disposition (required for flats, optional house or land type). Says plainly when the data is too thin. Read-only.",
};

export interface EstimatePriceInput {
  location: string;
  transaction: Transaction;
  category: Category;
  area_m2: number;
  disposition?: InputDisposition | undefined;
  attributes?: Record<string, unknown> | undefined;
  language: Language;
}

export async function handleEstimatePrice(
  input: EstimatePriceInput,
  deps: ToolDeps,
): Promise<CallToolResult> {
  const lang = input.language;
  const m = MESSAGES[lang];

  const mapped = mapDisposition(input.category, input.disposition);
  if (!mapped.ok) {
    const text =
      mapped.reason === "flat_requires_disposition"
        ? m.flatRequiresDisposition
        : m.dispositionNotForCategory;
    return error(text);
  }

  const resolved = await resolveLocation(input.location, {
    geocoder: deps.geocoder,
    ...(deps.fetch ? { fetch: deps.fetch } : {}),
  });
  if (!resolved.ok) {
    const text = {
      unsupported_link: m.unsupportedLink,
      not_found: m.notFound,
      outside_coverage: m.outsideCoverage,
    }[resolved.reason];
    return error(text);
  }

  const query: ValuationQuery = {
    transaction: input.transaction,
    category: input.category,
    location: resolved.location.admin,
    gps: { lat: resolved.location.lat, lon: resolved.location.lon },
    areaM2: input.area_m2,
    ...(mapped.disposition ? { disposition: mapped.disposition } : {}),
  };

  let valuation: Valuation;
  try {
    valuation = await deps.flatter.estimate(query);
  } catch (err) {
    if (err instanceof FlatterApiError && err.status === 400 && err.detail) {
      return error(m.apiRejected(err.detail));
    }
    // Diagnostics stay on stderr; the tool output must not carry hosts, keys or stack traces.
    console.error(`estimate_price: Flatter request failed: ${describeError(err)}`);
    return error(m.apiUnavailable);
  }

  const caveats = buildCaveats(input, valuation, mapped.disposition, lang);
  const locationText = describeLocation(resolved.location, lang);
  const structuredBase = {
    location: locationToStructured(resolved.location),
    comparables: valuation.comparables,
    search: valuation.search,
    caveats,
  };

  if (!valuation.estimate) {
    return {
      content: [{ type: "text", text: `${locationText}\n\n${m.noEstimate}` }],
      structuredContent: { ...structuredBase, estimate: null },
    };
  }

  const rounded = roundEstimate(valuation.estimate);
  return {
    content: [
      {
        type: "text",
        text: renderEstimate(input, valuation, rounded, resolved.location, caveats, lang),
      },
    ],
    structuredContent: {
      ...structuredBase,
      estimate: {
        areaM2: input.area_m2,
        ...rounded,
        method: valuation.estimate.method,
        reliability: {
          score: valuation.estimate.reliability.score,
          band: valuation.estimate.reliability.band,
          fsd: valuation.estimate.reliability.fsd,
        },
      },
    },
  };
}

interface RoundedEstimate {
  priceKc: number;
  lowKc: number | null;
  highKc: number | null;
  askingPriceKc: number | null;
  pricePerM2Kc: number | null;
  askingPricePerM2Kc: number | null;
}

function roundEstimate(e: NonNullable<Valuation["estimate"]>): RoundedEstimate {
  const maybe = (v: number | null, f: (x: number) => number) => (v === null ? null : f(v));
  return {
    priceKc: roundPrice(e.priceKc),
    lowKc: maybe(e.lowKc, roundPrice),
    highKc: maybe(e.highKc, roundPrice),
    askingPriceKc: maybe(e.askingPriceKc, roundPrice),
    pricePerM2Kc: maybe(e.pricePerM2Kc, roundPerM2),
    askingPricePerM2Kc: maybe(e.askingPricePerM2Kc, roundPerM2),
  };
}

function buildCaveats(
  input: EstimatePriceInput,
  valuation: Valuation,
  requestedDisposition: string | undefined,
  lang: Language,
): string[] {
  const m = MESSAGES[lang];
  const caveats = [m.caveatSource];

  const { geoLevel, dispositionStep } = valuation.search;
  if (geoLevel !== "gps3" && geoLevel !== "obec") {
    caveats.push(m.caveatFallbackLevel(t.geoLevel(lang, geoLevel)));
  }
  if (requestedDisposition && dispositionStep === "skupina")
    caveats.push(m.caveatSimilarDispositions);
  if (requestedDisposition && dispositionStep === "bez") caveats.push(m.caveatNoDisposition);
  if (input.category === "dum") {
    if (!requestedDisposition) caveats.push(m.caveatHouseNoSubtype);
    caveats.push(m.caveatHouseArea);
  }

  // Sentences of the engine itself (Czech): why the score is lower, what it had to relax.
  caveats.push(...(valuation.estimate?.reliability.reasons ?? []), ...valuation.warnings);

  const given = Object.entries(input.attributes ?? {})
    .filter(([, v]) => v !== undefined)
    .map(([k]) => k)
    .sort();
  if (given.length > 0) caveats.push(m.caveatAttributes(given.join(", ")));
  return caveats;
}

function renderEstimate(
  input: EstimatePriceInput,
  valuation: Valuation,
  r: RoundedEstimate,
  location: ResolvedLocation,
  caveats: string[],
  lang: Language,
): string {
  const m = MESSAGES[lang];
  const e = valuation.estimate;
  if (!e) throw new Error("renderEstimate needs an estimate");
  const subject = [
    t.transaction(lang, input.transaction),
    t.category(lang, input.category),
    input.disposition,
    `${String(input.area_m2)} m2`,
  ]
    .filter(Boolean)
    .join(", ");

  let headline = formatKc(r.priceKc, lang);
  if (r.lowKc !== null && r.highKc !== null) {
    headline += ` (${m.range} ${formatRange(r.lowKc, r.highKc, lang)})`;
  }
  const estimateParts = [headline];
  if (r.pricePerM2Kc !== null) estimateParts.push(formatPerM2(r.pricePerM2Kc, lang));
  if (e.method === "total_price") estimateParts.push(m.methodTotalPrice);

  const askingParts: string[] = [];
  if (r.askingPriceKc !== null) askingParts.push(formatKc(r.askingPriceKc, lang));
  if (r.askingPricePerM2Kc !== null) askingParts.push(formatPerM2(r.askingPricePerM2Kc, lang));

  const c = valuation.comparables;
  const searchParts = [
    m.comparablesCount(c.used, c.active, c.withdrawn),
    c.trimmed > 0 ? m.trimmed(c.trimmed) : "",
    t.geoLevel(lang, valuation.search.geoLevel),
    t.dispositionStep(lang, valuation.search.dispositionStep),
    t.areaBand(lang, valuation.search.areaBand),
  ].filter(Boolean);

  const lines = [
    `${m.estimateTitle}: ${subject}`,
    `${m.location}: ${location.label}`,
    `${m.estimate}: ${estimateParts.join(", ")}`,
  ];
  if (askingParts.length > 0) lines.push(`${m.asking}: ${askingParts.join(", ")}`);
  lines.push(
    `${m.reliability}: ${t.reliability(lang, e.reliability.band)} (${String(e.reliability.score)}/100)`,
    `${m.comparables}: ${searchParts.join(", ")}`,
    "",
    `${m.caveats}:`,
    ...caveats.map((x) => `- ${x}`),
  );
  return lines.join("\n");
}

function describeError(err: unknown): string {
  if (err instanceof FlatterApiError) return `HTTP ${String(err.status)}`;
  if (err instanceof Error) return err.name;
  return "unknown error";
}

function error(text: string): CallToolResult {
  return { content: [{ type: "text", text }], isError: true };
}
