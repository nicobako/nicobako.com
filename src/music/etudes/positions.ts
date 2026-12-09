// Where a finger is: the left hand on violin and viola, as a position on a string.
//
// This was `climb.ts`'s, and is now shared, because a shift is two of these — possibly on
// two strings — and the rule for a shift's intermediate note is written in exactly these
// terms: a string, a position and a finger. `shift.ts` and `climb.ts` are its callers.
//
// Positions are **diatonic**, the way a violinist counts them: in first position the
// first finger plays the scale note just above the open string, and each position up
// moves the whole hand one scale note. The four fingers play four consecutive scale
// notes, so a half step falls on a different pair of fingers in each position — which is
// a large part of what any position study is for.
//
// **Position 0 is the open string**: the open string and the three notes above it, played
// 0 1 2 3. It exists only when the open string is in the key, since a finger can't make
// it sharp or flat.
//
// Everything here is arithmetic on one integer, a *scale step* counted from written
// degree 1 at the instrument's root octave: step 0 is degree 1, step 7 is degree 1 an
// octave up, step -1 is degree 7 below. That integer is also what `etude.ts` reads, as a
// note token, so nothing in this file is a second way of saying what a note is.
//
// Violin and viola only. A cellist's hand covers a third, not four scale notes, and the
// cello counts positions by half steps; a cello version would be different arithmetic.

import { NATURAL_OFFSETS } from "../abc-pitch.ts";
import type { Mode } from "./scale.ts";
import { instrumentFor, type Instrument, type InstrumentSlug } from "./tables/instruments.ts";

/** How far up the string a position can be asked for. */
export const HIGHEST_POSITION = 7;

/** The open string, which is the window below first position. */
export const OPEN_POSITION = 0;

export type PositionInstrument = Extract<InstrumentSlug, "violin" | "viola">;

export const POSITION_INSTRUMENTS: PositionInstrument[] = ["violin", "viola"];

/** One place the hand puts one finger. Finger 0 is the open string. */
export interface Stop {
  /** The string's letter, as the instrument names it: `"A"`. */
  string: string;
  position: number;
  finger: number;
}

/** One place the hand sits: four scale steps, and the finger on each. */
export interface Window {
  steps: number[];
  fingers: number[];
}

/** `"A4"` → semitones from middle C. */
export function stringSemitones(name: string): number {
  const match = /^([A-G])([#b]?)(-?\d+)$/.exec(name);
  if (!match) throw new Error(`Can't read the string "${name}".`);
  const [, letter = "C", accidental = "", octave = "4"] = match;
  const natural = NATURAL_OFFSETS["CDEFGAB".indexOf(letter)]!;
  const alteration = accidental === "#" ? 1 : accidental === "b" ? -1 : 0;
  return natural + alteration + 12 * (Number(octave) - 4);
}

/** The letters an instrument's strings are known by, low to high. */
export function stringNames(instrument: PositionInstrument): string[] {
  return instrumentFor(instrument).strings.map((name) => name.replace(/-?\d+$/, ""));
}

/**
 * Scale steps, counted from written degree 1 at the instrument's root octave: step 0 is
 * degree 1, step 7 is degree 1 an octave up, step -1 is degree 7 below. Everything about
 * which note a finger plays is arithmetic on this one integer.
 */
export function stepSemitones(
  step: number,
  rotation: number,
  rootOctave: number,
  offset: number,
): number {
  const letters = rotation + step + 7 * (rootOctave - 4);
  const octave = Math.floor(letters / 7);
  return 12 * octave + NATURAL_OFFSETS[letters - 7 * octave]! + offset;
}

/** A step as a note token `etude.ts` reads, with its finger: `2u.1`. */
export function noteToken(step: number, finger: number): string {
  const octave = Math.floor(step / 7);
  const degree = step - 7 * octave + 1;
  const marks = octave > 0 ? "u".repeat(octave) : "d".repeat(-octave);
  return `${degree}${marks}.${finger}`;
}

/**
 * The hand on one instrument, in one key: what it can reach, and where.
 *
 * An instrument, a mode and a key offset resolve to this once, and then every question
 * about where a finger goes is a method on it. Each answers `null` rather than throwing,
 * because the caller is the one with a message to write — the climb and a shift report
 * different things about the same unreachable note.
 */
export interface Hand {
  instrument: Instrument;
  /** The letters of its strings, low to high. */
  strings: string[];
  /** Semitones from middle C for a scale step. */
  semitonesOf(step: number): number;
  /** The scale step first position's first finger plays on this string. */
  firstFingerStep(string: string): number | null;
  /** The open string's own scale step, or null when the key doesn't contain it. */
  openStep(string: string): number | null;
  /** The four steps under the hand in this position, and the finger on each. */
  windowAt(string: string, position: number): Window | null;
  /** The scale step a stop plays, or null when the hand can't make it. */
  stepOf(stop: Stop): number | null;
  /** A stop as a note token `etude.ts` reads, or null when the hand can't make it. */
  tokenOf(stop: Stop): string | null;
}

export function handFor(instrument: Instrument, mode: Mode, offset: number): Hand {
  const strings = instrument.strings.map((name) => name.replace(/-?\d+$/, ""));
  const semitonesOf = (step: number) =>
    stepSemitones(step, mode.rotation, instrument.rootOctave, offset);

  const firstFingerStep = (string: string): number | null => {
    const index = strings.indexOf(string);
    if (index === -1) return null;
    const open = stringSemitones(instrument.strings[index]!);
    // The first scale step above the open string: first position's first finger.
    let first = -7 * 6;
    while (semitonesOf(first) <= open) first += 1;
    return first;
  };

  const openStep = (string: string): number | null => {
    const index = strings.indexOf(string);
    const first = firstFingerStep(string);
    if (index === -1 || first === null) return null;
    // A finger can't make the open string sharp or flat, so it is only in play when the
    // step below first finger lands exactly on it.
    const open = stringSemitones(instrument.strings[index]!);
    return semitonesOf(first - 1) === open ? first - 1 : null;
  };

  const windowAt = (string: string, position: number): Window | null => {
    if (!Number.isInteger(position) || position < OPEN_POSITION || position > HIGHEST_POSITION) {
      return null;
    }
    if (position === OPEN_POSITION) {
      const open = openStep(string);
      if (open === null) return null;
      return { steps: [open, open + 1, open + 2, open + 3], fingers: [0, 1, 2, 3] };
    }
    const first = firstFingerStep(string);
    if (first === null) return null;
    const base = first + position - 1;
    return { steps: [base, base + 1, base + 2, base + 3], fingers: [1, 2, 3, 4] };
  };

  const stepOf = (stop: Stop): number | null => {
    // Finger 0 is the open string, whatever position the hand is otherwise in.
    if (stop.finger === 0) return openStep(stop.string);
    const window = windowAt(stop.string, stop.position);
    if (window === null) return null;
    const index = window.fingers.indexOf(stop.finger);
    return index === -1 ? null : window.steps[index]!;
  };

  return {
    instrument,
    strings,
    semitonesOf,
    firstFingerStep,
    openStep,
    windowAt,
    stepOf,
    tokenOf: (stop: Stop) => {
      const step = stepOf(stop);
      return step === null ? null : noteToken(step, stop.finger);
    },
  };
}
