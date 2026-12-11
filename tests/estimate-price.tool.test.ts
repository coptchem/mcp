import { describe, expect, it } from "vitest";

import { connectedClient, textOf } from "./helpers/deps.js";

describe("estimate_price over MCP", () => {
  it("lists both tools with read-only annotations", async () => {
    const client = await connectedClient();
    const { tools } = await client.listTools();
    expect(tools.map((t) => t.name).sort()).toEqual(["estimate_price", "resolve_location"]);
    for (const tool of tools) expect(tool.annotations?.readOnlyHint).toBe(true);
  });

  it("estimates a Prague flat in Czech from an address", async () => {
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
    expect(text).toContain("Praha 2 (městská část Prahy), 143 inzerátů, dispozice 2");
    expect(text).toContain("7\u00a0236\u00a0000 Kč");
    expect(text).not.toMatch(/[\u2013\u2014]/);
    expect(result.structuredContent).toMatchObject({
      cell: { level: "praha_cast", samples: 143 },
      estimate: { areaM2: 54, lowKc: 6_372_000, medianKc: 7_236_000, highKc: 8_208_000 },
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
    expect(text).toContain("CZK 24,000");
    expect(text).toContain("asking prices");
  });

  it("reports the fallback level and unpriced attributes as caveats", async () => {
    const client = await connectedClient();
    const result = await client.callTool({
      name: "estimate_price",
      arguments: {
        location: "náměstí Svobody 1, Brno",
        category: "byt",
        disposition: "2+kk",
        area_m2: 60,
        attributes: { floor: 3, lift: true, ownership: "osobní" },
      },
    });
    const text = textOf(result);
    expect(text).toContain("použita úroveň: okres");
    expect(text).toContain("použita cena bez dispozice");
    expect(text).toContain("floor, lift, ownership");
  });

  it("explains the house CZK per m2 basis and the mixed house types", async () => {
    const client = await connectedClient();
    const result = await client.callTool({
      name: "estimate_price",
      arguments: { location: "náměstí Svobody 1, Brno", category: "dum", area_m2: 140 },
    });
    expect(result.isError).toBeFalsy();
    const text = textOf(result);
    expect(text).toContain("z užitné plochy");
    expect(text).toContain("rodinné domy, chaty");
    expect(text).not.toContain("není ověřeno");
  });

  it("says plainly when no usable cell exists instead of guessing", async () => {
    const client = await connectedClient();
    const result = await client.callTool({
      name: "estimate_price",
      arguments: { location: "Hlavní 1, Horní Lhota", category: "garaz", area_m2: 20 },
    });
    expect(result.isError).toBeFalsy();
    expect(textOf(result)).toContain("nemá pro tuto lokalitu");
    expect(result.structuredContent).toMatchObject({
      location: { municipality: "Horní Lhota" },
      cell: null,
      estimate: null,
    });
  });

  it("returns an error for a flat without disposition and for an unknown address", async () => {
    const client = await connectedClient();
    const noDisposition = await client.callTool({
      name: "estimate_price",
      arguments: { location: "Korunní 1200/12, Praha 2", category: "byt", area_m2: 54 },
    });
    expect(noDisposition.isError).toBe(true);
    expect(textOf(noDisposition)).toContain("dispozici");

    const unknown = await client.callTool({
      name: "estimate_price",
      arguments: { location: "Nikde 999, Nikdeov", category: "dum", area_m2: 120 },
    });
    expect(unknown.isError).toBe(true);
    expect(textOf(unknown)).toContain("nepodařilo najít");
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
