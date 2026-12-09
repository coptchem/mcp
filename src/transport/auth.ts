import { createHash, timingSafeEqual } from "node:crypto";

/**
 * Compares a presented bearer token with the configured one in constant time. Both sides are
 * hashed first so the comparison does not leak the token length either.
 */
export function bearerTokenMatches(presented: string | undefined, expected: string): boolean {
  if (!presented || !expected) return false;
  const a = createHash("sha256").update(presented, "utf8").digest();
  const b = createHash("sha256").update(expected, "utf8").digest();
  return timingSafeEqual(a, b);
}

/** Extracts the token from an "Authorization: Bearer <token>" header value. */
export function extractBearerToken(header: string | undefined): string | undefined {
  if (!header) return undefined;
  const match = /^Bearer\s+(\S+)$/i.exec(header.trim());
  return match?.[1];
}
