// Climbing one string: a figure played in one position, then the next position up, and
// the next, to the top of the range — then the figure backwards, coming down the same way.
//
// `components/AscendingDescending.astro` is its interface; the props are `ClimbProps`.
//
// This is not a second etude generator. It *writes an etude's notes* — degrees with the
// finger on each, in the spelling `etude.ts` reads — and hands them, with a rhythm and a
// bowing from `presets.ts`, to the same `<Etude>` everything else renders through. So the
// staff, the playback, the bow marks and the range check are the generator's, and an
// etude climbed here opens in the builder unchanged.
//
// **The figure is fingers, not degrees.** `1 3 2 4` means the first, third, second and
// fourth fingers of whatever position the hand is in, and the notes follow from where
// that is. That is the premise of a one-string study: the shape of the hand stays put
// while the hand moves, and what the ear hears change is the scale underneath it. All 24
// orderings of the four fingers are studies, so `FIGURES` is every one of them.
//
// **The figure is played twice in each window** before the hand moves
// (`PLAYS_PER_WINDOW`), which is what makes the shift out of a position the event rather
// than the figure: the hand has found the shape by the time it has to leave it.
//
// **Every change of position can be broken open.** With `shifts` set to one of
// `shift.ts`'s two methods, the note the sliding finger passes through is written into the
// bow of the note it slides with, so the bow sequence and the barlines come back
// unchanged. The rule is `shift.ts`'s; this file only says *where* the hand moves — and
// two boundaries that look like moves are not: the figure's second playing in a window,
// and the open string's window, which is first position's hand with its fingers
// renumbered. See `shiftsBetween`.
//
// The page offers neither a rhythm nor a mode. The rhythm is not what this study is for,
// and a mode is a *rotation* of one parent scale (see `scale.ts`), so at a given key it
// only renames the degree the notes are counted from — a one-string climb plays the whole
// window in every position and sounds and prints the same in all seven. Both stay as props
// for an etude written by hand, and in the link so an old one still opens.
//
// Where a finger is — diatonic positions on a string, and the window of four notes under
// the hand — is `positions.ts`, which this shares with `shift.ts`.
//
// **Starting on the open string** adds one window below first position: the open string
// and the three notes above it, played 0 1 2 3. The figure is read in that window the
// same way — `1` is the lowest of its four notes, which there is the open string — so
// the figure keeps its length and every rhythm and bowing still fits it. The open string
// must be in the key, since a finger can't make it sharp or flat.
//
// Violin and viola only, for the reason `positions.ts` gives.

import { modeFor, MODES, type ModeSlug } from "./scale.ts";
import { instrumentFor } from "./tables/instruments.ts";
import {
  handFor,
  OPEN_POSITION,
  POSITION_INSTRUMENTS,
  stringNames,
  HIGHEST_POSITION,
  type PositionInstrument,
  type Stop,
  type Window,
} from "./positions.ts";
import { ETUDE_DEFAULTS, keyOffset, type EtudeProps } from "./props.ts";
import { presetMeter } from "./presets.ts";
import {
  METHOD_NAMES,
  SHIFT_METHODS,
  withShifts,
  type ShiftMethod,
  type ShiftPoint,
} from "./shift.ts";

export { HIGHEST_POSITION, stringNames };
export { presetMeter };
export { METHOD_NAMES };
export type { ShiftMethod };

export interface ClimbProps {
  title?: string;
  /** Fingers, 1–4, in the order the figure plays them: `1 2 3 4 4 3 2 1`. */
  pattern?: string;
  instrument?: ClimbInstrument;
  /** The string's letter, as the instrument names it: `"A"`. */
  string?: string;
  mode?: ModeSlug;
  /** A tonic in the mode (`"D"`) or a semitone offset from C, as `<Etude>` takes it. */
  key?: string | number;
  /** The lowest position played with the fingers, 1 and up. */
  from?: number;
  /** The highest. */
  to?: number;
  /** Whether the climb starts, and finishes, on the open string. Needs `from` of 1. */
  open?: boolean;
  /**
   * One value per note of the figure; see `presets.ts`. The page offers no choice of
   * rhythm — the shape of the hand in each position is the study, not the rhythm — so this
   * is here for an etude written by hand, which may say whatever it likes.
   */
  rhythm?: string;
  /** By default, the meter the rhythm is filed with in `presets.ts`. */
  meter?: string;
  /** Slur lengths over one figure. */
  bowing?: string;
  tempo?: number;
  bowMarks?: boolean;
  startUpBow?: boolean;
  /**
   * Which way the hand is carried through every change of position, writing the note the
   * sliding finger passes through — or `"off"`, which is a climb with nothing broken open.
   */
  shifts?: ClimbShifts;
}

