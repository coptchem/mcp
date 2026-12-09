import { describe, expect, it } from "vitest";

import { mapyItemToLocation } from "../src/geo/mapy-geocoder.js";

// Shape per the public Mapy.cz REST API v1 docs. TODO(verify): replace with a recorded response.
const pragueItem = {
  name: "Korunní 1200/12",
  label: "Korunní 1200/12, Praha 2, Vinohrady",
  position: { lon: 14.44141, lat: 50.07552 },
  regionalStructure: [
    { name: "Korunní 1200/12", type: "regional.address" },
    { name: "Korunní", type: "regional.street" },
    { name: "Vinohrady", type: "regional.municipality_part" },
    { name: "Praha 2", type: "regional.municipality_part" },
    { name: "Praha", type: "regional.municipality" },
    { name: "okres Hlavní město Praha", type: "regional.region" },
    { name: "Hlavní město Praha", type: "regional.region" },
    { name: "Česko", type: "regional.country" },
  ],
};

describe("mapyItemToLocation", () => {
  it("extracts municipality, district, region and the Prague city part", () => {
    expect(mapyItemToLocation(pragueItem)).toEqual({
      lat: 50.07552,
      lon: 14.44141,
      label: "Korunní 1200/12, Praha 2, Vinohrady",
      admin: {
        pragueDistrict: "Praha 2",
        municipality: "Praha",
        district: "Hlavní město Praha",
        region: "Hlavní město Praha",
      },
    });
  });

  it("returns null outside Czechia", () => {
    expect(
      mapyItemToLocation({
        ...pragueItem,
        regionalStructure: [
          { name: "Wien", type: "regional.municipality" },
          { name: "Wien", type: "regional.region" },
          { name: "Rakousko", type: "regional.country" },
        ],
      }),
    ).toBeNull();
  });
});
