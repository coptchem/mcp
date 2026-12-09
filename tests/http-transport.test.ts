import type { AddressInfo } from "node:net";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { createServer } from "../src/server.js";
import { createHttpApp } from "../src/transport/http.js";
import { fixtureDeps } from "./helpers/deps.js";

const TEST_BEARER = "unit-test-bearer-value";
const app = createHttpApp({
  host: "127.0.0.1",
  port: 0,
  bearerToken: TEST_BEARER,
  createMcpServer: () => createServer(fixtureDeps()),
});
let base = "";

beforeAll(async () => {
  await new Promise<void>((resolve) => app.listen(0, "127.0.0.1", resolve));
  base = `http://127.0.0.1:${String((app.address() as AddressInfo).port)}`;
});
afterAll(() => {
  return new Promise<void>((resolve) => {
    app.close(() => {
      resolve();
    });
  });
});

describe("HTTP transport", () => {
  it("answers the health check without a token", async () => {
    const res = await fetch(`${base}/healthz`);
    expect(res.status).toBe(200);
  });

  it("rejects requests without or with a wrong bearer token", async () => {
    const noToken = await fetch(`${base}/mcp`, { method: "POST", body: "{}" });
    expect(noToken.status).toBe(401);
    const wrong = await fetch(`${base}/mcp`, {
      method: "POST",
      headers: { Authorization: "Bearer wrong" },
      body: "{}",
    });
    expect(wrong.status).toBe(401);
  });

  it("returns 404 for other paths", async () => {
    const res = await fetch(`${base}/other`, {
      headers: { Authorization: `Bearer ${TEST_BEARER}` },
    });
    expect(res.status).toBe(404);
  });

  it("completes an initialize request with the right token", async () => {
    const res = await fetch(`${base}/mcp`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${TEST_BEARER}`,
        "Content-Type": "application/json",
        Accept: "application/json, text/event-stream",
      },
      body: JSON.stringify({
        jsonrpc: "2.0",
        id: 1,
        method: "initialize",
        params: {
          protocolVersion: "2025-06-18",
          capabilities: {},
          clientInfo: { name: "test", version: "0.0.0" },
        },
      }),
    });
    expect(res.status).toBe(200);
    const body = await res.text();
    expect(body).toContain('"serverInfo"');
    expect(body).toContain("flatter-price-estimate");
  });
});
