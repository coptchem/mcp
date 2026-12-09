import type { CallToolResult } from "@modelcontextprotocol/sdk/types.js";
import { z } from "zod";

import { LANGUAGES, MESSAGES } from "../domain/text.js";
import type { Language } from "../domain/text.js";
import { resolveLocation } from "../geo/resolve-location.js";
import type { ResolvedLocation } from "../geo/types.js";
import type { ToolDeps } from "./deps.js";

export const resolveLocationInputShape = {
  location: z
    .string()
    .trim()
    .min(3)
    .max(2000)
    .describe("Address in the Czech Republic or a Google Maps link (full or maps.app.goo.gl)."),
  language: z.enum(LANGUAGES).default("cs").describe("Language of the text output, cs or en."),
};

export const resolveLocationOutputShape = {
  lat: z.number(),
  lon: z.number(),
  label: z.string(),
  municipality: z.string(),
  district: z.string(),
  region: z.string(),
  pragueDistrict: z.string().optional(),
};

export const resolveLocationTool = {
  name: "resolve_location",
  title: "Resolve location",
  description:
    "Turns an address or a Google Maps link into coordinates plus municipality, district, region and Prague city part. Czech Republic only. Read-only.",
};

export async function handleResolveLocation(
  input: { location: string; language: Language },
  deps: ToolDeps,
): Promise<CallToolResult> {
  const m = MESSAGES[input.language];
  const result = await resolveLocation(input.location, {
    geocoder: deps.geocoder,
    ...(deps.fetch ? { fetch: deps.fetch } : {}),
  });
  if (!result.ok) {
    const text = {
      unsupported_link: m.unsupportedLink,
      not_found: m.notFound,
      outside_coverage: m.outsideCoverage,
    }[result.reason];
    return { content: [{ type: "text", text }], isError: true };
  }
  return {
    content: [{ type: "text", text: describeLocation(result.location, input.language) }],
    structuredContent: locationToStructured(result.location),
  };
}

export function locationToStructured(location: ResolvedLocation) {
  return {
    lat: location.lat,
    lon: location.lon,
    label: location.label,
    municipality: location.admin.municipality,
    district: location.admin.district,
    region: location.admin.region,
    ...(location.admin.pragueDistrict ? { pragueDistrict: location.admin.pragueDistrict } : {}),
  };
}

export function describeLocation(location: ResolvedLocation, lang: Language): string {
  const m = MESSAGES[lang];
  const lines = [
    `${m.resolvedTitle}: ${location.label}`,
    `${m.coordinates}: ${location.lat.toFixed(5)}, ${location.lon.toFixed(5)}`,
  ];
  if (location.admin.pragueDistrict) {
    lines.push(`${m.pragueDistrict}: ${location.admin.pragueDistrict}`);
  }
  lines.push(
    `${m.municipality}: ${location.admin.municipality}`,
    `${m.district}: ${location.admin.district}`,
    `${m.region}: ${location.admin.region}`,
  );
  return lines.join("\n");
}
