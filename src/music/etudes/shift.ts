// Shifting: moving the left hand to another position, and how you practise one.
//
// In real music a shift is meant to be *invisible* — you hear the two notes and not the
// journey. Practising one means doing the opposite: you break it open by sounding the
// note the sliding finger passes through, which is the whole technique made audible.
// That extra note is the subject of this module.
//
// There are two ways to carry the hand, and which you use is a musical choice rather
// than a right answer:
//
// - **Old finger, old string** (`ofos`) — the finger already down slides along the string
//   into the new position, and the arriving finger drops from there. The intermediate
//   note is **the old string, the old finger, the new position**.
// - **New finger, new string** (`nfns`) — the finger that will play the arrival is set
//   down where the old hand was and slides into place. The intermediate note is **the new
//   string, the new finger, the old position**.
//
// So the rule is about strings, positions and fingers and nothing else, which is why
// `intermediateStop` needs no instrument and is four lines long. Going *down* is the same
// function with `from` and `to` swapped — and it gives a different note, which is exactly
// why this is a function rather than something each etude writes out by hand.
//
// **The intermediate must not alter the bowing.** If the departure is a down-bow and the
// arrival an up-bow, it stays that way; if the player wants both in one bow, the whole
// shift is slurred and the two real notes must still land on their own beats. Both follow
// from one rule, which `withShifts` is:
//
//   the rhythm and the bowing are stated over the *real* notes, and the intermediate is
//   absorbed into the bow of the note it slides with, taking half of that note's time.
//
// `ofos` slides out of the departure, so its intermediate joins the departure; `nfns`
// slides into the arrival, so its joins the arrival. Nothing else moves: the bow sequence
// is untouched, and because the stolen time comes out of the intermediate's own side, the
// real notes keep their places in the bar.
//
// This is not a second etude generator. It writes an etude's notes, rhythm and bowing in
// the spelling `etude.ts` reads and hands them to the same `<Etude>`, so the staff, the
// playback, the bow marks and the range check are the generator's.

import {
  halveToken,
  parseBowing,
  parseRhythm,
  RHYTHM_TOKEN,
} from "./etude.ts";
import { modeFor, MODES, type ModeSlug } from "./scale.ts";
import { instrumentFor } from "./tables/instruments.ts";
import {
  handFor,
  HIGHEST_POSITION,
  OPEN_POSITION,
  POSITION_INSTRUMENTS,
  stringNames,
  type Hand,
  type PositionInstrument,
  type Stop,
} from "./positions.ts";
import { ETUDE_DEFAULTS, keyOffset, type EtudeProps } from "./props.ts";
import { presetMeter } from "./presets.ts";

export type { Stop };
export { HIGHEST_POSITION, stringNames };

/**
 * A stop as a prop: the string's letter, the position, and the finger after a dot —
 * `g1.3` is the G string, first position, third finger, and `g0.0` is the open G. Spelled
 * this way, and not as three props each, because a note is one thing and because
 * `toString` is not a name a prop can have.
 */
const STOP_TOKEN = /^([a-g])([0-7])\.([0-4])$/;

export function parseStop(text: string): { stop: Stop | null; errors: string[] } {
  const match = STOP_TOKEN.exec(text.trim().toLowerCase());
  if (!match) {
    return {
      stop: null,
      errors: [
        `Note "${text}" should be a string, a position and a finger — g1.3 is the G string, first position, third finger.`,
      ],
    };
  }
  const [, letter = "g", position = "1", finger = "1"] = match;
  return {
    stop: {
      string: letter.toUpperCase(),
      position: Number(position),
      finger: Number(finger),
    },
    errors: [],
  };
}

/** A stop written back out as a prop: `{ string: "G", position: 1, finger: 3 }` → `g1.3`. */
export function stopText(stop: Stop): string {
  return `${stop.string.toLowerCase()}${stop.position}.${stop.finger}`;
}

export type ShiftMethod = "ofos" | "nfns";

export const SHIFT_METHODS: ShiftMethod[] = ["ofos", "nfns"];

/** Nico's own names for the two ways to carry the hand. */
export const METHOD_NAMES: Record<ShiftMethod, string> = {
  ofos: "Old finger, old string",
  nfns: "New finger, new string",
};

/** The whole rule: the note you sound between a shift's two notes to practise it. */
export function intermediateStop(from: Stop, to: Stop, method: ShiftMethod): Stop {
  return method === "ofos"
    ? { string: from.string, position: to.position, finger: from.finger }
    : { string: to.string, position: from.position, finger: to.finger };
}

