import { describe, expect, it } from "vitest";

import { mapDisposition } from "../src/domain/disposition.js";
import { computeEstimate } from "../src/domain/estimate.js";
import { formatKc, formatRange } from "../src/domain/text.js";

describe("mapDisposition", () => {
  it("maps flat dispositions to the data keys", () => {
    expect(mapDisposition("byt", "1+kk")).toEqual({ ok: true, disposition: "1" });
    expect(mapDisposition("byt", "3+1")).toEqual({ ok: true, disposition: "3" });
    expect(mapDisposition("byt", "5+kk")).toEqual({ ok: true, disposition: "5+" });
    expect(mapDisposition("byt", "6+1")).toEqual({ ok: true, disposition: "5+" });
    expect(mapDisposition("byt", "pokoj")).toEqual({ ok: true, disposition: "pokoj" });
  });

  it("requires a disposition for flats", () => {
    expect(mapDisposition("byt", undefined)).toEqual({
      ok: false,
      reason: "flat_requires_disposition",
    });
  });

  it("accepts land types for land and nothing else", () => {
    expect(mapDisposition("pozemek", "stavebni")).toEqual({ ok: true, disposition: "stavebni" });
    expect(mapDisposition("pozemek", undefined)).toEqual({ ok: true, disposition: undefined });
    expect(mapDisposition("pozemek", "2+kk").ok).toBe(false);
    expect(mapDisposition("byt", "zahrada").ok).toBe(false);
  });

  it("rejects a disposition for houses, commercial and garages", () => {
    expect(mapDisposition("dum", "3+kk")).toEqual({
      ok: false,
      reason: "disposition_not_for_category",
    });
    expect(mapDisposition("dum", undefined)).toEqual({ ok: true, disposition: undefined });
    expect(mapDisposition("garaz", undefined).ok).toBe(true);
  });
});

describe("computeEstimate", () => {
  const cell = {
    level: "praha_cast" as const,
    levelName: "Praha 2",
    disposition: "2" as const,
    samples: 143,
    lowM2: 118000,
    medianM2: 134000,
    highM2: 152000,
  };

  it("multiplies the m2 band by the area and rounds to thousands", () => {
    expect(computeEstimate(cell, 54)).toEqual({
      lowKc: 6_372_000,
      medianKc: 7_236_000,
      highKc: 8_208_000,
    });
    expect(computeEstimate(cell, 54.37)).toEqual({
      lowKc: 6_416_000,
      medianKc: 7_286_000,
      highKc: 8_264_000,
    });
  });

  it("refuses a non-positive area", () => {
    expect(() => computeEstimate(cell, 0)).toThrow(RangeError);
  });
});

describe("formatting", () => {
  it("formats CZK in both languages without dashes", () => {
    expect(formatKc(7236000, "cs")).toBe("7\u00a0236\u00a0000 Kč");
    expect(formatKc(7236000, "en")).toBe("CZK 7,236,000");
    expect(formatRange(1000, 2000, "cs")).toContain(" až ");
    expect(formatRange(1000, 2000, "en")).toContain(" to ");
  });
});
