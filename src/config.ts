// The only module that reads process.env. Everything site-specific (URLs, keys, ports) enters here,
// so the rest of the code can be tested with plain objects and the public repo stays free of secrets.

export interface Config {
  /** Base URL of the Flatter valuation API, for example https://example.invalid/api/v1. Unset = fixture mode. */
  flatterApiBaseUrl: string | undefined;
  /** Partner key of the Flatter valuation API, sent as X-Api-Key. */
  flatterApiKey: string | undefined;
  /** Mapy.cz REST API key. Unset = fixture geocoder. */
  mapyApiKey: string | undefined;
  /** Base URL of the Mapy.cz REST API. Public service, default is fine. */
  mapyApiBaseUrl: string;
  /** Static bearer token the HTTP transport requires. Mandatory in HTTP mode. */
  mcpBearerToken: string | undefined;
  mcpHttpHost: string;
  mcpHttpPort: number;
}

export function loadConfig(env: NodeJS.ProcessEnv = process.env): Config {
  return {
    flatterApiBaseUrl: trimToUndefined(env.FLATTER_API_BASE_URL),
    flatterApiKey: trimToUndefined(env.FLATTER_API_KEY),
    mapyApiKey: trimToUndefined(env.MAPY_API_KEY),
    mapyApiBaseUrl: trimToUndefined(env.MAPY_API_BASE_URL) ?? "https://api.mapy.cz",
    mcpBearerToken: trimToUndefined(env.MCP_BEARER_TOKEN),
    mcpHttpHost: trimToUndefined(env.MCP_HTTP_HOST) ?? "127.0.0.1",
    mcpHttpPort: parsePort(env.MCP_HTTP_PORT) ?? 3000,
  };
}

function trimToUndefined(value: string | undefined): string | undefined {
  const trimmed = value?.trim();
  if (!trimmed) return undefined;
  return trimmed;
}

function parsePort(value: string | undefined): number | undefined {
  if (!value) return undefined;
  const port = Number(value);
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error(`MCP_HTTP_PORT must be an integer between 1 and 65535, got "${value}"`);
  }
  return port;
}