/**
 * Which of the two real notes the intermediate belongs to — whose bow it rides in, and
 * whose time it takes half of. The old finger slides *out of* the departure; the new
 * finger slides *into* the arrival.
 */
export function slidingSide(method: ShiftMethod): "from" | "to" {
  return method === "ofos" ? "from" : "to";
}

/** A shift to break open, named by the real note it departs from. */
export interface ShiftPoint {
  at: number;
  method: ShiftMethod;
}

/** Notes, rhythm and bowing as `<Etude>` takes them, with the intermediates folded in. */
export interface ShiftExpansion {
  notes: string;
  rhythm: string;
  bowing: string;
  /** How many notes that is, intermediates included. */
  length: number;
  /** The intermediates actually written, in order — a degenerate shift writes none. */
  intermediates: Stop[];
  errors: string[];
}

/**
 * One rhythm token per real note, counts expanded (`q14` is fourteen of them). A triplet
 * is refused: a triplet token is three notes, and a shift's notes are not three.
 */
function statedRhythm(rhythm: string): { tokens: string[]; errors: string[] } {
  const tokens: string[] = [];
  // `parseRhythm` owns the messages for a rhythm that doesn't read; this only has to say
  // what is wrong about a rhythm that reads and still can't be one note per note.
  const errors = parseRhythm(rhythm).errors.slice();

  for (const token of rhythm.trim().toLowerCase().split(/\s+/).filter(Boolean)) {
    const match = RHYTHM_TOKEN.exec(token);
    if (!match) continue;
    const [, triplet, letter = "q", dot = "", digits = ""] = match;
    if (triplet) {
      errors.push(`A triplet ("${token}") is three notes, so it can't be one note of a shift.`);
      continue;
    }
    const count = digits === "" ? 1 : Number(digits);
    for (let i = 0; i < count; i++) tokens.push(`${letter}${dot}`);
  }

  return { tokens, errors };
}

/**
 * The real notes, with each shift's intermediate written in.
 *
 * `stops` are the notes as played, in order; a `ShiftPoint` says the move from
 * `stops[at]` to `stops[at + 1]` is a shift to break open. The rhythm and the bowing are
 * stated over those real notes and cycle, as they do everywhere else; what comes back is
 * written out in full, one value per note actually generated, so nothing downstream has
 * to know a shift happened.
 */
export function withShifts(
  hand: Hand,
  stops: Stop[],
  shifts: ShiftPoint[],
  rhythm: string,
  bowing: string,
): ShiftExpansion {
  const empty = { notes: "", rhythm: "", bowing: "", length: 0, intermediates: [] };
  // A shift etude says the same thing on the way up and the way down, so one mistake is
  // one message however many of its shifts it spoils.
  const seen = new Set<string>();
  const errors: string[] = [];
  const fail = (message: string) => {
    if (!seen.has(message)) {
      seen.add(message);
      errors.push(message);
    }
  };

  const { tokens, errors: rhythmErrors } = statedRhythm(rhythm);
  rhythmErrors.forEach(fail);
  const { groups, errors: bowingErrors } = parseBowing(bowing);
  bowingErrors.forEach(fail);
  if (stops.length === 0) fail("A shift needs two notes.");

  // Where the hand is, note by note. A stop the hand can't make is the one thing worth
  // naming precisely, since the reader chose it.
  const steps = stops.map((stop) => hand.stepOf(stop));
  steps.forEach((step, i) => {
    if (step === null) fail(describeStop(hand, stops[i]!));
  });

  // Which real note each intermediate attaches to, and what it is.
  const attached = new Map<number, Stop>();
  for (const { at, method } of shifts) {
    const from = stops[at];
    const to = stops[at + 1];
    if (from === undefined || to === undefined) {
      fail("A shift needs a note on each side of it.");
      continue;
    }
    if (from.position === to.position) {
      fail("A shift moves the hand — the two notes are in the same position.");
      continue;
    }
    const stop = intermediateStop(from, to, method);
    const step = hand.stepOf(stop);
    if (step === null) {
      fail(describeStop(hand, stop));
      continue;
    }
    // Shifting with one finger on one string lands the slide straight on its target: the
    // intermediate *is* an endpoint, and sounding it twice would teach nothing.
    if (step === steps[at] || step === steps[at + 1]) continue;

    const index = slidingSide(method) === "from" ? at : at + 1;
    if (attached.has(index)) {
      fail("Two shifts can't break the same note open — give each shift a note of its own.");
      continue;
    }
    attached.set(index, stop);
  }

  if (errors.length > 0) return { ...empty, errors };

  const notes: string[] = [];
  const rhythms: string[] = [];
  const bowings: number[] = [];
  const intermediates: Stop[] = [];

  // The bow is stated over the real notes, so it is counted over them too: a group grows
  // by however many intermediates its own notes carry, and the bow sequence is untouched.
  let groupIndex = 0;
  let remainingInGroup = groups[0]!;
  let grown = 0;

  for (let i = 0; i < stops.length; i++) {
    const token = tokens[i % tokens.length]!;
    const stop = stops[i]!;
    const intermediate = attached.get(i);

    if (intermediate === undefined) {
      notes.push(hand.tokenOf(stop)!);
      rhythms.push(token);
      grown += 1;
    } else {
      const half = halveToken(token);
      if (half === null) {
        return {
          ...empty,
          errors: [
            `A "${token}" can't be halved to make room for the intermediate note — give the shift a longer note.`,
          ],
        };
      }
      // The intermediate follows the departure and precedes the arrival: the slide runs
      // from the note it belongs to towards the other one.
      const pair =
        attachedBefore(shifts, i) ? [intermediate, stop] : [stop, intermediate];
      for (const member of pair) notes.push(hand.tokenOf(member)!);
      rhythms.push(half, half);
      intermediates.push(intermediate);
      grown += 2;
    }

    remainingInGroup -= 1;
    if (remainingInGroup === 0) {
      bowings.push(grown);
      grown = 0;
      groupIndex = (groupIndex + 1) % groups.length;
      remainingInGroup = groups[groupIndex]!;
    }
  }
  // A bowing cycling against the notes can be cut off mid-group at the end.
  if (grown > 0) bowings.push(grown);

  return {
    notes: notes.join(" "),
    rhythm: rhythms.join(" "),
    bowing: bowings.join(" "),
    length: notes.length,
    intermediates,
    errors: [],
  };
}

