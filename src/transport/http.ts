import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/streamableHttp.js";

import { createServer as createHttpServer } from "node:http";
import type { IncomingMessage, Server, ServerResponse } from "node:http";

import { bearerTokenMatches, extractBearerToken } from "./auth.js";

export interface HttpTransportOptions {
  host: string;
  port: number;
  /** Static bearer token. The server refuses to start without one. */
  bearerToken: string;
  /** Builds a fresh McpServer per request (stateless Streamable HTTP). */
  createMcpServer: () => McpServer;
  path?: string;
}

/**
 * Production transport: Streamable HTTP in stateless mode behind a reverse proxy that terminates
 * TLS. Every request must carry the bearer token; GET /healthz is open for uptime checks.
 */
export function createHttpApp(options: HttpTransportOptions): Server {
  const path = options.path ?? "/mcp";
  if (!options.bearerToken) throw new Error("HTTP transport requires a bearer token");

  return createHttpServer((req, res) => {
    void handle(req, res).catch((err: unknown) => {
      console.error(`[${new Date().toISOString()}] unhandled error`, err);
      if (!res.headersSent) sendJson(res, 500, { error: "internal_error" });
    });
  });

  async function handle(req: IncomingMessage, res: ServerResponse): Promise<void> {
    const url = new URL(req.url ?? "/", "http://localhost");

    if (req.method === "GET" && url.pathname === "/healthz") {
      sendJson(res, 200, { status: "ok" });
      return;
    }
    if (url.pathname !== path) {
      sendJson(res, 404, { error: "not_found" });
      return;
    }
    if (!bearerTokenMatches(extractBearerToken(req.headers.authorization), options.bearerToken)) {
      res.setHeader("WWW-Authenticate", 'Bearer realm="mcp"');
      sendJson(res, 401, { error: "unauthorized" });
      return;
    }

    const server = options.createMcpServer();
    const transport = new StreamableHTTPServerTransport({});
    res.on("close", () => {
      void transport.close();
      void server.close();
    });
    await server.connect(transport);
    await transport.handleRequest(req, res);
  }
}

export function runHttp(options: HttpTransportOptions): Promise<Server> {
  const app = createHttpApp(options);
  return new Promise((resolve) => {
    app.listen(options.port, options.host, () => {
      console.error(
        `[${new Date().toISOString()}] MCP server listening on http://${options.host}:${String(options.port)}${options.path ?? "/mcp"}`,
      );
      resolve(app);
    });
  });
}

function sendJson(res: ServerResponse, status: number, body: unknown): void {
  res.writeHead(status, { "Content-Type": "application/json" });
  res.end(JSON.stringify(body));
}
