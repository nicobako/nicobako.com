// What an etude is, and how one becomes a tune.
//
// An etude here is a short pattern said several ways at once: which notes, which
// rhythm, which bowing, which fingers, in which mode, in which key, on which
// instrument. The premise of the thing is that the useful exercises come from letting
// the *time* patterns run at different lengths — notes of length 5 against a rhythm of
// 3 and a bowing of 2 do not repeat for 30 notes — so those three lists cycle
// independently and the generated tune runs until they realign (see `cycleLength`).
//
// The articulation — how the bow strokes, as against how many notes it takes at once —
// cycles with them, because a stroke is a claim about the bow and the bow is a time axis.
// It is optional: an empty field marks nothing and contributes nothing to the cycle.
//
// A token that is a *word* may carry a trailing count, so `q14 h` is fourteen quarters
// and a half and `stac3 mart` is three staccato then one hammered. The notes and bowing
// fields have no count, because there the number already *is* the token.
//
// **A finger is part of the note it plays**, written after it: `3.2` is degree 3 with the
// second finger. It is not a pattern of its own, because a finger means something only
// against a particular note — one that cycled separately would land on the wrong note
// every lap.
//
// The notes are spelled to be typed on a phone: digits, letters, `.` and `,` — the
// characters an Android keyboard has on its first page — rather than `'`, `+` or `-`.
//
// Two of the fields are not cycling axes, for reasons worth stating:
//
// - The **mode** rotates which letter degree 1 sits on, so every unaltered degree is a
//   white key and the tune is always written `K:C`. See `scale.ts`.
// - The **key** is a transposition handed to abcjs, and the **root octave** is the
//   register the music is written in. They are deliberately separate: the key picks a
//   pitch class only, so changing it never moves the octave and changing the octave
//   never moves the key.
//
// This module returns data only — an ABC string and a list of problems. Nothing here
// touches the DOM, and nothing outside `props.ts` calls it: an etude is written as
// `<Etude>`'s props, which `props.ts` turns into the record below, and the builder is a
// form over those same props.

import { NATURAL_OFFSETS, abcPitch, accidentalMark } from "../abc-pitch.ts";
import {
  degreeIndex,
  modeFor,
  normaliseOffset,
  type Mode,
  type ModeSlug,
} from "./scale.ts";
import { instrumentMatching, type ClefSlug } from "./tables/instruments.ts";
import {
  TECHNIQUE_CODES,
  techniqueFor,
  type Technique,
} from "./tables/articulations.ts";

/**
 * The unit note length. At 1/32 every duration the rhythm box can spell — including the
 * dotted ones — is a whole number of units, so no note ever needs a fraction.
 */
const UNIT_DENOMINATOR = 32;

const RHYTHM_UNITS: Record<string, number> = { s: 2, e: 4, q: 8, h: 16, w: 32 };

/** Runaway patterns are capped rather than allowed to generate thousands of bars. */
export const MAX_NOTES = 192;

