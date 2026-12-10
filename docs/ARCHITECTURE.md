# Architecture: Flatter Price Estimate MCP server

Current state of the system. Changes in the same commit as the code that changes it (Living
Documentation Rule). Decisions and the data model behind it are in `docs/brief.md`.

## Overview

Claude (claude.ai on the phone, or Claude Code locally) calls an MCP tool. The server resolves the
location (Google Maps link or address) to administrative names, asks Flatter for the best price cell,
multiplies the CZK per m2 band by the area and returns text plus structured content. Nothing is
written anywhere.

```
Claude ──MCP (stdio | Streamable HTTP + bearer)──> src/server.ts
                                                     │
            src/tools/estimate-price.ts ─────────────┤
              ├─ src/geo/resolve-location.ts  ── Mapy.cz REST (geocode, rgeocode)
              │    └─ src/geo/maps-link.ts     ── parses Google Maps links, follows only short links
              ├─ src/flatter/client.ts         ── Flatter API GET /catalog/price-context (service key)
              └─ src/domain/*                  ── disposition mapping, band arithmetic, cs / en text
```

Every external dependency sits behind an interface (`FlatterClient`, `Geocoder`) with a fixture
implementation, so tests and offline development never touch the network.

## Components

| Component        | Where                                | Responsibility                                                                                                       | Runs as                       |
| ---------------- | ------------------------------------ | -------------------------------------------------------------------------------------------------------------------- | ----------------------------- |
| Entry point      | `src/index.ts`                       | Reads env via `src/config.ts`, picks real or fixture clients, picks transport                                        | `node dist/index.js [--http]` |
| MCP server       | `src/server.ts`                      | Registers tools with zod input and output schemas and read-only annotations                                          | library                       |
| estimate_price   | `src/tools/estimate-price.ts`        | Validates input, resolves location, fetches cell, builds band and caveats                                            | tool                          |
| resolve_location | `src/tools/resolve-location.ts`      | Address or link to coordinates and administrative names                                                              | tool                          |
| Domain           | `src/domain/`                        | Pure functions: `mapDisposition`, `computeEstimate`, text in cs and en                                               | library                       |
| Flatter clients  | `src/flatter/`                       | `HttpFlatterClient` (fetch, bearer service key), `FixtureFlatterClient` (replays the cascade)                        | library                       |
| Geo              | `src/geo/`                           | `parseGoogleMapsLink`, `expandShortMapsLink`, `MapyGeocoder`, `FixtureGeocoder`                                      | library                       |
| Transports       | `src/transport/`                     | `runStdio`, `createHttpApp` (node:http, stateless Streamable HTTP, `/healthz`), `auth.ts` constant-time bearer check | process                       |
| Fixtures         | `fixtures/*.json`, `src/fixtures.ts` | Recorded cells and locations for tests and fixture mode                                                              | data                          |

## Data model

No database. The server holds no state between requests (HTTP mode creates a fresh `McpServer` and
transport per request). Types in `src/flatter/types.ts` mirror Flatter's `price_map_agg` cells:
transaction, category, optional disposition, location level (`praha_cast`, `obec`, `okres`, `kraj`),
p25 / median / p75 CZK per m2 and sample count.

Estimate = area x median CZK/m2; band = area x p25 and area x p75; rounded to whole thousands CZK.

## Interfaces

- **MCP tools**: `estimate_price`, `resolve_location`. Both return text (Czech by default, English on
  request) and `structuredContent` validated by the output schema. Errors (bad link, unknown address,
  missing disposition) come back as `isError: true` with a plain explanation. "No usable cell" is not
  an error: text says so, `cell` and `estimate` are `null`.
