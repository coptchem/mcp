# Status: Flatter Price Estimate MCP server

Imported into every session, so it stays small on purpose. One entry per day, under 2 000 characters:
what changed, where the detail is, what stays open. Longer analysis belongs in topical docs.

## What runs

Production: `https://mcp.kopecjan.cz/mcp` (Docker Compose in `/opt/mcp` on the Hetzner box, Caddy
from the kopecjan.cz stack, bearer token). Real estimates from the Flatter backend's valuation API
(`POST /oceneni`, API key bound to this server's IP), real geocoding via Mapy.cz. Connected to Jan's claude.ai account as a custom connector (API key, Authorization: Bearer)
and used from the web and the phone. Locally: stdio against fixtures.

## Open items

| Since      | What                                              | Detail                                                                                                                              |
| ---------- | ------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------- |
| 2026-12-09 | `nearby_listings` tool (next session starts here) | `docs/brief.md` tool 2, `docs/BACKLOG.md`; data source must be the backend valuation API (`GET /api/v1/inzeraty`), not `flatter-v2` |

## Changelog

### 2026-12-15 (push)

- Commit `eb1f8ee` (valuation API) pushed to `main`; `.env.example` follows with the renamed
  `FLATTER_API_KEY` and the `…/api/v1` base URL. Not deployed: the container on the server still runs
  `ea1cefc` against `flatter-v2` until the backend fix is finished and `/opt/mcp/.env` carries the new
  key and base URL. Then: `git pull --ff-only && docker compose up -d --build`, verify via connector.

### 2026-12-12 (valuation API)

- Data source switched from the frontend's `GET /api/catalog/price-context` (one `price_map_agg`
  cell, area times median) to the backend's `POST /api/v1/oceneni`: a real valuation with
  comparables from a 3 km circle outwards, outlier trimming, live and withdrawn listings, asking to
  realized discount, interquartile range and a reliability score. Decision of Jan: the frontend is
  a client of the backend and must not serve data to other machines; the service key in
  `flatter-v2` is removed in the same change set (frontend commit of the same day).
- Rewritten: `src/flatter/*` (`estimate(query)`, `HttpFlatterClient` POST with `X-Api-Key`,
  `parse.ts` zod schema, fixture client over `fixtures/valuations.json`, 7 real responses recorded
  on 2026-12-12), `src/domain/disposition.ts` (flats pass through as stored, `6+` as `6-a-vice`,
  house types `rodinny`, `chata-chalupa`, `ostatni` now accepted, land types as before),
  `src/domain/estimate.ts` (rounding only), `src/domain/text.ts`, `src/tools/estimate-price.ts`
  (new output: estimate, comparables, search, caveats; engine warnings and reliability reasons pass
  through in Czech). Env: `FLATTER_API_KEY` replaces `FLATTER_SERVICE_KEY`, `FLATTER_API_BASE_URL`
  now points at the backend `…/api/v1`. 56 tests, `pnpm check` green.
- Example (fixtures): Praha 2 flat 2+kk 54 m2: 9 920 000 CZK, range 8.47 to 11.43 million,
  reliability 90/100, 860 comparables within 3 km. Úpice family house 120 m2: 3 050 000 CZK, range
  2.35 to 4.09 million, 32 comparables (the old cell gave 2.06 to 3.19 million from 82 mixed rows).
- Deployed 2026-12-15 16:24 UTC on the server (`git pull`, `docker compose up -d --build`, healthy, no
  fixture fallback). Verified through the claude.ai connector: Úpice house 120 m2 now returns the
  engine result (42 comparables within 3 km, 2 990 000 CZK, range 2.08 to 3.80 million, reliability
  56). Backend side the key lives in the `valuation_api_key` table (hash, limit 60/min, bound to this
  server's IP). Open item "house subtype cell" closed by this change.

### 2026-12-11 (house caveat)

- Open question 1 answered by the backend audit (`analyticsreal.com`, `docs/AUDIT_PLOCHA_DOMU.md`):
  house CZK/m2 is floor area. Since 2026-12-11 the backend keeps plot area in `land_area`, filters
  houses whose area equals the plot or is under 3 000 CZK/m2, and publishes house cells by subtype.
- `caveatHouseArea` (cs, en) rewritten: no longer "not verified", now states the floor area basis and
  that the cell mixes family houses, cottages and other buildings (the tool still reads the cell
  without subtype). Test added in `tests/estimate-price.tool.test.ts`. BACKLOG High item done.
- Open: read the subtype cell (rodinny, chata-chalupa, ostatni) once `flatter-v2` price-context
  exposes it; the caveat about mixed types can then go.

### 2026-12-10 (connector)

- Jan added the custom connector in claude.ai (Settings, Connectors, Add custom connector; URL with
  `/mcp`, sign-in method API key sent as `Authorization: Bearer`). Status "connected", estimates
  work in chat. Milestone 1 of the brief (`estimate_price` live for Jan) is done.
- Next session: `nearby_listings` (what is for sale or rent around a point, also the comparables
  tool). Start from `docs/brief.md` tool 2 and the BACKLOG Medium item: decide `catalog/search` vs
  a dedicated endpoint, add `searchListings` to `FlatterClient`, fixture listings, the tool, tests.
  The service key already covers `GET /api/catalog/search`.

### 2026-12-10 (Mapy.cz)

- Jan set `MAPY_API_KEY` on the server; real addresses (Brno, Praha, Jihlava) resolve. Two mapping
  bugs seen in the live output and fixed: the label showed Mapy's type word "Adresa" (now `name` plus
  `location`, "Veveří 331/95, Brno - Veveří") and Prague's region came back as "kraj Hlavní město
  Praha" (prefix stripped, "Kraj Vysočina" kept). Real geocode and rgeocode responses recorded in
  `fixtures/recorded/mapy-*.json`, `tests/mapy-geocoder.test.ts` rewritten on them (49 tests).
  BACKLOG High item for the Mapy.cz mapping closed.
