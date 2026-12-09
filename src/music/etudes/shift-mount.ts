import { shiftEtude, type ShiftProps } from "./shift.ts";
import { redrawEtude } from "./mount.ts";

/**
 * The browser side of `components/Shift.astro`: redraw a shift in place.
 *
 * A page of written shifts never needs this — each is built at build time. It is for a
 * page whose shift changes while it is open: the shift's own page renders the component
 * with its defaults and hands every change to this, so what it shows is always the
 * component.
 *
 * Returns the shift's problems and the etude's, together; when there are any the staff
 * is left on the last shift that built.
 */
export function redrawShift(root: HTMLElement, props: ShiftProps) {
  const shift = shiftEtude(props);
  if (shift.errors.length > 0) return { shift, errors: shift.errors };
  const result = redrawEtude(root, shift.etude);
  return { shift, errors: result.errors };
}
