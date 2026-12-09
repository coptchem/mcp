#!/usr/bin/env node
// Entry point. `node dist/index.js` runs on stdio (development, Claude Code);
// `node dist/index.js --http` runs the Streamable HTTP transport (production, behind Caddy).
import { loadConfig } from "./config.js";
import { FixtureGeocoder } from "./geo/fixture-geocoder.js";
import { MapyGeocoder } from "./geo/mapy-geocoder.js";
import type { Geocoder } from "./geo/types.js";
import { FixtureFlatterClient } from "./flatter/fixture-client.js";
import type { FlatterClient } from "./flatter/client.js";
import { HttpFlatterClient } from "./flatter/http-client.js";
import { loadFixtureCells, loadFixtureLocations } from "./fixtures.js";
import { createServer } from "./server.js";
import type { ToolDeps } from "./tools/deps.js";
import { runHttp } from "./transport/http.js";
import { runStdio } from "./transport/stdio.js";

async function main(): Promise<void> {
  const config = loadConfig();
  const useHttp = process.argv.includes("--http");
  const deps = buildDeps(config);

  if (useHttp) {
    if (!config.mcpBearerToken) {
      throw new Error("MCP_BEARER_TOKEN is required in HTTP mode (see .env.example)");
    }
    await runHttp({
      host: config.mcpHttpHost,
      port: config.mcpHttpPort,
      bearerToken: config.mcpBearerToken,
      createMcpServer: () => createServer(deps),
    });
    return;
  }
  await runStdio(createServer(deps));
}

function buildDeps(config: ReturnType<typeof loadConfig>): ToolDeps {
  let flatter: FlatterClient;
  if (config.flatterApiBaseUrl && config.flatterServiceKey) {
    flatter = new HttpFlatterClient({
      baseUrl: config.flatterApiBaseUrl,
      serviceKey: config.flatterServiceKey,
    });
  } else {
    console.error("FLATTER_API_BASE_URL or FLATTER_SERVICE_KEY not set: using fixture price data");
    flatter = new FixtureFlatterClient(loadFixtureCells(), { minSamples: 5 });
  }

  let geocoder: Geocoder;
  if (config.mapyApiKey) {
    geocoder = new MapyGeocoder({ apiKey: config.mapyApiKey, baseUrl: config.mapyApiBaseUrl });
  } else {
    console.error("MAPY_API_KEY not set: using fixture geocoder");
    geocoder = new FixtureGeocoder(loadFixtureLocations());
  }

  return { flatter, geocoder };
}

main().catch((err: unknown) => {
  console.error(err instanceof Error ? err.message : err);
  process.exit(1);
});
