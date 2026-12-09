// Parsing of Google Maps links. Pure functions, no network. The input is untrusted text: it is
// parsed with the URL class and regular expressions, never evaluated or passed to a shell.

export interface MapsLinkCoordinates {
  kind: "coordinates";
  lat: number;
  lon: number;
}

export interface MapsLinkQuery {
  kind: "query";
  query: string;
}

export interface MapsLinkShort {
  kind: "short";
  url: string;
}

export type ParsedMapsLink = MapsLinkCoordinates | MapsLinkQuery | MapsLinkShort;

const GOOGLE_MAPS_HOSTS = new Set([
  "maps.google.com",
  "www.google.com",
  "google.com",
  "maps.google.cz",
  "www.google.cz",
  "google.cz",
]);

/** Only these hosts may be followed server side (CLAUDE.md hard rule 4). */
const SHORT_LINK_HOSTS = new Set(["maps.app.goo.gl", "goo.gl"]);

const COORD_PAIR = /(-?\d{1,3}(?:\.\d+)?)\s*,\s*(-?\d{1,3}(?:\.\d+)?)/;

/** Returns true when the text looks like a URL at all; everything else is treated as an address. */
export function looksLikeUrl(text: string): boolean {
  return /^https?:\/\//i.test(text.trim());
}

export function isShortMapsLink(url: URL): boolean {
  if (!SHORT_LINK_HOSTS.has(url.hostname)) return false;
  // goo.gl short links for Maps have the form https://goo.gl/maps/<id>
  if (url.hostname === "goo.gl") return url.pathname.startsWith("/maps/");
  return true;
}

/**
 * Parses a full Google Maps URL. Supported shapes:
 *   ?q=lat,lon            /@lat,lon,17z            !3dlat!4dlon in the data segment
 *   /maps/place/<address>/...   /maps/search/<address>   ?q=<address>
 * Returns null for anything that is not a Google Maps link.
 */
export function parseGoogleMapsLink(input: string): ParsedMapsLink | null {
  let url: URL;
  try {
    url = new URL(input.trim());
  } catch {
    return null;
  }
  if (url.protocol !== "https:" && url.protocol !== "http:") return null;

  if (isShortMapsLink(url)) return { kind: "short", url: url.toString() };
  if (!GOOGLE_MAPS_HOSTS.has(url.hostname)) return null;

  const decodedPath = safeDecode(url.pathname);

  // Most precise first: the !3d<lat>!4d<lon> pair marks the pin of a place link.
  const pin = /!3d(-?\d{1,3}(?:\.\d+)?)!4d(-?\d{1,3}(?:\.\d+)?)/.exec(decodedPath);
  if (pin) {
    const coords = toCoordinates(pin[1], pin[2]);
    if (coords) return coords;
  }

  const q = url.searchParams.get("q") ?? url.searchParams.get("query");
  if (q) {
    const pair = COORD_PAIR.exec(q);
    if (pair?.[0] === q.trim()) {
      const coords = toCoordinates(pair[1], pair[2]);
      if (coords) return coords;
    }
    return { kind: "query", query: q.trim() };
  }

  const at = /\/@(-?\d{1,3}(?:\.\d+)?),(-?\d{1,3}(?:\.\d+)?)/.exec(decodedPath);
  if (at) {
    const coords = toCoordinates(at[1], at[2]);
    if (coords) return coords;
  }

  const place = /\/maps\/(?:place|search)\/([^/]+)/.exec(decodedPath);
  if (place?.[1]) {
    const text = place[1].replace(/\+/g, " ").trim();
    const pair = COORD_PAIR.exec(text);
    if (pair?.[0] === text) {
      const coords = toCoordinates(pair[1], pair[2]);
      if (coords) return coords;
    }
    if (text) return { kind: "query", query: text };
  }

  return null;
}

/**
 * Follows a maps.app.goo.gl or goo.gl/maps short link and parses the final URL. Redirects are
 * followed manually so the hop count is capped and only the allowed hosts are ever requested.
 */
export async function expandShortMapsLink(
  shortUrl: string,
  fetchImpl: typeof fetch = fetch,
  maxHops = 3,
): Promise<ParsedMapsLink | null> {
  let current = new URL(shortUrl);
  if (!isShortMapsLink(current)) return null;

  for (let hop = 0; hop < maxHops; hop++) {
    const response = await fetchImpl(current, {
      method: "HEAD",
      redirect: "manual",
      signal: AbortSignal.timeout(5000),
    });
    const location = response.headers.get("location");
    if (!location || response.status < 300 || response.status >= 400) return null;
    const next = new URL(location, current);
    const parsed = parseGoogleMapsLink(next.toString());
    if (parsed && parsed.kind !== "short") return parsed;
    if (!isShortMapsLink(next)) return null;
    current = next;
  }
  return null;
}

function toCoordinates(latText: string | undefined, lonText: string | undefined) {
  if (latText === undefined || lonText === undefined) return null;
  const lat = Number(latText);
  const lon = Number(lonText);
  if (!Number.isFinite(lat) || !Number.isFinite(lon)) return null;
  if (Math.abs(lat) > 90 || Math.abs(lon) > 180) return null;
  return { kind: "coordinates" as const, lat, lon };
}

function safeDecode(text: string): string {
  try {
    return decodeURIComponent(text);
  } catch {
    return text;
  }
}