export type ClimbInstrument = PositionInstrument;

export type ClimbShifts = ShiftMethod | "off";

/** The three-way: no intermediates, or one of the two ways to carry the hand. */
export const CLIMB_SHIFTS: ClimbShifts[] = ["off", ...SHIFT_METHODS];

export const CLIMB_INSTRUMENTS: ClimbInstrument[] = POSITION_INSTRUMENTS;

/** Every ordering of a set of fingers, lexicographic, so the list's order is stable. */
function permutations(items: number[]): number[][] {
  if (items.length <= 1) return [items];
  return items.flatMap((item, i) =>
    permutations([...items.slice(0, i), ...items.slice(i + 1)]).map((rest) => [item, ...rest]),
  );
}

/**
 * Figures, filed by length so the rhythms and bowings in `presets.ts` can be matched to
 * them. A figure is played forwards going up and backwards coming down; one that reads
 * the same both ways has already come down at the top.
 *
 * All 24 orderings of the four fingers are studies, so the list is every one of them
 * rather than a chosen few — and it is derived rather than typed out, because 24
 * hand-written strings would hide a typo in plain sight. Ascending input gives
 * lexicographic output, so the list opens on `1 2 3 4`.
 */
export const FIGURES: Record<number, string[]> = {
  4: permutations([1, 2, 3, 4]).map((figure) => figure.join(" ")),
};

export const CLIMB_DEFAULTS = {
  title: "Ascending and Descending on a String",
  pattern: "1 2 3 4",
  instrument: "violin",
  string: "A",
  mode: "ionian",
  key: "A",
  from: 1,
  to: 7,
  open: true,
  rhythm: "q q q q",
  bowing: "1",
  tempo: 60,
  bowMarks: true,
  startUpBow: false,
  shifts: "off",
} satisfies Omit<Required<ClimbProps>, "meter">;

/** A figure's fingers, or the reason it has none. */
export function parseFigure(pattern: string): { fingers: number[]; errors: string[] } {
  const tokens = pattern.trim().split(/\s+/).filter(Boolean);
  if (tokens.length === 0) return { fingers: [], errors: ["Add a figure."] };
  const bad = tokens.filter((token) => !/^[1-4]$/.test(token));
  if (bad.length > 0) {
    return { fingers: [], errors: [`Figure "${pattern}" should be fingers 1–4.`] };
  }
  return { fingers: tokens.map(Number), errors: [] };
}

/** One place the hand sits on the way up or down: its position, and the notes under it. */
interface Frame {
  position: number;
  window: Window;
}

/** One window's worth of notes: where the hand is, and the fingers it puts down there. */
interface Run {
  position: number;
  /** The figure's ranks resolved to this window's fingers, in playing order. */
  fingers: number[];
}

/**
 * How many times the figure is played in each window before the hand moves. Saying the
 * figure twice in a position is what makes the shift out of it the event rather than the
 * figure — the hand has already found the shape by the time it has to leave it.
 */
const PLAYS_PER_WINDOW = 2;

/**
 * The figure played in one window, `PLAYS_PER_WINDOW` times. A figure digit is a *rank*
 * into the window, not a finger: rank 1 is the lowest of the four notes under the hand,
 * which in the open string's window is the open string itself. That is what lets "open
 * string" add a window below first position without changing the figure's length.
 */
function runFor(frame: Frame, figure: number[]): Run {
  const once = figure.map((rank) => frame.window.fingers[rank - 1]!);
  return {
    position: frame.position,
    fingers: Array.from({ length: PLAYS_PER_WINDOW }, () => once).flat(),
  };
}

/**
 * Where the hand changes position, as `shift.ts`'s shift points. A run is the figure said
 * `PLAYS_PER_WINDOW` times, so the note the hand leaves a position on is that run's last —
 * and a `ShiftPoint` names the note it departs from.
 *
 * The boundary is read off the *positions* rather than counted, which is what excludes the
 * two places that look like a shift and are not.
 */
