import type { CallToolResult } from "@modelcontextprotocol/sdk/types.js";
import { z } from "zod";

import { INPUT_DISPOSITIONS, mapDisposition } from "../domain/disposition.js";
import type { InputDisposition } from "../domain/disposition.js";
import { computeEstimate } from "../domain/estimate.js";
import { formatKc, formatRange, LANGUAGES, MESSAGES, t } from "../domain/text.js";
import type { Language } from "../domain/text.js";
import { CATEGORIES, LOCATION_LEVELS, TRANSACTIONS } from "../flatter/types.js";
import type { Category, PriceContext, Transaction } from "../flatter/types.js";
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
      "Required for flats: 1+kk, 1+1, 2+kk ... 6+1 or pokoj. For land: stavebni, zahrada, louka, les, pole, komercni, ostatni. Omit for other categories.",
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
  /** Null when Flatter has no usable cell; the text explains it and caveats carry the reason. */
  cell: z
    .object({
      level: z.enum(LOCATION_LEVELS),
      levelName: z.string(),
      disposition: z.string().nullable(),
      samples: z.number().int(),
      lowM2: z.number(),
      medianM2: z.number(),
      highM2: z.number(),
    })
    .nullable(),
  estimate: z
    .object({
      areaM2: z.number(),
      lowKc: z.number(),
      medianKc: z.number(),
      highKc: z.number(),
    })
    .nullable(),
  caveats: z.array(z.string()),
};

export const estimatePriceTool = {
  name: "estimate_price",
  title: "Estimate property price",
  description:
    "Instant price band (low / median / high in CZK) for a property in the Czech Republic from Flatter.cz market data. Give the location as an address or Google Maps link, the transaction, the category, the area in m2 and, for flats, the disposition. Always returns the sample count and the geographic level the data came from, or says plainly that no usable data exists. Read-only.",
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

  const query = {
    transaction: input.transaction,
    category: input.category,
    location: resolved.location.admin,
    ...(mapped.disposition ? { disposition: mapped.disposition } : {}),
  };
  const cell = await deps.flatter.getPriceContext(query);
  if (!cell) {
    return {
      content: [
        { type: "text", text: `${describeLocation(resolved.location, lang)}\n\n${m.noCell}` },
      ],
      structuredContent: {
        location: locationToStructured(resolved.location),
        cell: null,
        estimate: null,
        caveats: [m.noCell],
      },
    };
  }

  const band = computeEstimate(cell, input.area_m2);
  const caveats = buildCaveats(input, cell, resolved.location, mapped.disposition, lang);

  const text = renderEstimate(input, cell, band, resolved.location, caveats, lang);
  return {
    content: [{ type: "text", text }],
    structuredContent: {
      location: locationToStructured(resolved.location),
      cell,
      estimate: { areaM2: input.area_m2, ...band },
      caveats,
    },
  };
}

function buildCaveats(
  input: EstimatePriceInput,
  cell: PriceContext,
  location: ResolvedLocation,
  requestedDisposition: string | undefined,
  lang: Language,
): string[] {
  const m = MESSAGES[lang];
  const caveats = [m.caveatListingPrices];

  const mostLocalLevel = location.admin.pragueDistrict ? "praha_cast" : "obec";
  if (cell.level !== mostLocalLevel) caveats.push(m.caveatFallbackLevel(t.level(lang, cell.level)));
  if (requestedDisposition && cell.disposition === null) caveats.push(m.caveatNoDisposition);
  if (input.category === "dum") caveats.push(m.caveatHouseArea);

  const given = Object.entries(input.attributes ?? {})
    .filter(([, v]) => v !== undefined)
    .map(([k]) => k)
    .sort();
  if (given.length > 0) caveats.push(m.caveatAttributes(given.join(", ")));
  return caveats;
}

function renderEstimate(
  input: EstimatePriceInput,
  cell: PriceContext,
  band: ReturnType<typeof computeEstimate>,
  location: ResolvedLocation,
  caveats: string[],
  lang: Language,
): string {
  const m = MESSAGES[lang];
  const subject = [
    t.transaction(lang, input.transaction),
    t.category(lang, input.category),
    input.disposition,
    `${String(input.area_m2)} m2`,
  ]
    .filter(Boolean)
    .join(", ");
  const dispositionText = cell.disposition
    ? m.withDisposition(cell.disposition)
    : m.withoutDisposition;

  return [
    `${m.estimateTitle}: ${subject}`,
    `${m.location}: ${location.label}`,
    `${m.cellUsed}: ${cell.levelName} (${t.level(lang, cell.level)}), ${m.samples(cell.samples)}, ${dispositionText}`,
    `${m.pricePerM2}: ${formatRange(cell.lowM2, cell.highM2, lang)}, ${m.median} ${formatKc(cell.medianM2, lang)}`,
    `${m.estimate}: ${formatRange(band.lowKc, band.highKc, lang)}, ${m.median} ${formatKc(band.medianKc, lang)}`,
    "",
    `${m.caveats}:`,
    ...caveats.map((c) => `- ${c}`),
  ].join("\n");
}

function error(text: string): CallToolResult {
  return { content: [{ type: "text", text }], isError: true };
}
