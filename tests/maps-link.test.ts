import { describe, expect, it } from "vitest";

import { expandShortMapsLink, parseGoogleMapsLink } from "../src/geo/maps-link.js";

describe("parseGoogleMapsLink", () => {
  it("reads ?q=lat,lon", () => {
    expect(parseGoogleMapsLink("https://maps.google.com/?q=50.0755,14.4414")).toEqual({
      kind: "coordinates",
      lat: 50.0755,
      lon: 14.4414,
    });
  });

  it("reads /@lat,lon,zoom", () => {
    expect(
      parseGoogleMapsLink("https://www.google.com/maps/@50.07552,14.44141,17z?entry=ttu"),
    ).toEqual({ kind: "coordinates", lat: 50.07552, lon: 14.44141 });
  });

  it("prefers the !3d!4d pin over the viewport in a place link", () => {
    const url =
      "https://www.google.com/maps/place/Korunn%C3%AD+12,+120+00+Praha+2/@50.0760,14.4400,17z/data=!3m1!4b1!4m6!3m5!1s0x0:0x0!8m2!3d50.07552!4d14.44141";
    expect(parseGoogleMapsLink(url)).toEqual({ kind: "coordinates", lat: 50.07552, lon: 14.44141 });
  });

  it("falls back to the address in a place link without a pin", () => {
    expect(
      parseGoogleMapsLink("https://www.google.com/maps/place/Korunn%C3%AD+12,+Praha+2"),
    ).toEqual({ kind: "query", query: "Korunní 12, Praha 2" });
  });

  it("treats a text ?q= as a query and decodes it", () => {
    expect(parseGoogleMapsLink("https://www.google.com/maps?q=Brno,+náměstí+Svobody")).toEqual({
      kind: "query",
      query: "Brno, náměstí Svobody",
    });
  });

  it("recognises short links without following them", () => {
    expect(parseGoogleMapsLink("https://maps.app.goo.gl/AbCdEf123")).toEqual({
      kind: "short",
      url: "https://maps.app.goo.gl/AbCdEf123",
    });
    expect(parseGoogleMapsLink("https://goo.gl/maps/AbCdEf123")?.kind).toBe("short");
    expect(parseGoogleMapsLink("https://goo.gl/other/AbCdEf123")).toBeNull();
  });

  it("rejects other hosts, other protocols and out-of-range coordinates", () => {
    expect(parseGoogleMapsLink("https://example.com/?q=50,14")).toBeNull();
    expect(parseGoogleMapsLink("ftp://maps.google.com/?q=50,14")).toBeNull();
    expect(parseGoogleMapsLink("javascript:alert(1)")).toBeNull();
    expect(parseGoogleMapsLink("https://maps.google.com/?q=95,14")).toEqual({
      kind: "query",
      query: "95,14",
    });
    expect(parseGoogleMapsLink("not a url")).toBeNull();
  });
});

describe("expandShortMapsLink", () => {
  const redirectTo =
    (location: string): typeof fetch =>
    () =>
      Promise.resolve(new Response(null, { status: 302, headers: { location } }));

  it("follows one redirect and parses the target", async () => {
    const result = await expandShortMapsLink(
      "https://maps.app.goo.gl/x",
      redirectTo("https://www.google.com/maps/@50.1,14.2,15z"),
    );
    expect(result).toEqual({ kind: "coordinates", lat: 50.1, lon: 14.2 });
  });

  it("stops after the hop cap when redirects loop between short hosts", async () => {
    let calls = 0;
    const loop: typeof fetch = () => {
      calls++;
      return Promise.resolve(
        new Response(null, { status: 302, headers: { location: "https://goo.gl/maps/again" } }),
      );
    };
    expect(await expandShortMapsLink("https://maps.app.goo.gl/x", loop, 3)).toBeNull();
    expect(calls).toBe(3);
  });

  it("refuses to follow redirects to non-Google hosts", async () => {
    expect(
      await expandShortMapsLink("https://maps.app.goo.gl/x", redirectTo("https://evil.example/")),
    ).toBeNull();
  });

  it("refuses to start from a non-short host", async () => {
    let called = false;
    const spy: typeof fetch = () => {
      called = true;
      return Promise.resolve(new Response(null, { status: 200 }));
    };
    expect(await expandShortMapsLink("https://example.com/x", spy)).toBeNull();
    expect(called).toBe(false);
  });
});
