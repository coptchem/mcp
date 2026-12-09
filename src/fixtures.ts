// Loads the recorded fixtures shipped in fixtures/. Used by tests and by the server in fixture
// mode (no FLATTER_API_BASE_URL set), so the whole flow can be tried without any credentials.
import { readFileSync } from "node:fs";

import type { FixtureCell } from "./flatter/fixture-client.js";
import type { FixtureLocation } from "./geo/fixture-geocoder.js";

const FIXTURES_DIR = new URL("../fixtures/", import.meta.url);

export function loadFixtureCells(): FixtureCell[] {
  return JSON.parse(
    readFileSync(new URL("price-cells.json", FIXTURES_DIR), "utf8"),
  ) as FixtureCell[];
}

export function loadFixtureLocations(): FixtureLocation[] {
  return JSON.parse(
    readFileSync(new URL("locations.json", FIXTURES_DIR), "utf8"),
  ) as FixtureLocation[];
}
