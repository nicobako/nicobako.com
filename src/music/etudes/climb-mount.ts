import { climbEtude, type ClimbProps } from "./climb.ts";
import { redrawEtude } from "./mount.ts";

/**
 * The browser side of `components/AscendingDescending.astro`: redraw a climb in place.
 *
 * A page of written climbs never needs this — each is built at build time. It is for a
 * page whose climb changes while it is open: the climb's own page renders the component
 * with its defaults and hands every change to this, so what it shows is always the
 * component.
 *
 * Returns the climb's problems and the etude's, together; when there are any the staff
 * is left on the last climb that built.
 */
export function redrawClimb(root: HTMLElement, props: ClimbProps) {
  const climb = climbEtude(props);
  if (climb.errors.length > 0) return { climb, errors: climb.errors };
  const result = redrawEtude(root, climb.etude);
  return { climb, errors: result.errors };
}