function shiftsBetween(runs: Run[], figureLength: number, method: ShiftMethod): ShiftPoint[] {
  const runLength = PLAYS_PER_WINDOW * figureLength;
  const shifts: ShiftPoint[] = [];
  for (let run = 0; run + 1 < runs.length; run++) {
    const here = runs[run]!.position;
    const next = runs[run + 1]!.position;
    // A figure that doesn't read the same backwards is played again in the top window on
    // the way down: the hand hasn't moved, so there is nothing to break open. (One that
    // does read the same backwards has already come down there, and that window is sliced
    // off the descent — so for those the top of the climb *is* a change of position.)
    if (here === next) continue;
    // Position 0 is first position's hand with the fingers renumbered: the open string and
    // first position cover the same four notes, so crossing between them is not a shift.
    // Leaving it in would also ask `shift.ts` for a fourth finger in a window that has
    // none — six of the 24 figures start on that rank — and the message for that is about
    // a key, not about a shift.
    if (here === OPEN_POSITION || next === OPEN_POSITION) continue;
    shifts.push({ at: (run + 1) * runLength - 1, method });
  }
  return shifts;
}

export interface ClimbResult {
  /** The etude, as `<Etude>`'s props — empty notes when there are errors. */
  etude: EtudeProps;
  /** How many times the figure is played. */
  figures: number;
  errors: string[];
}

/** The climb, written out as an etude. */
export function climbEtude(props: ClimbProps): ClimbResult {
  const settings = { ...CLIMB_DEFAULTS, ...props };
  const errors: string[] = [];

  const { fingers, errors: figureErrors } = parseFigure(settings.pattern);
  errors.push(...figureErrors);

  const instrument = CLIMB_INSTRUMENTS.includes(settings.instrument)
    ? instrumentFor(settings.instrument)
    : undefined;
  if (instrument === undefined) {
    errors.push(`Instrument "${settings.instrument}" isn't one of ${CLIMB_INSTRUMENTS.join(", ")}.`);
  }

  const mode = MODES.some((m) => m.slug === settings.mode) ? modeFor(settings.mode) : undefined;
  if (mode === undefined) errors.push(`Mode "${settings.mode}" isn't one of ${MODES.map((m) => m.slug).join(", ")}.`);

  const offset = mode === undefined ? null : keyOffset(mode.slug, settings.key);
  if (mode !== undefined && offset === null) errors.push(`Key "${settings.key}" isn't a tonic in ${mode.slug}.`);

  const { from, to } = settings;
  if (!Number.isInteger(from) || !Number.isInteger(to) || from < 1 || to > HIGHEST_POSITION) {
    errors.push(`Positions run from 1 to ${HIGHEST_POSITION}.`);
  } else if (from > to) {
    errors.push(`Position ${from} is above position ${to}.`);
  }
  if (settings.open && from !== 1) errors.push("An open string starts from first position.");

  if (!CLIMB_SHIFTS.includes(settings.shifts)) {
    errors.push(`Shift "${settings.shifts}" isn't one of ${CLIMB_SHIFTS.join(", ")}.`);
  }

  const stringIndex = instrument === undefined
    ? -1
    : stringNames(settings.instrument).indexOf(settings.string);
  if (instrument !== undefined && stringIndex === -1) {
    errors.push(`The ${instrument.name.toLowerCase()} has no ${settings.string} string.`);
  }

  // The figure's own length, not the run's: a preset is one value per note *of the figure*,
  // and the doubling is about how many times the figure is played, not what a figure is.
  // The rhythm cycles against the notes, so it simply repeats across a window — and since
  // a preset either fills whole bars or divides one evenly, two copies of it still do.
  const meter =
    settings.meter ?? presetMeter(settings.rhythm, fingers.length) ?? ETUDE_DEFAULTS.meter;

  const etude: EtudeProps = {
    title: settings.title,
    notes: "",
    rhythm: settings.rhythm,
    bowing: settings.bowing,
    mode: settings.mode,
    key: offset ?? 0,
    instrument: settings.instrument,
    meter,
    tempo: settings.tempo,
    bowMarks: settings.bowMarks,
    startUpBow: settings.startUpBow,
  };

  if (errors.length > 0 || instrument === undefined || mode === undefined || offset === null) {
    return { etude, figures: 0, errors };
  }

  const hand = handFor(instrument, mode, offset);

  // Where the hand sits, in order: the open string's window first when it is asked for,
  // then one window per position. The position travels with the window because a shift is
  // a change of *position*, and `shift.ts` needs to be told which one each note is in.
  const frames: Frame[] = [];
  if (settings.open) {
    const openWindow = hand.windowAt(settings.string, OPEN_POSITION);
    if (openWindow === null) {
      return {
        etude,
        figures: 0,
        errors: [`The open ${settings.string} string isn't in this key — start on a finger.`],
      };
    }
    frames.push({ position: OPEN_POSITION, window: openWindow });
  }
  for (let position = from; position <= to; position++) {
    frames.push({ position, window: hand.windowAt(settings.string, position)! });
  }

  const backwards = [...fingers].reverse();
  const palindrome = backwards.every((finger, i) => finger === fingers[i]);
  // Coming down starts in the top window unless the figure has already come down there.
  const descent = [...frames].reverse().slice(palindrome ? 1 : 0);

  const runs: Run[] = [
    ...frames.map((frame) => runFor(frame, fingers)),
    ...descent.map((frame) => runFor(frame, backwards)),
  ];
  const figures = runs.length * PLAYS_PER_WINDOW;

  // A note is a place the hand puts a finger, which is what `shift.ts` reads. Written out
  // as tokens it is the same string `noteToken` gave: `hand.tokenOf` *is* that call.
  const stops: Stop[] = runs.flatMap((run) =>
    run.fingers.map((finger) => ({ string: settings.string, position: run.position, finger })),
  );

  if (settings.shifts === "off") {
    const notes = stops.map((stop) => hand.tokenOf(stop)!);
    return {
      etude: { ...etude, notes: notes.join(" "), length: notes.length },
      figures,
      errors: [],
    };
  }

  // Every change of position is a shift to break open. `withShifts` states the rhythm and
  // the bowing over the real notes and writes the intermediate into the bow of the note it
  // slides with, so the bow sequence and the barlines come back unchanged.
  const expanded = withShifts(
    hand,
    stops,
    shiftsBetween(runs, fingers.length, settings.shifts),
    settings.rhythm,
    settings.bowing,
  );
  if (expanded.errors.length > 0) return { etude, figures: 0, errors: expanded.errors };

  return {
    etude: {
      ...etude,
      notes: expanded.notes,
      rhythm: expanded.rhythm,
      bowing: expanded.bowing,
      length: expanded.length,
    },
    figures,
    errors: [],
  };
}