- **Flatter API** (`FLATTER_API_BASE_URL`): `GET catalog/price-context` with query parameters
  `type` (`prodej|pronajem`), `category`, `subcategory?` (filter subcategory such as `2+kk`, one
  representative per data disposition), `city`, `district` (Prague city part `Praha N` when known,
  otherwise the district), `region`; header `Authorization: Bearer <FLATTER_SERVICE_KEY>`.
  Response `{ mode, bandPct, cells: [{ disposition, level, geoId, samples, medianM2, lowM2, highM2,
medianKc, lowKc, highKc }] }`, `cells: []` when nothing passes the minimum sample count.
  Contract confirmed against `flatter-v2` on 2026-12-09 (service key accepted by `search` and
  `price-context` only). On failure the tool reports an error without the URL.
- **Mapy.cz REST API v1**: `/v1/geocode` and `/v1/rgeocode` with `apikey`. Administrative names are
  read from `regionalStructure` (`regional.municipality`, `regional.region` twice: "okres X" and the
  region, Prague city part "Praha N" as `regional.municipality_part`); the label is `name` plus
  `location` without the country. Verified on 2026-12-10 against recorded responses in
  `fixtures/recorded/mapy-*.json`. Region "kraj Hlavní město Praha" is returned as "Hlavní město Praha".
- **Google Maps links**: parsed locally. Only `maps.app.goo.gl` and `goo.gl/maps/...` are requested
  (HEAD, manual redirects, at most 3 hops, only redirects to Google Maps hosts are accepted).

## Environments and deployment

- Local: `corepack pnpm dev` (stdio via tsx) or `node dist/index.js` after `pnpm build`.
  `.mcp.json` registers it for Claude Code. Without API env variables the server uses fixtures.
- Production (since 2026-12-10): Docker image from `Dockerfile`, started by `compose.yml` in `/opt/mcp`
  on the Hetzner box. The container publishes no port; it joins the reverse proxy's Docker network
  (`PROXY_NETWORK` in the server `.env`). Caddy, which runs in the kopecjan.cz compose project on the
  same host, terminates TLS for `mcp.kopecjan.cz` and proxies to `mcp:3000` (site block in
  `coptchem/kopecjan`, `deploy/Caddyfile`). Env (`MCP_BEARER_TOKEN`, Flatter and Mapy variables)
  lives only in `/opt/mcp/.env` (mode 600); the bearer token and the Flatter service key were
  generated on the servers with `openssl rand -hex 32` and never left them. claude.ai connects as
  a custom connector with sign-in method "API key".
- Deploy or update: `cd /opt/mcp && git pull --ff-only && docker compose up -d --build`, then
  `curl https://mcp.kopecjan.cz/healthz`. Changing `.env` needs `docker compose up -d` (recreates
  the container). Push to `main` only runs CI, nothing deploys automatically.
- CI: `.github/workflows/ci.yml` runs lint (eslint, prettier, dash check), typecheck, tests and build
  on Node 22, then builds the Docker image without pushing it.

## Decisions (short ADR)

| Date       | Decision                                                      | Why                                                                       | Rejected                                                             |
| ---------- | ------------------------------------------------------------- | ------------------------------------------------------------------------- | -------------------------------------------------------------------- |
| 2026-12-09 | Stateless Streamable HTTP, new server per request             | No session state needed for read-only tools, simplest to run behind Caddy | Stateful sessions, SSE legacy transport                              |
| 2026-12-09 | Fixture implementations behind `FlatterClient` and `Geocoder` | Tests without network, offline dev, public repo without credentials       | Mocking fetch per test                                               |
| 2026-12-09 | Output schema with nullable `cell` and `estimate`             | "No data" must be structured too, never a guessed number                  | Throwing an error for no data                                        |
| 2026-12-09 | Pure domain module (`src/domain/`) separate from tools        | Band arithmetic and disposition mapping testable without MCP              | Logic inside tool handlers                                           |
| 2026-12-09 | Mapy.cz as geocoder, Nominatim fallback not yet built         | Best Czech address coverage, free key                                     | Google Geocoding (cost, key handling)                                |
| 2026-12-10 | Own compose project joining the proxy Docker network          | Deploys independent of the website, no port on the host                   | Service inside the kopecjan compose file, host port behind the proxy |
