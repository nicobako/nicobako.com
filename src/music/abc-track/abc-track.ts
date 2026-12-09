import { Track } from "./track.ts";

/**
 * Mounting logic for `components/AbcTrack.astro`.
 *
 * The tune itself is authored at build time and travels to the browser as data
 * attributes on the track's root element; the only reason there is a script here
 * at all is that abcjs draws its SVG and builds its audio widget in the DOM.
 * Nothing on this side decides *what* a track contains — it hands abcjs the source
 * the page was built with, and a page that changes its mind later (the etude
 * builder) asks for the track with `trackFor` and calls `update` on it.
 *
 * `transposition` is in semitones and shifts notation and playback alike; see
 * `Track.draw` for why that takes two abcjs options rather than one.
 */

/** The track drawn into each root, so a second mount is a lookup rather than a redraw. */
const tracks = new WeakMap<HTMLElement, Track>();

/**
 * The live track for a `[data-abc-track]` root, mounting it first if nothing has yet.
 *
 * Mounting on demand is what makes the order of a page's scripts not matter: the
 * component's own script and a page script that wants to redraw the track can run
 * either way round and still find the same one.
 */
export function trackFor(root: HTMLElement): Track {
  const existing = tracks.get(root);
  if (existing) return existing;

  const track = new Track(root, { warp: true });
  tracks.set(root, track);
  track.update(root.dataset.abc ?? "", Number(root.dataset.transposition ?? 0) || 0);
  return track;
}

/** Mount every track in `scope`. Called once per page by the component's script. */
export function mountAbcTracks(scope: ParentNode = document): void {
  scope.querySelectorAll<HTMLElement>("[data-abc-track]").forEach((root) => {
    trackFor(root);
  });
}