// ---------------------------------------------------------------------------------------
// The query string: the page is the form, and the link is what it currently says.

const NUMBERS = ["from", "to", "tempo"] as const;
const SWITCHES = ["open", "bowMarks", "startUpBow"] as const;
// The meter is not in the link: it is the rhythm preset's, and comes back with it.
const TEXTS = [
  "title", "pattern", "instrument", "string", "mode", "key", "rhythm", "bowing", "shifts",
] as const;

export function climbToSearch(props: ClimbProps): string {
  const params = new URLSearchParams();
  const mode = props.mode ?? CLIMB_DEFAULTS.mode;
  for (const name of TEXTS) {
    const value = props[name];
    if (value === undefined || value === "") continue;
    if (name === "key") {
      // A key is compared as an offset, since the form holds one and the default is a
      // tonic — and a tonic means nothing without its mode beside it. Comparing them raw
      // would put the default key in every link.
      const offset = keyOffset(mode, value);
      if (offset !== null && offset !== keyOffset(mode, CLIMB_DEFAULTS.key)) {
        params.set(name, String(offset));
      }
      continue;
    }
    if (value !== CLIMB_DEFAULTS[name as keyof typeof CLIMB_DEFAULTS]) {
      params.set(name, String(value));
    }
  }
  for (const name of NUMBERS) {
    const value = props[name];
    if (value !== undefined && value !== CLIMB_DEFAULTS[name]) params.set(name, String(value));
  }
  for (const name of SWITCHES) {
    const value = props[name];
    if (value !== undefined && value !== CLIMB_DEFAULTS[name]) params.set(name, value ? "1" : "0");
  }
  const search = params.toString();
  return search === "" ? "" : `?${search}`;
}

export function climbFromSearch(search: string): ClimbProps {
  const params = new URLSearchParams(search);
  const props: ClimbProps = {};
  for (const name of TEXTS) {
    const value = params.get(name);
    if (value !== null && value !== "") (props as Record<string, unknown>)[name] = value;
  }
  for (const name of NUMBERS) {
    const value = Number(params.get(name) ?? "");
    if (params.has(name) && Number.isFinite(value)) props[name] = value;
  }
  for (const name of SWITCHES) {
    if (params.has(name)) props[name] = params.get(name) !== "0";
  }
  return props;
}