- Process gap found: the pre-commit hook runs before the command, so staging and committing in one
  Bash command skipped every check (an unformatted `docs/BACKLOG.md` reached `main`, CI caught it).
  The hook now denies `git add` combined with the commit; stage first, commit in a separate command.

### 2026-12-10 (deploy)

- Flatter side: `FLATTER_SERVICE_KEY` generated on the Flatter server into its `.env`, API restarted;
  verified 401 without key, 401 with a wrong key, 200 for `search` and `price-context` with the key.
  One real `price-context` response recorded into `fixtures/recorded/` and parsed by a new test.
- MCP side: `compose.yml` (own compose project, joins the proxy's network via `PROXY_NETWORK`, no
  host port, 256 MB limit), `/opt/mcp/.env` on the server with a generated `MCP_BEARER_TOKEN`, the
  service key copied server to server over SSH (never shown in the session), Caddy site block
  `mcp.kopecjan.cz` added in the `coptchem/kopecjan` repo. Procedure in `docs/ARCHITECTURE.md`.
- Verified live: `GET /healthz` 200, `POST /mcp` 401 without or with a wrong token, 404 elsewhere,
  HTTP 308 to HTTPS, HSTS on, Let's Encrypt certificate issued. With the token: `initialize`,
  `tools/list` (2 tools) and `estimate_price` for the fixture address in Praha 2 returned the real
  cell (`praha_cast`, 430 samples) and a band in CZK. Caddy gotcha (bind-mounted Caddyfile keeps
  the old inode after `git pull`) is documented in the kopecjan `compose.yml`.
- Open: `MAPY_API_KEY` (geocoder on fixtures until then), claude.ai connector, `nearby_listings`.

### 2026-12-09 (Flatter contract)

- Service key added on the Flatter side (`flatter-v2` commit `6ba0d02`, not yet deployed):
  `GET /api/catalog/search` and `price-context` accept `Authorization: Bearer <FLATTER_SERVICE_KEY>`.
- `HttpFlatterClient` rewritten to the real contract (`type`, `category`, `subcategory`, `city`,
  `district`, `region`; response `cells[]`), 4 new tests with the response shape from the server
  source. Detail in `docs/ARCHITECTURE.md`, Interfaces. Open: record one real response after deploy,
  `mode: band` caveat (BACKLOG Low).
- Waiting on Jan: generate the key, put it into `.env` on the Flatter server and the MCP server,
  deploy `flatter-v2` (push to `main`).

### 2026-12-09 (scaffold)

- Project scaffolded: pnpm 12, TypeScript 5.9 strict, ESM, `@modelcontextprotocol/sdk` 1.32, zod 4,
  Vitest 5, ESLint 10 + Prettier, GitHub Actions CI, Dockerfile, `.env.example`, `.mcp.json`.
- Tools `estimate_price` and `resolve_location` implemented end to end against fixtures: Google Maps
  link parsing (full, place, `@`, `!3d!4d`, short links with capped redirects), Mapy.cz geocoder,
  Flatter HTTP client with service key, fixture clients replaying the price-context cascade, band
  arithmetic, Czech and English output, caveats, nullable structured output for "no data".
- Transports: stdio (dev) and stateless Streamable HTTP with constant-time bearer check and
  `/healthz` (prod). Smoke test over stdio returned a Prague 2+kk estimate from fixtures.
- Repo layer: `docs/ARCHITECTURE.md`, `docs/RULES.md`, `docs/BACKLOG.md`, `.claude/settings.json`
  with pre-commit hook (lint, typecheck, tests, secret and dash scan, STATUS entry required) and
  STATUS reminder hook. `scripts/check-dashes.mjs` enforces hard rule 5.
- Verified: `pnpm lint`, `pnpm typecheck`, `pnpm test` (39 tests), `pnpm build` all green.
- Assumptions made without asking: MIT license; Flatter query parameter names; Mapy.cz response
  shape; minimum 5 samples in fixture mode. All listed in `docs/BACKLOG.md`.
- First commit pushed to `coptchem/mcp` (code, docs, top-level config). Repo dotfiles (`.gitignore`,
  `.github/`, `.claude/`, `.mcp.json`, `.env.example`, editor and formatter config) follow in a
  separate chore commit. Next: the service-key change in `flatter-v2`, then deploy (Docker, Caddy,
  connector), then `nearby_listings`.

### 2026-12-09 (brief)

- Decisions and data analysis written down in `docs/brief.md`, `CLAUDE.md` created. No code yet.
- Added tool 2 `nearby_listings` (what is for sale or rent around me) to the brief after Jan asked
  for it; it also serves as the comparables tool.
