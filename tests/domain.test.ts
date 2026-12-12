import { describe, expect, it } from "vitest";

import { mapDisposition } from "../src/domain/disposition.js";
import { roundPerM2, roundPrice } from "../src/domain/estimate.js";
import { formatKc, formatRange } from "../src/domain/text.js";

describe("mapDisposition", () => {
  it("passes flat dispositions through as Flatter stores them, 6+ as one bucket", () => {
    expect(mapDisposition("byt", "1+kk")).toEqual({ ok: true, disposition: "1+kk" });
    expect(mapDisposition("byt", "3+1")).toEqual({ ok: true, disposition: "3+1" });
    expect(mapDisposition("byt", "5+kk")).toEqual({ ok: true, disposition: "5+kk" });
    expect(mapDisposition("byt", "6+kk")).toEqual({ ok: true, disposition: "6-a-vice" });
    expect(mapDisposition("byt", "6+1")).toEqual({ ok: true, disposition: "6-a-vice" });
    expect(mapDisposition("byt", "atyp")).toEqual({ ok: true, disposition: "atyp" });
    expect(mapDisposition("byt", "pokoj")).toEqual({ ok: true, disposition: "pokoj" });
  });

  it("requires a disposition for flats", () => {
    expect(mapDisposition("byt", undefined)).toEqual({
      ok: false,
      reason: "flat_requires_disposition",
    });
    expect(mapDisposition("byt", "rodinny").ok).toBe(false);
  });

  it("accepts house types for houses and leaves them optional", () => {
    expect(mapDisposition("dum", "rodinny")).toEqual({ ok: true, disposition: "rodinny" });
    expect(mapDisposition("dum", "chata-chalupa")).toEqual({
      ok: true,
      disposition: "chata-chalupa",
    });
    expect(mapDisposition("dum", "ostatni")).toEqual({ ok: true, disposition: "ostatni" });
    expect(mapDisposition("dum", undefined)).toEqual({ ok: true, disposition: undefined });
    expect(mapDisposition("dum", "3+kk")).toEqual({
      ok: false,
      reason: "disposition_not_for_category",
    });
    expect(mapDisposition("dum", "stavebni").ok).toBe(false);
  });

  it("accepts land types for land and nothing else", () => {
    expect(mapDisposition("pozemek", "stavebni")).toEqual({ ok: true, disposition: "stavebni" });
    expect(mapDisposition("pozemek", "ostatni")).toEqual({ ok: true, disposition: "ostatni" });
    expect(mapDisposition("pozemek", undefined)).toEqual({ ok: true, disposition: undefined });
    expect(mapDisposition("pozemek", "2+kk").ok).toBe(false);
    expect(mapDisposition("pozemek", "rodinny").ok).toBe(false);
    expect(mapDisposition("byt", "zahrada").ok).toBe(false);
  });

  it("rejects a disposition for commercial and garages", () => {
    expect(mapDisposition("garaz", "ostatni")).toEqual({
      ok: false,
      reason: "disposition_not_for_category",
    });
    expect(mapDisposition("komercni", undefined).ok).toBe(true);
    expect(mapDisposition("garaz", undefined).ok).toBe(true);
  });
});

describe("rounding", () => {
  it("rounds prices to a step that scales with their size", () => {
    expect(roundPrice(9_919_753)).toBe(9_920_000);
    expect(roundPrice(475_000)).toBe(475_000);
    expect(roundPrice(123_456)).toBe(123_000);
    expect(roundPrice(20_676)).toBe(20_700);
    expect(roundPrice(2_158)).toBe(2_160);
  });

  it("rounds CZK per m2 to hundreds for sales and crowns for rents", () => {
    expect(roundPerM2(183_699)).toBe(183_700);
    expect(roundPerM2(25_436)).toBe(25_400);
    expect(roundPerM2(413.6)).toBe(414);
    expect(roundPerM2(108)).toBe(108);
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