/** Whether the intermediate on this note belongs before it — a shift arriving here. */
function attachedBefore(shifts: ShiftPoint[], index: number): boolean {
  return shifts.some(
    (shift) => slidingSide(shift.method) === "to" && shift.at + 1 === index,
  );
}

/** Why the hand can't play a stop, in the reader's own terms. */
function describeStop(hand: Hand, stop: Stop): string {
  if (!hand.strings.includes(stop.string)) {
    return `The ${hand.instrument.name.toLowerCase()} has no ${stop.string} string.`;
  }
  // Open position and finger 0 both rest on the open string being a note of the key, and
  // a finger can't make it sharp or flat.
  if (stop.finger === 0 || stop.position === OPEN_POSITION) {
    return `The open ${stop.string} string isn't in this key — start on a finger.`;
  }
  return `Position ${stop.position} on the ${stop.string} string is past position ${HIGHEST_POSITION}.`;
}

// ---------------------------------------------------------------------------------------
// The etude: one shift, isolated.

export interface ShiftProps {
  title?: string;
  instrument?: PositionInstrument;
  mode?: ModeSlug;
  /** A tonic in the mode (`"D"`) or a semitone offset from C, as `<Etude>` takes it. */
  key?: string | number;
  /** The note the shift leaves: string, position and finger, as `g1.3`. */
  from?: string;
  /** The note it arrives on. */
  to?: string;
  method?: ShiftMethod;
  /** Whether the shift back down is written too. Isolating a shift means both ways. */
  back?: boolean;
  /** Whether the etude is written under a repeat sign. */
  repeat?: boolean;
  /** One value per *real* note, cycling; the intermediate takes half of its own side. */
  rhythm?: string;
  /** By default, the meter the rhythm is filed with in `presets.ts`. */
  meter?: string;
  /** Slur lengths over the real notes. */
  bowing?: string;
  tempo?: number;
  bowMarks?: boolean;
  startUpBow?: boolean;
}

export interface ShiftResult {
  /** The etude, as `<Etude>`'s props — empty notes when there are errors. */
  etude: EtudeProps;
  /** The intermediate note of each shift written, in order. */
  intermediates: Stop[];
  errors: string[];
}

/**
 * Nico's own first example: C4 with the third finger in first position on the G string,
 * up to E4 with the second finger in fourth position, and back.
 */
export const SHIFT_DEFAULTS = {
  title: "Shift Isolation",
  instrument: "violin",
  mode: "ionian",
  key: "C",
  from: "g1.3",
  to: "g4.2",
  method: "ofos",
  back: true,
  repeat: true,
  rhythm: "h h",
  bowing: "1",
  tempo: 60,
  bowMarks: true,
  startUpBow: false,
} satisfies Omit<Required<ShiftProps>, "meter">;

