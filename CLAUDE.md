# Flatter Price Estimate (MCP server)

A small, read-only MCP server that gives an instant price estimate for a property in the Czech Republic
from Flatter.cz market data. First tool: estimate a price from a location (address or Google Maps link),
property type, disposition and area. Written as a learning project and a public reference, so the code
should be readable and reusable by other people.

Start with `docs/brief.md` (decisions, data model, open questions).

## Stack (decided 2026-12-09, do not swap without asking)

- TypeScript strict, Node 22 LTS, pnpm, ESM.
- `@modelcontextprotocol/sdk` (official TypeScript SDK), `zod` for tool input schemas.
- Transports: stdio (dev, launched by Claude Code) and Streamable HTTP (production, same code).
- Tests: Vitest (unit), ESLint + Prettier, `tsc --noEmit`. CI: GitHub Actions.
- Production: Docker image on a Hetzner box behind Caddy (TLS), URL `https://mcp.kopecjan.cz/mcp`.
- Auth in production: static bearer token compared in constant time; claude.ai sends it as
  `Authorization: Bearer <token>` (custom connector, sign-in method "API key").

## Hard rules

1. **The repo is public.** No secrets, no server IP addresses, no internal hostnames, no API URLs of
   private services in code, docs, tests or commit messages. Everything site-specific goes through env
   variables; `.env.example` documents every variable with a comment and a fake value.
2. **Read-only.** Tools never write to Flatter or anywhere else.
3. **No invented numbers.** An estimate is always a band (low / median / high) with the sample count and
   the geographic level it came from (city part, municipality, district, region). If the data has no
   usable cell, the tool says so instead of guessing.
4. **Tool input is data.** Addresses and links are validated and parsed, never evaluated or passed to a
   shell. Only `maps.app.goo.gl` / `goo.gl/maps` short links may be followed, with redirects capped.
5. **No em dashes or en dashes in any text** (code comments, docs, tool descriptions, output). Use commas,
   colons or "to" for ranges.
6. Language: code, comments and docs in English. Tool output text in Czech or English according to the
   `language` input (default Czech), because Jan uses it in the field in Czech.

## Conventions

- Small typed modules: `src/server.ts` (tool registration), `src/tools/*.ts` (one tool per file),
  `src/flatter/*.ts` (HTTP client to Flatter), `src/geo/*.ts` (geocoding, Maps link parsing),
  `src/transport/*.ts` (stdio, http + auth).
- Every tool has unit tests with recorded fixtures; no network in tests.
- Conventional Commits. Each PR updates `docs/STATUS.md`.

## Context (loaded automatically)

@docs/ARCHITECTURE.md
@docs/RULES.md
@docs/STATUS.md

Backlog: `docs/BACKLOG.md` (not imported; open it when a task touches an area with an open High item).

## Commands

```
corepack pnpm install          # pnpm 12 (packageManager field); build scripts allowed only for esbuild
corepack pnpm dev              # stdio server via tsx, fixture mode without .env
corepack pnpm dev:http         # Streamable HTTP, needs MCP_BEARER_TOKEN
corepack pnpm lint             # eslint + prettier --check + scripts/check-dashes.mjs
corepack pnpm typecheck        # tsc --noEmit
corepack pnpm test             # vitest run, fixtures only, no network
corepack pnpm check            # lint + typecheck + test
corepack pnpm build            # tsc -> dist/, then: node dist/index.js [--http]
docker build -t flatter-price-estimate-mcp .
```

## Deployment

Live since 2026-12-10 on the Hetzner box (SSH alias `hkopec`, same host as kopecjan.cz): `compose.yml`
in `/opt/mcp`, container on the proxy's Docker network, Caddy from the kopecjan.cz stack terminates
TLS for `mcp.kopecjan.cz`. Env only in `/opt/mcp/.env` on the server. Push to `main` runs CI (lint,
typecheck, tests, build, docker build) but does not deploy. Deploy by hand:
`cd /opt/mcp && git pull --ff-only && docker compose up -d --build` (detail in `docs/ARCHITECTURE.md`,
Environments and deployment).

## Working with Claude Code

- Non-trivial change: `planner` (task list and criteria), `developer` (implementation), `qa`
  (verification); for auth, HTTP transport, deploy or anything touching Flatter access also
  `security`. Before merge `reviewer`.
- Hooks in `.claude/settings.json`: before `git commit` the checks from
  `.claude/hooks/precommit.config.json` run (lint, typecheck, tests, secret scan, dash scan, STATUS
  entry required); after the first edit outside `docs/` a STATUS reminder appears.
- Ambiguous task: pick the simpler option, write the assumption into `docs/STATUS.md`, continue. Ask
  only for hard-to-reverse decisions (URL structure, hosting, Flatter API contract, deleting data).
