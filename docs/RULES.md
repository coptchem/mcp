# Rules and conventions: Flatter Price Estimate MCP server

Conventions specific to this codebase. General rules (git, production, tests) live in Jan's shared
`~/.claude/CLAUDE.md`; project hard rules are in `CLAUDE.md`.

## Language and style

- Code, identifiers, comments and docs in English. Tool output text in Czech or English according to
  the `language` input (default `cs`), strings live in `src/domain/text.ts` only.
- Formatting by Prettier, lint by ESLint (`typescript-eslint` strict + stylistic, type-checked).
  No `eslint-disable` without a comment giving the reason.
- No em dashes or en dashes anywhere (`node scripts/check-dashes.mjs`, part of `pnpm lint` and of
  the pre-commit hook).
- `console.log` is forbidden in `src/`: stdout is the MCP channel in stdio mode. Diagnostics go to
  `console.error`.

## Structure

```
src/index.ts        entry point only: env, wiring, transport choice. No logic.
src/config.ts       the only module that reads process.env.
src/server.ts       McpServer creation and tool registration. No business logic.
src/tools/          one tool per file: zod input/output shape, tool metadata, handler(input, deps).
src/domain/         pure functions, no I/O, no SDK imports. Fully unit tested.
src/flatter/        FlatterClient interface + implementations. Response parsing with zod.
src/geo/            Geocoder interface + implementations, Maps link parsing, resolveLocation.
src/transport/      stdio, Streamable HTTP server, bearer auth helpers.
src/fixtures.ts     loads fixtures/*.json for tests and fixture mode.
fixtures/           recorded data. Fake but realistic values; never real credentials or hosts.
tests/              Vitest, mirrors src by topic. tests/helpers/ has the in-memory MCP client.
scripts/            repo maintenance scripts (check-dashes).
```

- A tool handler receives `ToolDeps` (`src/tools/deps.ts`) and nothing else from the outside world.
  New external dependency = new interface in its own module + fixture implementation + entry in
  `ToolDeps`.
- Tool results: text for the user plus `structuredContent` matching the output schema. "No data" is
  a normal result with `null` fields, never a guessed value and never an exception.

## Configuration

- All configuration from env through `loadConfig()` in `src/config.ts`. No `process.env` elsewhere.
- Missing optional variables switch to fixture implementations and log one line to stderr. Missing
  required variables (`MCP_BEARER_TOKEN` in HTTP mode) stop the process with a clear message.
- `.env.example` documents every variable with a comment and a fake value.

## External calls

- `fetch` only inside `src/flatter/http-client.ts`, `src/geo/mapy-geocoder.ts` and
  `src/geo/maps-link.ts` (short links). Every call has `AbortSignal.timeout`.
- Only `maps.app.goo.gl` and `goo.gl/maps/...` may be requested from user input, with manual
  redirects capped at 3 hops. Any other host in a link is rejected without a request.
- Error messages never include request URLs (they would leak the private Flatter host).

## Logging

- `console.error` with an ISO timestamp prefix for lifecycle messages. No request bodies, no tokens,
  no API keys, no full addresses in logs.

## Tests

- Unit tests in `tests/`, run in pre-commit (`pnpm vitest run`), no network, no filesystem outside
  `fixtures/`. `tests/helpers/deps.ts` provides `rejectAllFetch` so any network attempt fails loudly.
- MCP level tests use `InMemoryTransport` with a real `Client`, so schemas and annotations are tested
  as the client sees them.
- Fixture data changes are reviewed like code: they are the ground truth for the cascade logic.
- A test that stopped being valid after a behaviour change is deleted or rewritten in the same commit.
  `skip` only with a reference to a `docs/BACKLOG.md` item.

## Security and production

- Static bearer token compared in constant time (`src/transport/auth.ts`). No token = 401, wrong
  path = 404, `GET /healthz` open. TLS is Caddy's job, the Node process listens on localhost or inside
  the container only.
- Tool input validated by zod before any handler code runs. Links parsed with `URL`, never evaluated.
- Deploy: see `CLAUDE.md`, section Deployment. No manual changes on the server outside that procedure.

## Backlog Rule

A problem found but not fixed now goes to `docs/BACKLOG.md` with a priority (Critical, High, Medium,
Low), a date and one sentence saying where and why.
