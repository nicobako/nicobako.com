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
// while the hand moves, and what the ear hears change is the scale underneath it.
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
  noteToken,
  OPEN_POSITION,
  POSITION_INSTRUMENTS,
  stringNames,
  HIGHEST_POSITION,
  type PositionInstrument,
  type Window,
} from "./positions.ts";
import { ETUDE_DEFAULTS, keyOffset, type EtudeProps } from "./props.ts";
import { presetMeter } from "./presets.ts";

export { HIGHEST_POSITION, stringNames };
export { presetMeter };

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
  /** One value per note of the figure; see `presets.ts`. */
  rhythm?: string;
  /** By default, the meter the rhythm is filed with in `presets.ts`. */
  meter?: string;
  /** Slur lengths over one figure. */
  bowing?: string;
  tempo?: number;
  bowMarks?: boolean;
  startUpBow?: boolean;
}

export type ClimbInstrument = PositionInstrument;

export const CLIMB_INSTRUMENTS: ClimbInstrument[] = POSITION_INSTRUMENTS;

/**
 * Figures, filed by length so the rhythms and bowings in `presets.ts` can be matched to
 * them. A figure is played forwards going up and backwards coming down; one that reads
 * the same both ways, like `1 2 3 4 4 3 2 1`, has already come down at the top.
 */
export const FIGURES: Record<number, string[]> = {
  4: ["1 2 3 4", "1 3 2 4"],
  8: ["1 2 3 4 4 3 2 1", "1 3 2 4 3 1 4 2"],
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
  rhythm: "e e e e",
  bowing: "1",
  tempo: 60,
  bowMarks: true,
  startUpBow: false,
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

  const stringIndex = instrument === undefined
    ? -1
    : stringNames(settings.instrument).indexOf(settings.string);
  if (instrument !== undefined && stringIndex === -1) {
    errors.push(`The ${instrument.name.toLowerCase()} has no ${settings.string} string.`);
  }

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

  const windows: Window[] = [];
  if (settings.open) {
    const openWindow = hand.windowAt(settings.string, OPEN_POSITION);
    if (openWindow === null) {
      return {
        etude,
        figures: 0,
        errors: [`The open ${settings.string} string isn't in this key — start on a finger.`],
      };
    }
    windows.push(openWindow);
  }
  for (let position = from; position <= to; position++) {
    windows.push(hand.windowAt(settings.string, position)!);
  }

  const play = (window: Window, figure: number[]) =>
    figure.map((rank) => noteToken(window.steps[rank - 1]!, window.fingers[rank - 1]!));

  const backwards = [...fingers].reverse();
  const palindrome = backwards.every((finger, i) => finger === fingers[i]);
  // Coming down starts in the top window unless the figure has already come down there.
  const descent = [...windows].reverse().slice(palindrome ? 1 : 0);

  const notes = [
    ...windows.flatMap((window) => play(window, fingers)),
    ...descent.flatMap((window) => play(window, backwards)),
  ];
  const figures = windows.length + descent.length;

  return {
    etude: { ...etude, notes: notes.join(" "), length: notes.length },
    figures,
    errors: [],
  };
}

// ---------------------------------------------------------------------------------------
// The query string: the page is the form, and the link is what it currently says.

const NUMBERS = ["from", "to", "tempo"] as const;
const SWITCHES = ["open", "bowMarks", "startUpBow"] as const;
// The meter is not in the link: it is the rhythm preset's, and comes back with it.
const TEXTS = ["title", "pattern", "instrument", "string", "mode", "key", "rhythm", "bowing"] as const;

export function climbToSearch(props: ClimbProps): string {
  const params = new URLSearchParams();
  for (const name of TEXTS) {
    const value = props[name];
    if (value !== undefined && value !== "" && value !== CLIMB_DEFAULTS[name as keyof typeof CLIMB_DEFAULTS]) {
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
