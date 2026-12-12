# Brief: Flatter Price Estimate MCP server

Status: decided on 2026-12-09 with Jan, before any code exists.

## Goal

Jan (owner of Flatter.cz) wants to stand in front of a property, share a Google Maps link or type an
address into Claude on his phone, add the property type, disposition and area, and get an instant price
band from Flatter's own market data. The same server is his first MCP project and a public code reference.

## Decisions

| Topic             | Decision                                                                                                                                                                                                                                                                                                                         |
| ----------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Scope v1          | Property price estimate only. Site telemetry idea dropped.                                                                                                                                                                                                                                                                       |
| Repo              | `coptchem/mcp`, public, local folder `projects/mcp`.                                                                                                                                                                                                                                                                             |
| Stack             | TypeScript, Node 22, pnpm, official MCP SDK, zod, Vitest.                                                                                                                                                                                                                                                                        |
| Dev mode          | stdio, launched by Claude Code.                                                                                                                                                                                                                                                                                                  |
| Production        | Streamable HTTP in Docker on Jan's Hetzner box, Caddy TLS, `mcp.kopecjan.cz`.                                                                                                                                                                                                                                                    |
| Auth              | Static bearer token (claude.ai custom connector, "API key" sign-in, header `Authorization: Bearer`). OAuth with Google sign-in is a possible later step. TOTP is not applicable to a connector.                                                                                                                                  |
| Name in claude.ai | "Flatter Price Estimate". Visible only to Jan's account.                                                                                                                                                                                                                                                                         |
| Flatter access    | Since 2026-12-12: the backend's valuation API (`POST /api/v1/oceneni`, header `X-Api-Key`, key bound to this server's IP on the API side). The service-key path added to the frontend (`flatter-v2`) on 2026-12-09 was removed on 2026-12-12: the frontend is a client of the backend and must not serve data to other machines. |

## What Flatter data can price

Flatter's backend keeps every listing it has seen in `normalized` (live and withdrawn) and runs a
valuation engine over it (`valuation/engine.py` in `analyticsreal.com`, API contract v2):

- transaction: `prodej` or `pronajem`
- category: `byt`, `dum`, `pozemek`, `komercni`, `garaz`
- subcategory (optional except flats): flats `1+kk` to `5+1`, `6-a-vice`, `atyp`, `pokoj`; houses
  `rodinny`, `chata-chalupa`, `ostatni`; land `stavebni`, `zahrada`, `louka`, `les`, `pole`,
  `komercni`, `ostatni`
- location: coordinates plus municipality, district, region; the engine searches from a 3 km circle
  outwards (3 km, municipality, 8 km, district, 20 km, region) until it has enough comparables
- area: comparables within plus or minus 35 % of the given size (0.3 to 3 times for non-building land)

The engine trims outliers (MAD rule), keeps live and withdrawn listings apart, discounts asking
prices to a realized price with a factor calibrated on Czech paired data and returns the estimate,
an interquartile range, CZK per m2, the comparable counts, the levels it ended on and a reliability
score 0 to 100. Until 2026-12-12 the tool read one `price_map_agg` cell through the frontend and
multiplied the median by the area; that path is gone.

## Inputs needed for a correct estimate

Required:

1. **Location**: free-text address or Google Maps link. Resolved to lat/lon and then to municipality,
   district, region and Prague city part. The server does this, the user never types "okres".
2. **Transaction**: sale (default) or rent.
3. **Category**: flat, house, land, commercial, garage.
4. **Area in m2**: for flats and houses the usable floor area; for land the plot area.
5. **Disposition** for flats (1+kk to 6+). For land, the land type.

Optional, accepted but not priced by the data (reported back as caveats so Claude does not pretend they
are included): building condition, construction type (brick, panel, wood), ownership (personal,
cooperative), floor, lift, balcony, parking, year built, plot size for a house, energy class.

How the optional attributes still help: a second tool returns comparable active listings (same category,
similar area, within a radius), with price, area, CZK/m2, floor and ownership, so Claude can show the user
where in the band a property with those attributes sits. This stays grounded in real listings.

## Tools (v1)

1. `estimate_price(location, transaction, category, area_m2, disposition?, attributes?, language?)`
   Returns the resolved location, the cell used (level, samples), low / median / high CZK/m2, the estimate
   band in CZK, and caveats. Says plainly when no usable cell exists.
2. `nearby_listings(location, transaction?, category?, disposition?, radius_m?, area_m2?, limit?, language?)`
   "What is for sale or rent around me." Active listings within the radius (default 500 m, max 5 km),
   sorted by distance computed on the server (haversine), each with distance in metres, price, area,
   CZK/m2, Flatter price level (cheap / usual / expensive), floor, ownership, published date, a link to the
   listing and a Google Maps link to its position. With `area_m2` set it doubles as the comparables tool
   for `estimate_price`: same category, area within about 25 %, so Claude can place the estimated
   property inside the band using real listings.
   Flatter's `catalog/search` already supports `lat`, `lon`, `radius` (bounding box, needs `city` set,
   which the geocoder provides) and returns `lat`, `lon`, `imgUrl`, `priceLevel`, `floor`,
   `ownership`, `pricePerSqm`; it sorts by date or price, not by distance, so the MCP server sorts.
3. `resolve_location(query)` (also used internally)
   Address or Google Maps link to lat/lon plus municipality, district, region, Prague part.

### How nearby listings are shown

Claude chat has no map widget, so the display is a short list ordered by distance, one line per listing:
distance, type and disposition, area, price and CZK/m2, price level, then two links (listing, position on
Google Maps). MCP tool results may also carry image content, so v1 may attach the listing photos (from
`imgUrl`) for the first few results when the client asks for them; Claude on the phone shows them inline.
A rendered static map with pins (image returned by the tool) is a possible v2 if the list is not enough.

## Geocoding

Mapy.cz REST API (geocode and reverse geocode, good coverage of Czech addresses, free API key, env
`MAPY_API_KEY`). Nominatim is the fallback if Mapy.cz is unavailable. Google Maps link formats to parse:
`?q=lat,lon`, `/@lat,lon,zoom`, `!3dlat!4dlon`, place links with an address in the path, and short
`maps.app.goo.gl` links (follow the redirect once, server side, then parse).

## Phone and GPS

Claude on the phone does not pass the device location to an MCP server. The field workflow is: share the
Google Maps link (contains coordinates) or type the address. Nothing more is possible in v1.

## Open questions

1. Answered 2026-12-11: for houses Flatter's CZK/m2 is based on usable floor area. The backend audit
   (`analyticsreal.com`, `docs/AUDIT_PLOCHA_DOMU.md`) found the structured portals correct in 99.9 %
   and about 7 % of Bazos houses carrying plot area; since 2026-12-11 the aggregation keeps plot area
   in its own column (`land_area`), excludes listings whose area equals the plot or falls under
   3 000 CZK/m2, and also publishes house cells split by subtype (family house, cottage, other). The
   tool still reads the cell without subtype, so its caveat now says the band mixes house types.
2. Is `catalog/search` with `lat`/`lon`/`radius` enough for comparables, or is a dedicated lightweight
   endpoint cheaper for Flatter's server?
3. Exact service-key middleware shape on the Flatter side and which routes get it.

## Related repos

- `analyticsreal.com`: Flatter backend, scraping, valuation API (`valuation/`, the data source).
- `flatter-v2`: Flatter web app and Express API (not used by this server since 2026-12-12).
- `kopecjan`: Jan's site, same Hetzner box and Caddy that will host this server.
