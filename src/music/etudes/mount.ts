import { trackFor } from "../abc-track/abc-track.ts";
import { buildFromProps, type EtudeProps } from "./props.ts";

/**
 * The browser side of `components/Etude.astro`: redraw an etude in place.
 *
 * A page of written etudes never needs this — each one is built at build time and its
 * staff is an `AbcTrack` like any other. It is for a page whose etude changes while it is
 * open, which today is the builder: it renders `<Etude>` once with the defaults and then
 * hands this every change, so what it shows is always the component, never a copy of it.
 *
 * Returns the build, so the caller can show the problems and the cycle. When there are
 * problems the staff is left on the last etude that built, rather than blanked mid-edit.
 */
export function redrawEtude(root: HTMLElement, props: EtudeProps) {
  const result = buildFromProps(props);
  if (result.errors.length > 0) return result;

  const track = root.querySelector<HTMLElement>("[data-abc-track]");
  if (track !== null) trackFor(track).update(result.abc, result.transposition);
  return result;
}
