import type { FlatterClient } from "../flatter/client.js";
import type { Geocoder } from "../geo/types.js";

/** Everything a tool needs from the outside world. Tests pass fixture implementations. */
export interface ToolDeps {
  flatter: FlatterClient;
  geocoder: Geocoder;
  /** Used only to follow short Google Maps links. Tests pass a stub. */
  fetch?: typeof fetch;
}
