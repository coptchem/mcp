import { readFileSync } from "node:fs";

import { describe, expect, it } from "vitest";

import { HttpFlatterClient, priceContextResponseSchema } from "../src/flatter/http-client.js";

// Response shape taken from flatter-v2 server/services/catalog/price-context.js (2026-12-09).
const prague2Response = {
  mode: "quartile",
  bandPct: 12,
  cells: [
    {
      disposition: "2",
      level: "praha_cast",
      geoId: "Praha 2",
      samples: 143,
      medianM2: 134000,
      lowM2: 118000,
      highM2: 152000,
      medianKc: 7100000,
      lowKc: 6252000,
      highKc: 8053000,
    },
  ],
};

function clientWith(handler: (url: URL, init: RequestInit) => Response) {
  const calls: { url: URL; init: RequestInit }[] = [];
  const fetchImpl: typeof fetch = (input, init) => {
    const url =
      input instanceof URL ? input : new URL(typeof input === "string" ? input : input.url);
    calls.push({ url, init: init ?? {} });
    return Promise.resolve(handler(url, init ?? {}));
  };
  const client = new HttpFlatterClient({
    baseUrl: "https://flatter.example.invalid/api",
    serviceKey: "unit-test-service-value",
    fetch: fetchImpl,
  });
  return { client, calls };
}

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });

describe("HttpFlatterClient", () => {
  it("sends Flatter's query parameters, the Prague city part as district and the bearer key", async () => {
    const { client, calls } = clientWith(() => json(prague2Response));
    const cell = await client.getPriceContext({
      transaction: "prodej",
      category: "byt",
      disposition: "2",
      location: {
        pragueDistrict: "Praha 2",
        municipality: "Praha",
        district: "Hlavní město Praha",
        region: "Hlavní město Praha",
      },
    });

    const { url, init } = calls[0]!;
    expect(url.pathname).toBe("/api/catalog/price-context");
    expect(Object.fromEntries(url.searchParams)).toEqual({
      type: "prodej",
      category: "byt",
      subcategory: "2+kk",
      city: "Praha",
      district: "Praha 2",
      region: "Hlavní město Praha",
    });
    expect((init.headers as Record<string, string>).Authorization).toBe(
      "Bearer unit-test-service-value",
    );
    expect(cell).toEqual({
      level: "praha_cast",
      levelName: "Praha 2",
      disposition: "2",
      samples: 143,
      lowM2: 118000,
      medianM2: 134000,
      highM2: 152000,
    });
  });

  it("uses the district outside Prague and omits subcategory without disposition", async () => {
    const { client, calls } = clientWith(() => json({ mode: "quartile", bandPct: 12, cells: [] }));
    const cell = await client.getPriceContext({
      transaction: "pronajem",
      category: "dum",
      location: { municipality: "Brno", district: "Brno-město", region: "Jihomoravský kraj" },
    });
    const params = Object.fromEntries(calls[0]!.url.searchParams);
    expect(params).toEqual({
      type: "pronajem",
      category: "dum",
      city: "Brno",
      district: "Brno-město",
      region: "Jihomoravský kraj",
    });
    expect(cell).toBeNull();
  });

  it("returns null for an empty cascade and throws on HTTP errors without leaking the URL", async () => {
    const empty = clientWith(() => json({ mode: null, cells: [] }));
    expect(
      await empty.client.getPriceContext({
        transaction: "prodej",
        category: "garaz",
        location: {
          municipality: "Horní Lhota",
          district: "Ostrava-město",
          region: "Moravskoslezský kraj",
        },
      }),
    ).toBeNull();

    const unauthorized = clientWith(() => json({ error: "Invalid token" }, 401));
    await expect(
      unauthorized.client.getPriceContext({
        transaction: "prodej",
        category: "byt",
        disposition: "1",
        location: { municipality: "Brno", district: "Brno-město", region: "Jihomoravský kraj" },
      }),
    ).rejects.toThrow(/HTTP 401$/);
  });

  it("parses the response recorded from the production API on 2026-12-10", async () => {
    const recorded: unknown = JSON.parse(
      readFileSync(
        new URL("../fixtures/recorded/price-context-praha-2-byt-2kk.json", import.meta.url),
        "utf8",
      ),
    );
    expect(priceContextResponseSchema.safeParse(recorded).success).toBe(true);

    const { client } = clientWith(() => json(recorded));
    const cell = await client.getPriceContext({
      transaction: "prodej",
      category: "byt",
      disposition: "2",
      location: {
        pragueDistrict: "Praha 2",
        municipality: "Praha",
        district: "Hlavní město Praha",
        region: "Praha",
      },
    });
    expect(cell).toMatchObject({ level: "praha_cast", levelName: "Praha 2", samples: 430 });
    expect(cell?.medianM2).toBe(199125);
  });

  it("rejects an unexpected response shape", async () => {
    const { client } = clientWith(() => json({ cells: [{ nonsense: true }] }));
    await expect(
      client.getPriceContext({
        transaction: "prodej",
        category: "byt",
        disposition: "3",
        location: { municipality: "Brno", district: "Brno-město", region: "Jihomoravský kraj" },
      }),
    ).rejects.toThrow(/unexpected shape/);
  });
});