// The four token grammars. They are exported because the chip editor in the builder is
// the *writer* of this spelling and these are what read it: one grammar, two directions,
// so a chip can never spell something its own lane cannot parse.
//
// Sharps and flats in front (`#` is accepted beside `s`, being where a musician looks for
// it), `u` and `d` after for an octave up or down, and `.` with a finger last.
export const NOTE_TOKEN = /^([s#b]*)([1-7])([ud]*)(?:\.([0-4]))?$/;
// The trailing digits are a repeat count: `q14` is fourteen quarters. A rhythm token is a
// letter, so a number on the end can only be a count — which is exactly why the three
// fields whose tokens are themselves numbers have no count. A *leading* 3 is unambiguous
// for the same reason, and makes a triplet: `3e` is three eighths in the time of two.
export const RHYTHM_TOKEN = /^(3)?([seqhw])(\.?)(\d*)$/;
export const ARTICULATION_TOKEN = /^([a-z]+)(\d*)$/;
export const BOWING_TOKEN = /^[1-9][0-9]*$/;
const METER_PATTERN = /^(\d+)\/(\d+)$/;

export interface NoteMember {
  /** Scale degree, 1–7. */
  degree: number;
  /** Octaves above (or below) the root octave. */
  octave: number;
  /** Semitones the typed accidentals move the degree by. */
  accidental: number;
  /** The finger marked on it, 0–4, or null for unmarked. */
  finger: number | null;
}

/**
 * One thing the bow does: a single note, or a double stop of several notes sounded
 * together. An event takes one duration from the rhythm and one place in the bowing
 * however many pitches it holds, which is what a double stop is — one stroke.
 */
export interface NoteEvent {
  members: NoteMember[];
}

export interface Etude {
  title: string;
  /** URL segment, derived from the title unless given. */
  slug: string;
  notes: string;
  rhythm: string;
  bowing: string;
  /** Bow strokes by note, by technique code; empty for an unmarked etude. */
  articulation: string;
  mode: ModeSlug;
  /** Semitones handed to abcjs as `visualTranspose`, `[-6, 5]`. */
  keyOffset: number;
  clef: ClefSlug;
  /** The octave degree 1 is written in; middle C is octave 4. */
  rootOctave: number;
  meter: string;
  tempo: number;
  /** How many notes to generate, or null to run until the three patterns realign. */
  length: number | null;
  /** Whether the tune is written under a repeat sign — played twice, as an exercise is. */
  repeat: boolean;
  showBowings: boolean;
  startUpBow: boolean;
}

export interface BuildResult {
  /** The ABC source, or "" when the etude could not be parsed. */
  abc: string;
  /** How many notes were generated. */
  noteCount: number;
  /** How many bars they filled — what the reader is actually looking at. */
  bars: number;
  /** How many notes one full cycle of notes, rhythm and bowing takes. */
  cycle: number;
  /** Semitones to hand abcjs; the source itself is always written on C. */
  transposition: number;
  /** Human-readable problems; `abc` is empty whenever this is non-empty. */
  errors: string[];
}

const DEFAULTS: Omit<Etude, "title" | "slug"> = {
  notes: "1 2 3 4 5 6 7 1'",
  rhythm: "q",
  bowing: "1",
  articulation: "",
  mode: "ionian",
  keyOffset: 0,
  clef: "treble",
  rootOctave: 4,
  meter: "4/4",
  tempo: 72,
  length: null,
  repeat: false,
  showBowings: true,
  startUpBow: false,
};

export function slugify(title: string): string {
  return title.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");
}

/**
 * An etude from as little as a title: everything else has a default, so declaring one is
 * a line. The slug is derived from the title unless it is given.
 */
export function defineEtude(spec: Partial<Etude> & { title: string }): Etude {
  return {
    ...DEFAULTS,
    slug: slugify(spec.title),
    ...spec,
    keyOffset: normaliseOffset(spec.keyOffset ?? DEFAULTS.keyOffset),
  };
}

/**
 * Lower-cased, because a phone keyboard capitalises the first letter of a field and every
 * pattern here is written in lower case.
 */
function tokenize(input: string): string[] {
  return input.trim().toLowerCase().split(/\s+/).filter(Boolean);
}

function gcd(a: number, b: number): number {
  return b === 0 ? a : gcd(b, a % b);
}

function lcm(a: number, b: number): number {
  return (a / gcd(a, b)) * b;
}

/**
 * The trailing count on a word token, or 1 when it has none.
 *
 * Capped at `MAX_NOTES` rather than left to the generator's own cap: `MAX_NOTES`
 * truncates the finished tune, and without a cap here `q99999` would be expanded long
 * before anything got to truncate it.
 */
function repeatCount(digits: string, token: string): { count: number; error?: string } {
  if (digits === "") return { count: 1 };
  const count = Number(digits);
  if (count === 0) {
    return { count: 0, error: `"${token}" asks for 0 of them — drop the 0 to say it once.` };
  }
  if (count > MAX_NOTES) {
    return {
      count: 0,
      error: `"${token}" asks for ${count}, past the limit of ${MAX_NOTES} notes.`,
    };
  }
  return { count };
}

export function parseMember(part: string): NoteMember | null {
  const match = NOTE_TOKEN.exec(part);
  if (!match) return null;
  const [, accidentals = "", degree = "1", octaves = "", finger] = match;
  return {
    degree: Number(degree),
    octave: (octaves.match(/u/g)?.length ?? 0) - (octaves.match(/d/g)?.length ?? 0),
    accidental:
      (accidentals.match(/[s#]/g)?.length ?? 0) - (accidentals.match(/b/g)?.length ?? 0),
    finger: finger === undefined ? null : Number(finger),
  };
}

/**
 * Whitespace separates events; `,` joins the notes of a double stop into one. Every
 * member is a note in its own right, so each carries its own accidental, octave and
 * finger — `b3.1,5.3` is a minor third, first finger on the lower note and third on
 * the upper.
 */
export function parseNotes(input: string): { notes: NoteEvent[]; errors: string[] } {
  const notes: NoteEvent[] = [];
  const errors: string[] = [];

  for (const token of tokenize(input)) {
    const members: NoteMember[] = [];
    for (const part of token.split(",")) {
      const member = parseMember(part);
      if (!member) {
        errors.push(
          `Note "${token}" isn't a degree 1–7 — optionally with s or b in front for sharp or flat, u or d after for an octave up or down, .0–.4 last for a finger, and , between the notes of a double stop.`,
        );
        members.length = 0;
        break;
      }
      members.push(member);
    }
    if (members.length > 0) notes.push({ members });
  }

  if (notes.length === 0 && errors.length === 0) errors.push("Add some notes.");
  return { notes, errors };
}

/**
 * An old notes field, and the fingering field it used to come with, in today's spelling.
 *
 * Notes used to be written `1'` and `7,` for octaves and `1+3` for a double stop, with the
 * fingers in a field of their own that cycled under them. Both spellings were hard to type
 * on a phone, and the separate fingering was hard to line up, so the fingers now ride on
 * the notes. A bookmark is an etude, so the builder runs an old link through this rather
 * than breaking it. Returns null when the input is not in the old spelling.
 */
export function fromLegacyNotes(notes: string, fingering = ""): string | null {
  const tokens = notes.trim().split(/\s+/).filter(Boolean);
  const legacyMember = /^([#b]*)([1-7])([',]*)$/;
  const isLegacy =
    tokens.length > 0 &&
    tokens.every((token) => token.split("+").every((part) => legacyMember.test(part)));
  if (!isLegacy) return null;

  const fingers = fingering.trim().split(/\s+/).filter(Boolean);
  return tokens
    .map((token, i) => {
      const fingered = fingers.length > 0 ? fingers[i % fingers.length]!.split("+") : [];
      return token
        .split("+")
        .map((part, m) => {
          const finger = fingered[m];
          const written = part.replace(/'/g, "u").replace(/,/g, "d");
          return finger !== undefined && /^[0-4]$/.test(finger) ? `${written}.${finger}` : written;
        })
        .join(",");
    })
    .join(" ");
}

/**
 * One note's worth of rhythm.
 *
 * `occupies` is counted in *thirds* of a unit rather than units, which is what keeps a
 * triplet exact: a triplet member is written at its plain duration and takes two thirds
 * of it, so measuring in thirds leaves every value a whole number and barlines land
 * where they should.
 */
export interface RhythmSlot {
  /** Written duration, in units of L — what goes after the note in the ABC. */
  duration: number;
  /** Time actually taken, in thirds of a unit. */
  occupies: number;
  /** Position within a triplet (0, 1 or 2), or null for a plain note. */
  tripletIndex: number | null;
}

/**
 * A leading `3` makes a triplet: one token that yields three notes. Expanding it here
 * rather than at generation time means the rest of the generator still sees a flat list
 * of one slot per note, so the cycling, bowing and beaming logic needs to know
 * nothing about tuplets — a triplet simply counts as three notes against the other
 * patterns, which is what makes it cycle against them.
 */
export function parseRhythm(input: string): { slots: RhythmSlot[]; errors: string[] } {
  const slots: RhythmSlot[] = [];
  const errors: string[] = [];

  for (const token of tokenize(input)) {
    const match = RHYTHM_TOKEN.exec(token);
    if (!match) {
      errors.push(
        `Rhythm "${token}" isn't one of s, e, q, h, w with an optional leading 3 for a triplet, an optional dot and an optional count — q. is a dotted quarter, 3e is an eighth triplet, q14 is fourteen quarters.`,
      );
      continue;
    }
    const [, triplet, letter = "q", dot = "", digits = ""] = match;
    const base = RHYTHM_UNITS[letter]!;
    const duration = dot ? base * 1.5 : base;
    const { count, error } = repeatCount(digits, token);
    if (error) {
      errors.push(error);
      continue;
    }
    for (let i = 0; i < count; i++) {
      if (triplet) {
        for (let index = 0; index < 3; index++) {
          slots.push({ duration, occupies: duration * 2, tripletIndex: index });
        }
      } else {
        slots.push({ duration, occupies: duration * 3, tripletIndex: null });
      }
    }
  }

  if (slots.length === 0 && errors.length === 0) errors.push("Add a rhythm.");
  return { slots, errors };
}

/**
 * The same duration written half as long: `h` → `q`, `q.` → `e.`. Null when the half has
 * no spelling — a 1/16 halves to a 1/32, which has no letter — and null for a triplet or
 * a counted token, neither of which is one note.
 *
 * It lives here, beside `RHYTHM_UNITS`, because the rhythm vocabulary has one definition
 * and everything that needs to divide a note has to ask the same table. `shift.ts` is the
 * caller: breaking a shift open takes half of a note to make room for the intermediate.
 */
export function halveToken(token: string): string | null {
  const match = RHYTHM_TOKEN.exec(token);
  if (!match) return null;
  const [, triplet, letter = "q", dot = "", digits = ""] = match;
  if (triplet || digits !== "") return null;

  const half = (RHYTHM_UNITS[letter]! * (dot ? 1.5 : 1)) / 2;
  const letters = Object.entries(RHYTHM_UNITS);
  const plain = letters.find(([, units]) => units === half);
  if (plain) return plain[0];
  const dotted = letters.find(([, units]) => units * 1.5 === half);
  return dotted ? `${dotted[0]}.` : null;
}

export function parseBowing(input: string): { groups: number[]; errors: string[] } {
  const groups: number[] = [];
  const errors: string[] = [];

  for (const token of tokenize(input)) {
    if (!BOWING_TOKEN.test(token)) {
      errors.push(`Bowing "${token}" isn't a slur length — use whole numbers, 1 for a separate bow.`);
      continue;
    }
    groups.push(Number(token));
  }

  if (groups.length === 0 && errors.length === 0) errors.push("Add a bowing.");
  return { groups, errors };
}

/**
 * Bow strokes by note: one technique code per note, with an optional count — `stac3 mart`
 * is three staccato then one hammered.
 *
 * An empty field is the normal case and not an error: the notes,
 * the rhythm and the bowing *are* the etude, while this is a marking on it.
 */
export function parseArticulation(input: string): {
  techniques: Technique[];
  errors: string[];
} {
  const techniques: Technique[] = [];
  const errors: string[] = [];

  for (const token of tokenize(input)) {
    const match = ARTICULATION_TOKEN.exec(token);
    const technique = match ? techniqueFor(match[1]!) : undefined;
    if (!match || !technique) {
      errors.push(
        `Articulation "${token}" isn't one of ${TECHNIQUE_CODES.join(", ")}, each with an optional count — stac3 is three staccato.`,
      );
      continue;
    }
    const { count, error } = repeatCount(match[2]!, token);
    if (error) {
      errors.push(error);
      continue;
    }
    for (let i = 0; i < count; i++) techniques.push(technique);
  }

  return { techniques, errors };
}

/**
 * How many notes it takes for the cycling patterns to line up again from the start.
 *
 * The articulation is one of them — a stroke belongs to the bow, which is a time axis —
 * and an unmarked etude passes 1, so its length is exactly what it was before the axis
 * existed.
 */
export function cycleLength(
  notes: number,
  rhythm: number,
  bowing: number,
  articulation = 1,
): number {
  return lcm(lcm(lcm(notes, rhythm), bowing), articulation);
}

/**
 * One note of an event: its fingering, the accidental it needs against what is already
 * in force in this bar, and its pitch. Duration is not included — a double stop carries
 * a single duration outside the brackets that hold its members.
 *
 * The mode rotates which letter the degree lands on and every unaltered degree is a
 * white key, so an accidental is written only where the note asked for one — but the
 * in-force map still earns its place, cancelling a `#7` with `=` later in the same bar.
 */
function renderMember(
  member: NoteMember,
  mode: Mode,
  rootOctave: number,
  inForce: Map<string, number>,
): string {
  const index = degreeIndex(mode, member.degree, member.octave) + 7 * (rootOctave - 4);
  const alteration = member.accidental;

  const current = inForce.get(String(index)) ?? 0;

  let out = "";
  if (member.finger !== null) out += `!${member.finger}!`;
  if (alteration !== current) {
    out += accidentalMark(alteration);
    inForce.set(String(index), alteration);
  }
  return out + abcPitch(index);
}

/** Semitones from middle C of a written member, before the key offset. */
function memberSemitones(member: NoteMember, mode: Mode, rootOctave: number): number {
  const index = degreeIndex(mode, member.degree, member.octave) + 7 * (rootOctave - 4);
  const octave = Math.floor(index / 7);
  return NATURAL_OFFSETS[index - octave * 7]! + 12 * octave + member.accidental;
}

/**
 * The lowest and highest note this etude sounds, in semitones from middle C.
 *
 * The builder shows it next to the instrument, because the one mistake this model makes
 * easy — a three-octave scale that walks off the top of the fingerboard — is invisible
 * until it is a complaint. Null when the notes cannot be read at all.
 */
export function soundingRange(etude: Etude): { low: number; high: number } | null {
  const { notes, errors } = parseNotes(etude.notes);
  if (errors.length > 0) return null;
  const mode = modeFor(etude.mode);
  const sounding = notes.flatMap((event) =>
    event.members.map(
      (member) => memberSemitones(member, mode, etude.rootOctave) + etude.keyOffset,
    ),
  );
  return { low: Math.min(...sounding), high: Math.max(...sounding) };
}

/**
 * Whether the music fits on the instrument the clef and root octave name.
 *
 * Only checked when the pair matches a known instrument, so an unusual combination is
 * allowed rather than second-guessed. It catches the one mistake this model makes easy:
 * a cello study left at the violin's root octave.
 */
function rangeErrors(etude: Etude, notes: NoteEvent[], mode: Mode): string[] {
  const instrument = instrumentMatching(etude.clef, etude.rootOctave);
  if (!instrument) return [];

  const sounding = notes.flatMap((event) =>
    event.members.map(
      (member) => memberSemitones(member, mode, etude.rootOctave) + etude.keyOffset,
    ),
  );
  const low = Math.min(...sounding);
  const high = Math.max(...sounding);
  const errors: string[] = [];
  if (low < instrument.lowest) {
    errors.push(
      `${Math.round(instrument.lowest - low)} semitones below the ${instrument.name.toLowerCase()}'s lowest note (${instrument.strings[0]}) — raise the root octave or the key.`,
    );
  }
  if (high > instrument.highest) {
    errors.push(
      `${Math.round(high - instrument.highest)} semitones above where the ${instrument.name.toLowerCase()} can play — lower the root octave or the key.`,
    );
  }
  return errors;
}

/**
 * Build the tune.
 *
 * Notes, rhythm and bowing are indexed independently — notes and rhythm by note number,
 * bowing by slur group — so a short list simply repeats under a longer one. Barlines are
 * placed by accumulated duration rather than by counting notes, which is what lets a
 * rhythm that does not divide the bar drift across it the way these exercises are meant
 * to.
 */
export function buildEtude(etude: Etude): BuildResult {
  const mode = modeFor(etude.mode);
  const { notes, errors: noteErrors } = parseNotes(etude.notes);
  const { slots, errors: rhythmErrors } = parseRhythm(etude.rhythm);
  const { groups, errors: bowingErrors } = parseBowing(etude.bowing);
  const { techniques, errors: articulationErrors } = parseArticulation(etude.articulation);

  const meterMatch = METER_PATTERN.exec(etude.meter.trim());
  const meterErrors = meterMatch ? [] : [`Meter "${etude.meter}" isn't a fraction like 4/4.`];

  const errors = [
    ...noteErrors,
    ...rhythmErrors,
    ...bowingErrors,
    ...articulationErrors,
    ...meterErrors,
    ...(noteErrors.length === 0 ? rangeErrors(etude, notes, mode) : []),
  ];
  if (errors.length > 0 || !meterMatch) {
    return { abc: "", noteCount: 0, bars: 0, cycle: 0, transposition: etude.keyOffset, errors };
  }

  const [, beats = "4", beatUnit = "4"] = meterMatch;
  const barUnits = (Number(beats) * UNIT_DENOMINATOR) / Number(beatUnit);
  if (!Number.isInteger(barUnits) || barUnits <= 0) {
    return {
      abc: "",
      noteCount: 0,
      bars: 0,
      cycle: 0,
      transposition: etude.keyOffset,
      errors: [`Meter "${etude.meter}" doesn't divide evenly.`],
    };
  }

  // Notes written with no space between them are beamed by abcjs, so the generator joins
  // everything inside one beat and breaks the beam at each beat boundary. Compound meters
  // beam in threes, which is what makes 6/8 group by the dotted quarter rather than the
  // eighth.
  const unitsPerBeat = UNIT_DENOMINATOR / Number(beatUnit);
  const beamGroup =
    Number(beatUnit) === 8 && Number(beats) % 3 === 0 ? unitsPerBeat * 3 : unitsPerBeat;

  // Time taken is counted in thirds of a unit throughout, so triplets stay exact.
  const barThirds = barUnits * 3;
  const beamThirds = beamGroup * 3;

  const bowedNotes = groups.reduce((sum, group) => sum + group, 0);
  const cycle = cycleLength(notes.length, slots.length, bowedNotes, techniques.length || 1);

  // A full cycle always ends on a slot boundary, but an explicit length need not, and
  // `(3` promises abcjs three notes — so a count that would stop mid-triplet is nudged on
  // to the end of it.
  let count = Math.min(etude.length ?? cycle, MAX_NOTES);
  for (;;) {
    const last = slots[(count - 1) % slots.length]!;
    if (last.tripletIndex === null || last.tripletIndex === 2) break;
    count += 1;
  }

  const body: string[] = [];
  let barText = "";
  let lastGroup = -1;
  let filled = 0;
  // Accidentals carry to the end of the bar in ABC, so the generator tracks what is
  // currently in force per written note and only writes a mark when it changes.
  let inForce = new Map<string, number>();

  let groupIndex = 0;
  let remainingInGroup = groups[0]!;
  let bowIsDown = !etude.startUpBow;
  // The technique is announced once per run rather than per note, so the loop has to
  // remember the one before — across barlines too, unlike the accidentals.
  let lastTechnique: Technique | null = null;

  for (let i = 0; i < count; i++) {
    const event = notes[i % notes.length]!;
    const slot = slots[i % slots.length]!;
    const startsGroup = remainingInGroup === groups[groupIndex]!;
    const groupSize = groups[groupIndex]!;

    const technique = techniques.length > 0 ? techniques[i % techniques.length]! : null;
    const bowed = technique?.bowed ?? true;

    let token = "";
    if (startsGroup && groupSize > 1) token += "(";
    // The tuplet marker sits inside a slur that opens here and before the bow mark, which
    // is the order abcjs reads as "this slur covers a triplet starting on a down-bow".
    if (slot.tripletIndex === 0) token += "(3";
    // The symbols are shared — a dot is staccato, spiccato or sautillé — so what names
    // the stroke is the word above the run. It goes in where the stroke changes, and the
    // one being left writes its own cancellation first: that is pizzicato's `arco`.
    if (technique !== lastTechnique) {
      if (lastTechnique?.cancel) token += `"^${lastTechnique.cancel}"`;
      if (technique?.instruction) token += `"^${technique.instruction}"`;
    }
    // A bow direction under pizzicato would be nonsense; the alternation itself carries on
    // underneath, so the bow comes back where it would have been.
    if (startsGroup && etude.showBowings && bowed) {
      token += bowIsDown ? "!downbow!" : "!upbow!";
    }
    // On the event, outside a double stop's brackets: a stroke is one thing the bow does,
    // however many notes it sounds. The fingers stay inside, one per member.
    if (technique?.mark) token += `!${technique.mark}!`;

    // A double stop is one event: its members go inside brackets and the duration sits
    // outside them, so the bow and the rhythm still see a single note.
    const members = event.members.map((member) =>
      renderMember(member, mode, etude.rootOctave, inForce),
    );
    token += members.length > 1 ? `[${members.join("")}]` : members[0]!;
    if (slot.duration !== 1) token += String(slot.duration);
    lastTechnique = technique;

    remainingInGroup -= 1;
    if (remainingInGroup === 0) {
      if (groupSize > 1) token += ")";
      groupIndex = (groupIndex + 1) % groups.length;
      remainingInGroup = groups[groupIndex]!;
      bowIsDown = !bowIsDown;
    }

    const beam = Math.floor(filled / beamThirds);
    if (barText !== "" && beam !== lastGroup) barText += " ";
    barText += token;
    lastGroup = beam;
    filled += slot.occupies;

    // A note that overruns the bar is left whole and the barline goes after it, so the
    // following bars stay aligned to the meter rather than to the overrun. A half-written
    // triplet is never split, since its three notes have to stay together.
    const tripletOpen = slot.tripletIndex !== null && slot.tripletIndex < 2;
    if (filled >= barThirds && !tripletOpen) {
      body.push(barText);
      barText = "";
      lastGroup = -1;
      filled -= barThirds;
      inForce = new Map();
    }
  }

  if (barText !== "") body.push(barText);

  // Four bars to a line keeps the source readable and gives abcjs a sensible wrap.
  // A repeat closes with `:|` instead of the final barline; with no `|:` to open it, which
  // in ABC means "back to the beginning" — and the beginning is where an exercise repeats
  // from, so there is nothing for an opening sign to say.
  const lines: string[] = [];
  for (let i = 0; i < body.length; i += 4) {
    const isLast = i + 4 >= body.length;
    const end = isLast ? (etude.repeat ? " :|" : " |]") : " |";
    lines.push(body.slice(i, i + 4).join(" | ") + end);
  }

  const title = etude.title.trim().replace(/[\r\n]+/g, " ") || "Etude";
  const abc = [
    "X:1",
    `T:${title}`,
    `M:${Number(beats)}/${Number(beatUnit)}`,
    `L:1/${UNIT_DENOMINATOR}`,
    `Q:1/4=${etude.tempo}`,
    // Always C, because the mode is a rotation of the white keys rather than a set of
    // accidentals, and the real key is the transposition. The clef is display only.
    `K:C clef=${etude.clef}`,
    ...lines,
  ].join("\n");

  return {
    abc,
    noteCount: count,
    bars: body.length,
    cycle,
    transposition: etude.keyOffset,
    errors: [],
  };
}
