import { describe, expect, it } from "vitest";

import { loadFixtureValuations } from "../src/fixtures.js";
import { FlatterApiError } from "../src/flatter/client.js";
import { HttpFlatterClient } from "../src/flatter/http-client.js";

const recorded = loadFixtureValuations();
const prague2Flat = recorded.find((c) => c.name.startsWith("byt prodej 2+kk Praha 2"))!;

function clientWith(handler: (url: URL, init: RequestInit) => Response) {
  const calls: { url: URL; init: RequestInit }[] = [];
  const fetchImpl: typeof fetch = (input, init) => {
    const url =
      input instanceof URL ? input : new URL(typeof input === "string" ? input : input.url);
    calls.push({ url, init: init ?? {} });
    return Promise.resolve(handler(url, init ?? {}));
  };
  const client = new HttpFlatterClient({
    baseUrl: "https://flatter.example.invalid/api/v1",
    apiKey: "unit-test-key-value",
    fetch: fetchImpl,
  });
  return { client, calls };
}

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });

describe("HttpFlatterClient", () => {
  it("posts the engine's input (subcategory, names, coordinates, area) with the X-Api-Key header", async () => {
    const { client, calls } = clientWith(() => json(prague2Flat.response));
    const v = await client.estimate({
      transaction: "prodej",
      category: "byt",
      disposition: "2+kk",
      location: {
        pragueDistrict: "Praha 2",
        municipality: "Praha",
        district: "Hlavní město Praha",
        region: "Hlavní město Praha",
      },
      gps: { lat: 50.07552, lon: 14.44141 },
      areaM2: 54,
    });

    const { url, init } = calls[0]!;
    expect(url.pathname).toBe("/api/v1/oceneni");
    expect(init.method).toBe("POST");
    const headers = init.headers as Record<string, string>;
    expect(headers["X-Api-Key"]).toBe("unit-test-key-value");
    expect(headers["Content-Type"]).toBe("application/json");
    expect(JSON.parse(init.body as string)).toEqual({
      kategorie: "byt",
      transakce: "prodej",
      dispozice: "2+kk",
      obec: "Praha",
      okres: "Hlavní město Praha",
      kraj: "Hlavní město Praha",
      gps: { lat: 50.07552, lon: 14.44141 },
      plocha_m2: 54,
    });
    expect(v.estimate?.priceKc).toBe(9_919_753);
    expect(v.search.geoLevel).toBe("gps3");
  });

  it("omits disposition and gps when not given", async () => {
    const { client, calls } = clientWith(() => json(prague2Flat.response));
    await client.estimate({
      transaction: "pronajem",
      category: "dum",
      location: { municipality: "Brno", district: "Brno-město", region: "Jihomoravský kraj" },
      areaM2: 140,
    });
    expect(JSON.parse(calls[0]!.init.body as string)).toEqual({
      kategorie: "dum",
      transakce: "pronajem",
      obec: "Brno",
      okres: "Brno-město",
      kraj: "Jihomoravský kraj",
      plocha_m2: 140,
    });
  });

  it("throws FlatterApiError with the status, the API's message only for HTTP 400, never the URL", async () => {
    const query = {
      transaction: "prodej" as const,
      category: "byt" as const,
      disposition: "1+kk",
      location: { municipality: "Brno", district: "Brno-město", region: "Jihomoravský kraj" },
      areaM2: 30,
    };

    const unauthorized = clientWith(() => json({ chyba: "Neplatný API klíč." }, 401));
    const err401 = await unauthorized.client.estimate(query).catch((e: unknown) => e);
    expect(err401).toBeInstanceOf(FlatterApiError);
    expect((err401 as FlatterApiError).status).toBe(401);
    expect((err401 as FlatterApiError).detail).toBeUndefined();
    expect((err401 as Error).message).not.toContain("example.invalid");
    expect((err401 as Error).message).not.toContain("unit-test-key-value");

    const bad = clientWith(() => json({ chyba: "Pole 'plocha_m2' musí být číslo." }, 400));
    const err400 = await bad.client.estimate(query).catch((e: unknown) => e);
    expect((err400 as FlatterApiError).status).toBe(400);
    expect((err400 as FlatterApiError).detail).toBe("Pole 'plocha_m2' musí být číslo.");

    const limited = clientWith(() => new Response("", { status: 429 }));
    const err429 = await limited.client.estimate(query).catch((e: unknown) => e);
    expect((err429 as FlatterApiError).status).toBe(429);
  });

  it("parses every response recorded from the production API on 2026-12-12", async () => {
    for (const c of recorded) {
      const { client } = clientWith(() => json(c.response));
      const v = await client.estimate({
        transaction: c.match.transaction,
        category: c.match.category,
        ...(c.match.disposition ? { disposition: c.match.disposition } : {}),
        location: { municipality: c.match.municipality, district: "x", region: "y" },
        areaM2: c.match.areaM2,
      });
      expect(v.estimate, c.name).not.toBeNull();
      expect(v.comparables.used, c.name).toBeGreaterThan(0);
    }
  });

  it("rejects an unexpected response shape", async () => {
    const { client } = clientWith(() => json({ cells: [{ nonsense: true }] }));
    await expect(
      client.estimate({
        transaction: "prodej",
        category: "byt",
        disposition: "3+kk",
        location: { municipality: "Brno", district: "Brno-město", region: "Jihomoravský kraj" },
        areaM2: 70,
      }),
    ).rejects.toThrow(/unexpected shape/);
  });
});
