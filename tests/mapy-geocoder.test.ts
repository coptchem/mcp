import { readFileSync } from "node:fs";

import { describe, expect, it } from "vitest";

import { MapyGeocoder, mapyItemToLocation } from "../src/geo/mapy-geocoder.js";
import type { MapyItem } from "../src/geo/mapy-geocoder.js";

// Real Mapy.cz REST API v1 responses recorded on 2026-12-10 (fixtures/recorded/mapy-*.json).
function recorded(name: string): unknown {
  return JSON.parse(
    readFileSync(new URL(`../fixtures/recorded/${name}.json`, import.meta.url), "utf8"),
  );
}
function firstItem(name: string): MapyItem {
  const body = recorded(name) as { items: MapyItem[] };
  return body.items[0]!;
}

describe("mapyItemToLocation", () => {
  it("maps a Prague address: city part, district and region without the 'kraj' prefix", () => {
    expect(mapyItemToLocation(firstItem("mapy-geocode-praha-vinohradska"))).toEqual({
      lat: 50.07979,
      lon: 14.4318,
      label: "Vinohradská 52/1, Praha 1 - Vinohrady",
      admin: {
        pragueDistrict: "Praha 1",
        municipality: "Praha",
        district: "Hlavní město Praha",
        region: "Hlavní město Praha",
      },
    });
  });

  it("maps a Brno address: no Prague city part, district from 'okres X'", () => {
    const location = mapyItemToLocation(firstItem("mapy-geocode-brno-veveri"));
    expect(location?.label).toBe("Veveří 331/95, Brno - Veveří");
    expect(location?.admin).toEqual({
      municipality: "Brno",
      district: "Brno-město",
      region: "Jihomoravský kraj",
    });
  });

  it("keeps the official name 'Kraj Vysočina'", () => {
    expect(mapyItemToLocation(firstItem("mapy-geocode-jihlava-masarykovo"))?.admin).toEqual({
      municipality: "Jihlava",
      district: "Jihlava",
      region: "Kraj Vysočina",
    });
  });

  it("maps a reverse geocoding item the same way", () => {
    const location = mapyItemToLocation(firstItem("mapy-rgeocode-praha-korunni"));
    expect(location?.label).toBe("Korunní 764/21, Praha 2 - Vinohrady");
    expect(location?.admin.pragueDistrict).toBe("Praha 2");
  });

  it("returns null outside Czechia", () => {
    expect(
      mapyItemToLocation({
        ...firstItem("mapy-geocode-brno-veveri"),
        regionalStructure: [
          { name: "Wien", type: "regional.municipality" },
          { name: "Wien", type: "regional.region" },
          { name: "Rakousko", type: "regional.country" },
        ],
      }),
    ).toBeNull();
  });
});

describe("MapyGeocoder", () => {
  function geocoderReplaying(name: string) {
    const urls: URL[] = [];
    const fetchImpl: typeof fetch = (input) => {
      const url =
        input instanceof URL ? input : new URL(typeof input === "string" ? input : input.url);
      urls.push(url);
      return Promise.resolve(
        new Response(JSON.stringify(recorded(name)), {
          status: 200,
          headers: { "Content-Type": "application/json" },
        }),
      );
    };
    return {
      geocoder: new MapyGeocoder({ apiKey: "unit-test-mapy-value", fetch: fetchImpl }),
      urls,
    };
  }

  it("sends the query, Czech language and the key, and parses the recorded response", async () => {
    const { geocoder, urls } = geocoderReplaying("mapy-geocode-brno-veveri");
    const location = await geocoder.geocode("Veveří 95, Brno");
    expect(urls[0]!.pathname).toBe("/v1/geocode");
    expect(urls[0]!.searchParams.get("query")).toBe("Veveří 95, Brno");
    expect(urls[0]!.searchParams.get("lang")).toBe("cs");
    expect(urls[0]!.searchParams.get("apikey")).toBe("unit-test-mapy-value");
    expect(location?.admin.municipality).toBe("Brno");
  });

  it("returns null when Mapy.cz finds nothing", async () => {
    const { geocoder } = geocoderReplaying("mapy-geocode-no-match");
    expect(await geocoder.geocode("Hlavní 1, Horní Lhota")).toBeNull();
  });
});
