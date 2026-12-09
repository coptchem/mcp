import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";

import { readFileSync } from "node:fs";

import type { ToolDeps } from "./tools/deps.js";
import {
  estimatePriceInputShape,
  estimatePriceOutputShape,
  estimatePriceTool,
  handleEstimatePrice,
} from "./tools/estimate-price.js";
import {
  handleResolveLocation,
  resolveLocationInputShape,
  resolveLocationOutputShape,
  resolveLocationTool,
} from "./tools/resolve-location.js";

export const SERVER_NAME = "flatter-price-estimate";

/** Builds the MCP server with every tool registered. Transport is attached by the caller. */
export function createServer(deps: ToolDeps): McpServer {
  const server = new McpServer(
    { name: SERVER_NAME, version: readVersion() },
    {
      instructions:
        "Read-only price estimates for properties in the Czech Republic from Flatter.cz data. Call estimate_price with an address or Google Maps link, transaction, category, area and (for flats) disposition. Report the band, the sample count and the geographic level to the user; never present the median as an exact price.",
    },
  );

  server.registerTool(
    estimatePriceTool.name,
    {
      title: estimatePriceTool.title,
      description: estimatePriceTool.description,
      inputSchema: estimatePriceInputShape,
      outputSchema: estimatePriceOutputShape,
      annotations: { readOnlyHint: true, openWorldHint: true, idempotentHint: true },
    },
    (input) => handleEstimatePrice(input, deps),
  );

  server.registerTool(
    resolveLocationTool.name,
    {
      title: resolveLocationTool.title,
      description: resolveLocationTool.description,
      inputSchema: resolveLocationInputShape,
      outputSchema: resolveLocationOutputShape,
      annotations: { readOnlyHint: true, openWorldHint: true, idempotentHint: true },
    },
    (input) => handleResolveLocation(input, deps),
  );

  return server;
}

function readVersion(): string {
  try {
    const pkg = JSON.parse(readFileSync(new URL("../package.json", import.meta.url), "utf8")) as {
      version?: string;
    };
    return pkg.version ?? "0.0.0";
  } catch {
    return "0.0.0";
  }
}
