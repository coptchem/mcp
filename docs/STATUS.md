# Status: Flatter Price Estimate MCP server

Imported into every session, so it stays small on purpose. One entry per day, under 2 000 characters:
what changed, where the detail is, what stays open. Longer analysis belongs in topical docs.

## What runs

Nothing deployed yet. The server runs locally on stdio against fixtures (`node dist/index.js`) or
real APIs with `.env`. Production target: Docker + Caddy on the Hetzner box, `mcp.kopecjan.cz`.

## Open items

| Since      | What                                                                         | Detail                                         |
| ---------- | ---------------------------------------------------------------------------- | ---------------------------------------------- |
| 2026-12-09 | Deploy `flatter-v2` with the service key, put the key into both `.env` files | `docs/STATUS.md` 2026-12-09 (Flatter contract) |
| 2026-12-09 | Verify Mapy.cz response mapping with recorded responses                      | `docs/BACKLOG.md` (High)                       |
| 2026-12-09 | House CZK/m2 basis (floor vs plot area)                                      | `docs/brief.md` open question 1                |
| 2026-12-09 | `nearby_listings` tool                                                       | `docs/brief.md` tool 2, `docs/BACKLOG.md`      |
| 2026-12-09 | Deploy: Docker image on the server, Caddy route, claude.ai connector         | `docs/ARCHITECTURE.md`                         |

## Changelog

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
