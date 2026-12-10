# Flatter Price Estimate (MCP server)

A small, read-only [MCP](https://modelcontextprotocol.io) server that gives an instant price band for
a property in the Czech Republic from [Flatter.cz](https://flatter.cz) market data. Share a Google Maps
link or type an address into Claude, add the property type, disposition and area, and get a low /
median / high estimate with the sample count and the geographic level it came from.

Written as a learning project and a public reference for building an MCP server in TypeScript with
the official SDK: stdio for development, Streamable HTTP with a bearer token for production, fixtures
instead of network in tests.

## Tools

| Tool               | What it does                                                                                                                                                                                                                                                                |
| ------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `estimate_price`   | Location (address or Google Maps link), transaction, category, area in m2, disposition for flats. Returns the resolved location, the price cell used (level, samples), CZK per m2 band and the estimate band in CZK, plus caveats. Says plainly when no usable data exists. |
| `resolve_location` | Address or Google Maps link to coordinates plus municipality, district, region and Prague city part.                                                                                                                                                                        |

Planned: `nearby_listings` (what is for sale or rent around a point, also used as comparables). See
`docs/brief.md`.

## Quick start

```bash
corepack pnpm install
corepack pnpm check        # lint, typecheck, tests (fixtures only, no network)
corepack pnpm build
node dist/index.js         # stdio transport
```

Without `FLATTER_API_BASE_URL`, `FLATTER_SERVICE_KEY` and `MAPY_API_KEY` the server runs on the
recorded fixtures in `fixtures/`, so the whole flow can be tried without any credentials. Copy
`.env.example` to `.env` for real data. `.mcp.json` registers the built server for Claude Code.

Production: `node dist/index.js --http` (or the Docker image, see `compose.yml`) serves `POST /mcp`
behind a reverse proxy that terminates TLS. Every request must carry
`Authorization: Bearer <MCP_BEARER_TOKEN>`; `GET /healthz` is open.

## Layout

```
src/index.ts          entry point, picks transport and real or fixture clients from env
src/server.ts         MCP server, tool registration
src/tools/            one file per tool
src/domain/           pure logic: disposition mapping, band arithmetic, output text (cs / en)
src/flatter/          Flatter client interface, HTTP client, fixture client
src/geo/              Google Maps link parsing, Mapy.cz geocoder, fixture geocoder
src/transport/        stdio, Streamable HTTP, bearer auth
fixtures/             recorded data for tests and offline development
docs/                 brief, architecture, rules, status, backlog
```

## Rules in short

- Read-only. Tools never write anywhere.
- No invented numbers: every estimate is a band with the sample count and the level it came from.
- Tool input is data. Links are parsed, never followed, except `maps.app.goo.gl` and `goo.gl/maps`
  with a capped redirect count.
- No secrets, hosts or private URLs in the repo. Everything site-specific comes from env.

## License

MIT, see `LICENSE`.
