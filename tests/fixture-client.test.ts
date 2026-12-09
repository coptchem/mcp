import { describe, expect, it } from "vitest";

import { loadFixtureCells } from "../src/fixtures.js";
import { FixtureFlatterClient } from "../src/flatter/fixture-client.js";

const client = new FixtureFlatterClient(loadFixtureCells(), { minSamples: 5 });
const prague2 = {
  pragueDistrict: "Praha 2",
  municipality: "Praha",
  district: "Hlavní město Praha",
  region: "Hlavní město Praha",
};
const brno = { municipality: "Brno", district: "Brno-město", region: "Jihomoravský kraj" };

describe("FixtureFlatterClient cascade", () => {
  it("prefers the most local cell with the disposition", async () => {
    const cell = await client.getPriceContext({
      transaction: "prodej",
      category: "byt",
      disposition: "2",
      location: prague2,
    });
    expect(cell).toMatchObject({ level: "praha_cast", levelName: "Praha 2", disposition: "2" });
  });

  it("falls back to the cell without disposition on the same level", async () => {
    const cell = await client.getPriceContext({
      transaction: "prodej",
      category: "byt",
      disposition: "4",
      location: prague2,
    });
    expect(cell).toMatchObject({ level: "praha_cast", disposition: null, samples: 412 });
  });

  it("skips cells under the minimum sample count and walks up to the district", async () => {
    const cell = await client.getPriceContext({
      transaction: "prodej",
      category: "byt",
      disposition: "2",
      location: brno,
    });
    expect(cell).toMatchObject({ level: "okres", levelName: "Brno-město", disposition: null });
  });

  it("returns null when no level has a usable cell", async () => {
    const cell = await client.getPriceContext({
      transaction: "pronajem",
      category: "garaz",
      location: brno,
    });
    expect(cell).toBeNull();
  });
});
