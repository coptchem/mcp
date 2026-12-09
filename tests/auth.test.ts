import { describe, expect, it } from "vitest";

import { bearerTokenMatches, extractBearerToken } from "../src/transport/auth.js";

describe("bearer auth", () => {
  it("extracts the token case-insensitively", () => {
    expect(extractBearerToken("Bearer abc")).toBe("abc");
    expect(extractBearerToken("bearer abc")).toBe("abc");
    expect(extractBearerToken("Basic abc")).toBeUndefined();
    expect(extractBearerToken(undefined)).toBeUndefined();
  });

  it("matches only the exact token", () => {
    expect(bearerTokenMatches("secret-token", "secret-token")).toBe(true);
    expect(bearerTokenMatches("secret-токен", "secret-токен")).toBe(true);
    expect(bearerTokenMatches("secret-token ", "secret-token")).toBe(false);
    expect(bearerTokenMatches("secret", "secret-token")).toBe(false);
    expect(bearerTokenMatches(undefined, "secret-token")).toBe(false);
    expect(bearerTokenMatches("", "")).toBe(false);
  });
});
