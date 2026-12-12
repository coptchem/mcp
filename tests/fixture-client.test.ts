import { describe, expect, it } from "vitest";

import { loadFixtureValuations } from "../src/fixtures.js";
import { FixtureFlatterClient, NO_DATA_RESPONSE } from "../src/flatter/fixture-client.js";
import { parseValuation, valuationResponseSchema } from "../src/flatter/parse.js";

const client = new FixtureFlatterClient(loadFixtureValuations());
const prague2 = {
  pragueDistrict: "Praha 2",
  municipality: "Praha",
  district: "Hlavní město Praha",
  region: "Hlavní město Praha",
};
const brno = { municipality: "Brno", district: "Brno-město", region: "Jihomoravský kraj" };

describe("FixtureFlatterClient", () => {
  it("serves the recorded valuation for a matching query", async () => {
    const v = await client.estimate({
      transaction: "prodej",
      category: "byt",
      disposition: "2+kk",
      location: prague2,
      gps: { lat: 50.07552, lon: 14.44141 },
      areaM2: 54,
    });
    expect(v.estimate).toMatchObject({
      priceKc: 9_919_753,
      askingPriceKc: 10_341_300,
      lowKc: 8_474_439,
      highKc: 11_429_732,
      pricePerM2Kc: 183_699,
      method: "per_m2",
      reliability: { score: 90, band: "vysoka", fsd: 0.05 },
    });
    expect(v.comparables).toEqual({
      used: 860,
      trimmed: 22,
      active: 414,
      withdrawn: 446,
      medianDaysListed: 30,
    });
    expect(v.search).toEqual({
      geoLevel: "gps3",
      dispositionStep: "presna",
      areaBand: "pas_65_135",
    });
  });

  it("matches on disposition, so a house without subtype gets its own recording", async () => {
    const withSubtype = await client.estimate({
      transaction: "prodej",
      category: "dum",
      disposition: "rodinny",
      location: { municipality: "Úpice", district: "Trutnov", region: "Královéhradecký kraj" },
      areaM2: 120,
    });
    expect(withSubtype.comparables.used).toBe(32);
    const without = await client.estimate({
      transaction: "prodej",
      category: "dum",
      location: brno,
      areaM2: 140,
    });
    expect(without.comparables.used).toBe(75);
    expect(without.search.dispositionStep).toBe("nezadana");
  });

  it("answers with no estimate when nothing is recorded", async () => {
    const v = await client.estimate({
      transaction: "prodej",
      category: "garaz",
      location: brno,
      areaM2: 20,
    });
    expect(v.estimate).toBeNull();
    expect(v.comparables.used).toBe(0);
    expect(v.warnings[0]).toContain("nedostatek srovnatelných");
  });
});

describe("parseValuation", () => {
  it("accepts every recorded response and the no-data answer", () => {
    for (const c of loadFixtureValuations()) {
      expect(valuationResponseSchema.safeParse(c.response).success, c.name).toBe(true);
    }
    expect(parseValuation(NO_DATA_RESPONSE).estimate).toBeNull();
  });

  it("rejects an unexpected shape without echoing it", () => {
    expect(() => parseValuation({ odhad: { cena_kc: "drahé" } })).toThrow(/unexpected shape/);
    expect(() => parseValuation(null)).toThrow(/unexpected shape/);
  });

  it("replaces the engine's dashes in warnings and reasons", () => {
    const v = parseValuation({
      ...NO_DATA_RESPONSE,
      varovani: ["plocha nezadána \u2014 odhad z celkových cen"],
    });
    expect(v.warnings).toEqual(["plocha nezadána, odhad z celkových cen"]);
    const noisy = parseValuation({ ...NO_DATA_RESPONSE, varovani: ["řádek\njeden\u0007 dva"] });
    expect(noisy.warnings).toEqual(["řádek jeden dva"]);
    expect(() => parseValuation({ ...NO_DATA_RESPONSE, varovani: ["x".repeat(301)] })).toThrow(
      /unexpected shape/,
    );
    expect(v.warnings[0]).not.toMatch(/[\u2013\u2014]/);
  });

  it("treats a total-price method and a missing interval as such", () => {
    const v = parseValuation({
      urovne_hledani: { geo: "okres", dispozice: "nezadana", plocha: "bez" },
      odhad: {
        cena_kc: 3_000_000,
        cena_nabidkova_kc: null,
        interval_kc: null,
        cena_m2_kc: null,
        cena_m2_nabidkova_kc: null,
        metoda: "median celkových cen srovnatelných",
        spolehlivost: { skore: 40, pasmo: "nizka", duvody: ["málo srovnatelných (4)"] },
      },
      srovnatelne: { pouzito_celkem: 4, orezano_extremu: 0 },
      varovani: [],
    });
    expect(v.estimate).toMatchObject({ method: "total_price", lowKc: null, highKc: null });
    expect(v.estimate?.reliability.fsd).toBeNull();
    expect(v.comparables).toMatchObject({ active: 0, withdrawn: 0, medianDaysListed: null });
  });
});