/** The shift, written out as an etude. */
export function shiftEtude(props: ShiftProps): ShiftResult {
  const settings = { ...SHIFT_DEFAULTS, ...props };
  const errors: string[] = [];

  const instrument = POSITION_INSTRUMENTS.includes(settings.instrument)
    ? instrumentFor(settings.instrument)
    : undefined;
  if (instrument === undefined) {
    errors.push(
      `Instrument "${settings.instrument}" isn't one of ${POSITION_INSTRUMENTS.join(", ")}.`,
    );
  }

  const mode = MODES.some((m) => m.slug === settings.mode) ? modeFor(settings.mode) : undefined;
  if (mode === undefined) {
    errors.push(`Mode "${settings.mode}" isn't one of ${MODES.map((m) => m.slug).join(", ")}.`);
  }

  const offset = mode === undefined ? null : keyOffset(mode.slug, settings.key);
  if (mode !== undefined && offset === null) {
    errors.push(`Key "${settings.key}" isn't a tonic in ${mode.slug}.`);
  }

  if (!SHIFT_METHODS.includes(settings.method)) {
    errors.push(`Shift "${settings.method}" isn't one of ${SHIFT_METHODS.join(", ")}.`);
  }

  const meter =
    settings.meter ?? presetMeter(settings.rhythm, 2) ?? ETUDE_DEFAULTS.meter;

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
    repeat: settings.repeat,
    bowMarks: settings.bowMarks,
    startUpBow: settings.startUpBow,
  };

  if (errors.length > 0 || instrument === undefined || mode === undefined || offset === null) {
    return { etude, intermediates: [], errors };
  }

  const { stop: from, errors: fromErrors } = parseStop(settings.from);
  const { stop: to, errors: toErrors } = parseStop(settings.to);
  if (from === null || to === null) {
    return { etude, intermediates: [], errors: [...fromErrors, ...toErrors] };
  }

  // Isolating a shift means practising it both ways. The pivot note is written twice —
  // once as the ascent's arrival, once as the descent's departure — because each shift is
  // a gesture of its own, with its own intermediate and its own bow.
  const stops = settings.back ? [from, to, to, from] : [from, to];
  const shifts: ShiftPoint[] = settings.back
    ? [{ at: 0, method: settings.method }, { at: 2, method: settings.method }]
    : [{ at: 0, method: settings.method }];

  const hand = handFor(instrument, mode, offset);
  const expanded = withShifts(hand, stops, shifts, settings.rhythm, settings.bowing);
  if (expanded.errors.length > 0) {
    return { etude, intermediates: [], errors: expanded.errors };
  }

  return {
    etude: {
      ...etude,
      notes: expanded.notes,
      rhythm: expanded.rhythm,
      bowing: expanded.bowing,
      length: expanded.length,
    },
    intermediates: expanded.intermediates,
    errors: [],
  };
}

// ---------------------------------------------------------------------------------------
// The query string: the page is the form, and the link is what it currently says.

const NUMBERS = ["tempo"] as const;
const SWITCHES = ["back", "repeat", "bowMarks", "startUpBow"] as const;
// The meter is not in the link: it is the rhythm preset's, and comes back with it.
const TEXTS = [
  "title",
  "instrument",
  "mode",
  "key",
  "from",
  "to",
  "method",
  "rhythm",
  "bowing",
] as const;

export function shiftToSearch(props: ShiftProps): string {
  const params = new URLSearchParams();
  const mode = props.mode ?? SHIFT_DEFAULTS.mode;
  for (const name of TEXTS) {
    const value = props[name];
    if (value === undefined || value === "") continue;
    if (name === "key") {
      // A key is compared as an offset, since the form holds one and the default is a
      // tonic — and a tonic means nothing without its mode beside it.
      const offset = keyOffset(mode, value);
      if (offset !== null && offset !== keyOffset(mode, SHIFT_DEFAULTS.key)) {
        params.set(name, String(offset));
      }
      continue;
    }
    if (value !== SHIFT_DEFAULTS[name]) params.set(name, String(value));
  }
  for (const name of NUMBERS) {
    const value = props[name];
    if (value !== undefined && value !== SHIFT_DEFAULTS[name]) params.set(name, String(value));
  }
  for (const name of SWITCHES) {
    const value = props[name];
    if (value !== undefined && value !== SHIFT_DEFAULTS[name]) params.set(name, value ? "1" : "0");
  }
  const search = params.toString();
  return search === "" ? "" : `?${search}`;
}

export function shiftFromSearch(search: string): ShiftProps {
  const params = new URLSearchParams(search);
  const props: ShiftProps = {};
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
