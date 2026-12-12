import { describe, expect, it } from "vitest";

import { FlatterApiError } from "../src/flatter/client.js";
import type { FlatterClient } from "../src/flatter/client.js";
import { connectedClient, fixtureDeps, textOf } from "./helpers/deps.js";

describe("estimate_price over MCP", () => {
  it("lists both tools with read-only annotations", async () => {
    const client = await connectedClient();
    const { tools } = await client.listTools();
    expect(tools.map((t) => t.name).sort()).toEqual(["estimate_price", "resolve_location"]);
    for (const tool of tools) expect(tool.annotations?.readOnlyHint).toBe(true);
  });

  it("values a Prague flat in Czech from an address", async () => {
    const client = await connectedClient();
    const result = await client.callTool({
      name: "estimate_price",
      arguments: {
        location: "Korunní 1200/12, Praha 2",
        category: "byt",
        disposition: "2+kk",
        area_m2: 54,
      },
    });
    expect(result.isError).toBeFalsy();
    const text = textOf(result);
    expect(text).toContain("Odhad ceny: prodej, byt, 2+kk, 54 m2");
    expect(text).toContain(
      "Odhad: 9\u00a0920\u00a0000 Kč (rozpětí 8\u00a0470\u00a0000 Kč až 11\u00a0430\u00a0000 Kč), 183\u00a0700 Kč/m2",
    );
    expect(text).toContain("Nabídková cena: 10\u00a0340\u00a0000 Kč, 191\u00a0500 Kč/m2");
    expect(text).toContain("Spolehlivost: vysoká (90/100)");
    expect(text).toContain(
      "Srovnatelné: 860 inzerátů (414 aktivních, 446 stažených), 22 extrémů vyřazeno, okruh 3 km od adresy, přesná dispozice, plocha ±35 %",
    );
    expect(text).toContain("nabídkových cen");
    expect(text).not.toMatch(/[\u2013\u2014]/);
    expect(result.structuredContent).toMatchObject({
      location: { pragueDistrict: "Praha 2" },
      estimate: {
        areaM2: 54,
        priceKc: 9_920_000,
        lowKc: 8_470_000,
        highKc: 11_430_000,
        askingPriceKc: 10_340_000,
        pricePerM2Kc: 183_700,
        method: "per_m2",
        reliability: { score: 90, band: "vysoka" },
      },
      comparables: { used: 860, active: 414, withdrawn: 446 },
      search: { geoLevel: "gps3", dispositionStep: "presna" },
    });
  });

  it("works from a Google Maps link and answers in English", async () => {
    const client = await connectedClient();
    const result = await client.callTool({
      name: "estimate_price",
      arguments: {
        location: "https://www.google.com/maps/@50.0755,14.4414,17z",
        transaction: "pronajem",
        category: "byt",
        disposition: "2+1",
        area_m2: 50,
        language: "en",
      },
    });
    expect(result.isError).toBeFalsy();
    const text = textOf(result);
    expect(text).toContain("Price estimate: rent, flat, 2+1, 50 m2");
    expect(text).toContain("Estimate: CZK 20,700 (range CZK 18,700 to CZK 23,400), 414 CZK/m2");
    expect(text).toContain("Reliability: high (98/100)");
    expect(text).toContain("asking prices");
  });

  it("explains a house without subtype and the floor area basis", async () => {
    const client = await connectedClient();
    const result = await client.callTool({
      name: "estimate_price",
      arguments: { location: "náměstí Svobody 1, Brno", category: "dum", area_m2: 140 },
    });
    expect(result.isError).toBeFalsy();
    const text = textOf(result);
    expect(text).toContain("Spolehlivost: střední (60/100)");
    expect(text).toContain("rodinné domy, chaty i ostatní objekty");
    expect(text).toContain("plocha užitná");
    expect(text).toContain("velký rozptyl cen");
    expect(text).not.toContain("není ověřeno");
  });

  it("values a family house with its subtype and no mixed-types caveat", async () => {
    const client = await connectedClient();
    const result = await client.callTool({
      name: "estimate_price",
      arguments: {
        location: "Úpice",
        category: "dum",
        disposition: "rodinny",
        area_m2: 120,
      },
    });
    expect(result.isError).toBeFalsy();
    const text = textOf(result);
    expect(text).toContain("Odhad ceny: prodej, dům, rodinny, 120 m2");
    expect(text).toContain("Odhad: 3\u00a0050\u00a0000 Kč");
    expect(text).toContain("32 inzerátů (6 aktivních, 26 stažených)");
    expect(text).not.toContain("Typ domu nebyl zadán");
  });

  it("reports the fallback level, the engine's reasons and unpriced attributes as caveats", async () => {
    const client = await connectedClient();
    const result = await client.callTool({
      name: "estimate_price",
      arguments: {
        location: "Hlavní 1, Horní Lhota",
        transaction: "pronajem",
        category: "komercni",
        area_m2: 5000,
        attributes: { floor: 1, parking: true },
      },
    });
    expect(result.isError).toBeFalsy();
    const text = textOf(result);
    expect(text).toContain("Spolehlivost: nízká (18/100)");
    expect(text).toContain("srovnatelné pochází z úrovně: kraj");
    expect(text).toContain("málo srovnatelných (5)");
    expect(text).toContain("floor, parking");
    expect(result.structuredContent).toMatchObject({
      search: { geoLevel: "kraj" },
      estimate: { priceKc: 475_000, reliability: { band: "nizka" } },
    });
  });

  it("says plainly when the data is too thin instead of guessing", async () => {
    const client = await connectedClient();
    const result = await client.callTool({
      name: "estimate_price",
      arguments: { location: "Hlavní 1, Horní Lhota", category: "garaz", area_m2: 20 },
    });
    expect(result.isError).toBeFalsy();
    expect(textOf(result)).toContain("dostatek srovnatelných");
    expect(result.structuredContent).toMatchObject({
      location: { municipality: "Horní Lhota" },
      estimate: null,
      comparables: { used: 0 },
    });
  });

  it("returns an error for a flat without disposition, a wrong subtype and an unknown address", async () => {
    const client = await connectedClient();
    const noDisposition = await client.callTool({
      name: "estimate_price",
      arguments: { location: "Korunní 1200/12, Praha 2", category: "byt", area_m2: 54 },
    });
    expect(noDisposition.isError).toBe(true);
    expect(textOf(noDisposition)).toContain("dispozici");

    const wrongSubtype = await client.callTool({
      name: "estimate_price",
      arguments: { location: "Úpice", category: "garaz", disposition: "ostatni", area_m2: 20 },
    });
    expect(wrongSubtype.isError).toBe(true);
    expect(textOf(wrongSubtype)).toContain("nepatří");

    const unknown = await client.callTool({
      name: "estimate_price",
      arguments: { location: "Nikde 999, Nikdeov", category: "dum", area_m2: 120 },
    });
    expect(unknown.isError).toBe(true);
    expect(textOf(unknown)).toContain("nepodařilo najít");
  });

  it("hides API failures behind a plain message and shows validation messages of the API", async () => {
    const failing: FlatterClient = {
      estimate: () => Promise.reject(new FlatterApiError(503)),
    };
    const down = await (
      await connectedClient(fixtureDeps({ flatter: failing }))
    ).callTool({
      name: "estimate_price",
      arguments: { location: "Úpice", category: "dum", area_m2: 120 },
    });
    expect(down.isError).toBe(true);
    expect(textOf(down)).toContain("neodpovídá");
    expect(textOf(down)).not.toContain("503");

    const rejecting: FlatterClient = {
      estimate: () => Promise.reject(new FlatterApiError(400, "Pole 'plocha_m2' musí být číslo.")),
    };
    const rejected = await (
      await connectedClient(fixtureDeps({ flatter: rejecting }))
    ).callTool({
      name: "estimate_price",
      arguments: { location: "Úpice", category: "dum", area_m2: 120, language: "en" },
    });
    expect(rejected.isError).toBe(true);
    expect(textOf(rejected)).toContain("rejected the input: Pole 'plocha_m2'");
  });

  it("rejects invalid input through the schema", async () => {
    const client = await connectedClient();
    const result = await client.callTool({
      name: "estimate_price",
      arguments: { location: "Korunní 1200/12, Praha 2", category: "byt", area_m2: -5 },
    });
    expect(result.isError).toBe(true);
  });
});

describe("resolve_location over MCP", () => {
  it("resolves an address to administrative names", async () => {
    const client = await connectedClient();
    const result = await client.callTool({
      name: "resolve_location",
      arguments: { location: "náměstí Svobody 1, Brno", language: "en" },
    });
    expect(result.structuredContent).toMatchObject({
      municipality: "Brno",
      district: "Brno-město",
      region: "Jihomoravský kraj",
    });
    expect(textOf(result)).toContain("District: Brno-město");
  });

  it("rejects a link to another site without fetching it", async () => {
    const client = await connectedClient();
    const result = await client.callTool({
      name: "resolve_location",
      arguments: { location: "https://example.com/?q=50,14" },
    });
    expect(result.isError).toBe(true);
    expect(textOf(result)).toContain("Odkaz se nepodařilo přečíst");
  });
});
