import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";

import { loadFixtureCells, loadFixtureLocations } from "../../src/fixtures.js";
import { FixtureFlatterClient } from "../../src/flatter/fixture-client.js";
import { FixtureGeocoder } from "../../src/geo/fixture-geocoder.js";
import { createServer } from "../../src/server.js";
import type { ToolDeps } from "../../src/tools/deps.js";

export function fixtureDeps(overrides: Partial<ToolDeps> = {}): ToolDeps {
  return {
    flatter: new FixtureFlatterClient(loadFixtureCells(), { minSamples: 5 }),
    geocoder: new FixtureGeocoder(loadFixtureLocations()),
    fetch: rejectAllFetch,
    ...overrides,
  };
}

/** Tests must not touch the network. Any attempt fails loudly. */
export const rejectAllFetch: typeof fetch = () =>
  Promise.reject(new Error("network access is not allowed in tests"));

/** Connects a real MCP client to the server over an in-memory transport. */
export async function connectedClient(deps: ToolDeps = fixtureDeps()): Promise<Client> {
  const server = createServer(deps);
  const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair();
  await server.connect(serverTransport);
  const client = new Client({ name: "test-client", version: "0.0.0" });
  await client.connect(clientTransport);
  return client;
}

export function textOf(result: unknown): string {
  const blocks = ((result as { content?: unknown }).content ?? []) as {
    type: string;
    text?: string;
  }[];
  return blocks
    .filter((b) => b.type === "text")
    .map((b) => b.text ?? "")
    .join("\n");
}
