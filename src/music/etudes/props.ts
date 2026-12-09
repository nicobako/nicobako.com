// The etude as a set of props: what `<Etude>` takes, and the one place that says so.
//
// `etude.ts` is the model and the generator; its `Etude` record is what the generator
// needs, spelled the way the generator wants it (a clef, a semitone offset). This module
// is the *interface* in front of it, spelled the way a person writes an etude by hand:
//
//   <Etude notes="1 3 5 1u" rhythm="e" bowing="2" mode="dorian" key="D" />
//
// Every prop is optional, and an etude with none is the builder's opening scale. The
// three lists that cycle, and the articulation, are the same little languages the
// builder's lanes edit (see `etude.ts` for the grammar). The key may be a tonic name in
// the etude's mode (`key="D"` with `mode="dorian"` is D Dorian) or a semitone offset; the
// instrument picks the clef and a register, and `octave` overrides the register.
//
// The builder is not a second implementation of any of this. It is a form whose fields
// are these props: it reads them into an `EtudeSettings`, hands them to the same
// `buildFromProps` the component calls at build time, and keeps them in the query string
// through `toSearch`/`fromSearch` below. Two types hold the two sides together, so that
// changing the interface here fails `npm run check` until the builder follows:
//
// - `EtudeSettings` has every prop as a *required* key, so the builder's `readSettings`
//   does not compile until it says what its form holds for a new prop.
// - `PARAM_NAMES` is a record over the props, so a new prop needs a query-string name
//   before anything compiles, and the builder's writers are a record over the same keys.

import {
  buildEtude,
  defineEtude,
  fromLegacyNotes,
  parseNotes,
  type BuildResult,
  type Etude,
} from "./etude.ts";
import { KEYS, MODES, normaliseOffset, type ModeSlug } from "./scale.ts";
import { INSTRUMENTS, type Instrument, type InstrumentSlug } from "./tables/instruments.ts";

export interface EtudeProps {
  /** Written above the staff, and the name a download is saved under. */
  title?: string;
  /** Scale degrees, each optionally fingered: `1.0 2.1 3.2 b3,5`. */
  notes?: string;
  /** One rhythm letter per note, cycling: `q e e`, `3e`, `q. e`, `q14 h`. */
  rhythm?: string;
  /** Slur lengths, cycling: `1` is separate bows, `2 1 1` slurs two then two separate. */
  bowing?: string;
  /** Bow strokes by note, cycling: `stac3 mart`. Empty marks nothing. */
  articulation?: string;
  mode?: ModeSlug;
  /** A tonic in the etude's mode (`"D"`, `"Bb"`, `"F#"`), or a semitone offset from C. */
  key?: string | number;
  instrument?: InstrumentSlug;
  /** The octave degree 1 is written in (middle C is 4); the instrument's own by default. */
  octave?: number;
  meter?: string;
  /** Quarter notes a minute. */
  tempo?: number;
  /** How many notes to write; by default, until the cycling lists line up again. */
  length?: number;
  /** Whether the etude is written under a repeat sign. */
  repeat?: boolean;
  /** Whether bow directions are marked at the start of each stroke. */
  bowMarks?: boolean;
  /** Whether the first stroke is an up-bow. */
  startUpBow?: boolean;
}

/**
 * The props' names as a plain union. Mapping over this rather than `keyof EtudeProps`
 * directly is what makes `EtudeSettings` keep its keys required: a mapped type over
 * `keyof` copies the `?` across, and `-?` would strip the `undefined` with it.
 */
type PropName = keyof EtudeProps;

/**
 * Every prop present as a key, with `undefined` for "not set".
 *
 * What a form reads into: it has to account for every prop, and leaving the length box
 * empty is a real answer, so a value may still be missing.
 */
export type EtudeSettings = { [K in PropName]: EtudeProps[K] };


/**
 * What an etude is when a prop is left out. The builder opens on exactly this: a scale up
 * and down, plainly bowed, so the page starts on something playable and the drift is
 * something you do to it. `octave` and `length` have no entry because their defaults are
 * derived — the instrument's register, and one full cycle.
 */
export const ETUDE_DEFAULTS = {
  title: "Etude",
  notes: "1 2 3 4 5 6 7 1u 7 6 5 4 3 2",
  rhythm: "q",
  bowing: "1",
  articulation: "",
  mode: "ionian",
  key: 0,
  instrument: "violin",
  meter: "4/4",
  tempo: 52,
  repeat: false,
  bowMarks: true,
  startUpBow: false,
} satisfies Omit<Required<EtudeProps>, "octave" | "length">;

/**
 * The query-string name of each prop. The short ones are historical: they are what links
 * and the builder's shelf already carry, so they stay.
 */
export const PARAM_NAMES: { [K in keyof EtudeProps]-?: string } = {
  title: "title",
  notes: "notes",
  rhythm: "rhythm",
  bowing: "bowing",
  articulation: "articulation",
  mode: "mode",
  key: "key",
  instrument: "instrument",
  octave: "octave",
  meter: "meter",
  tempo: "tempo",
  length: "length",
  repeat: "repeat",
  bowMarks: "bows",
  startUpBow: "up",
};

const PROP_ORDER = Object.keys(PARAM_NAMES) as (keyof EtudeProps)[];

/** `♭`, `♯` and a lower-case letter all mean what a keyboard would make you type. */
function normaliseTonic(name: string): string {
  return name.trim().replace(/♭/g, "b").replace(/♯/g, "#").toLowerCase();
}

/**
 * The semitone offset a key prop names, or null when it names nothing.
 *
 * A number, or a string of one, is an offset from C. Anything else is a tonic spelled as
 * the key list spells it, looked up in the etude's mode — so `"D"` is a different offset
 * in Dorian than in Ionian, which is the point: it is the note the etude is *on*.
 */
export function keyOffset(mode: ModeSlug, key: string | number): number | null {
  if (typeof key === "number") return Number.isFinite(key) ? normaliseOffset(key) : null;
  if (/^\s*[+-]?\d+\s*$/.test(key)) return normaliseOffset(Number(key));
  const wanted = normaliseTonic(key);
  const match = KEYS[mode].find((candidate) => normaliseTonic(candidate.tonicName) === wanted);
  return match === undefined ? null : match.offset;
}

/** The tonic a key offset lands on in this mode — what `key` is written as by hand. */
export function tonicName(mode: ModeSlug, offset: number): string {
  return KEYS[mode].find((candidate) => candidate.offset === normaliseOffset(offset))!.tonicName;
}

export function instrumentOf(props: EtudeProps): Instrument | undefined {
  const slug = props.instrument ?? ETUDE_DEFAULTS.instrument;
  return INSTRUMENTS.find((candidate) => candidate.slug === slug);
}

/**
 * The props, defaults filled, as the record the generator reads — plus whatever about
 * them could not be read. The four lists are not checked here; `buildEtude` does that,
 * per list, with messages the builder places under each lane.
 */
export function etudeFromProps(props: EtudeProps): { etude: Etude; errors: string[] } {
  const errors: string[] = [];

  let mode = props.mode ?? ETUDE_DEFAULTS.mode;
  if (!MODES.some((candidate) => candidate.slug === mode)) {
    errors.push(`Mode "${mode}" isn't one of ${MODES.map((m) => m.slug).join(", ")}.`);
    mode = ETUDE_DEFAULTS.mode;
  }

  let instrument = instrumentOf(props);
  if (instrument === undefined) {
    errors.push(
      `Instrument "${props.instrument}" isn't one of ${INSTRUMENTS.map((i) => i.slug).join(", ")}.`,
    );
    instrument = INSTRUMENTS[0]!;
  }

  const key = props.key ?? ETUDE_DEFAULTS.key;
  let offset = keyOffset(mode, key);
  if (offset === null) {
    errors.push(
      `Key "${key}" isn't a tonic in ${mode} — one of ${KEYS[mode].map((k) => k.tonicName).join(", ")} — or a number of semitones.`,
    );
    offset = 0;
  }

  const etude = defineEtude({
    title: props.title ?? ETUDE_DEFAULTS.title,
    notes: props.notes ?? ETUDE_DEFAULTS.notes,
    rhythm: props.rhythm ?? ETUDE_DEFAULTS.rhythm,
    bowing: props.bowing ?? ETUDE_DEFAULTS.bowing,
    articulation: props.articulation ?? ETUDE_DEFAULTS.articulation,
    mode,
    keyOffset: offset,
    // The clef is the instrument's; nothing else about the instrument reaches the
    // generator, because the register is the root octave and that is set on its own.
    clef: instrument.clef,
    rootOctave: props.octave ?? instrument.rootOctave,
    meter: props.meter ?? ETUDE_DEFAULTS.meter,
    tempo: props.tempo ?? ETUDE_DEFAULTS.tempo,
    length: props.length !== undefined && props.length > 0 ? props.length : null,
    repeat: props.repeat ?? ETUDE_DEFAULTS.repeat,
    showBowings: props.bowMarks ?? ETUDE_DEFAULTS.bowMarks,
    startUpBow: props.startUpBow ?? ETUDE_DEFAULTS.startUpBow,
  });

  return { etude, errors };
}

/**
 * Build the tune the props describe. The one entry point both sides use: `Etude.astro`
 * at build time, and the builder in the browser on every change.
 */
export function buildFromProps(props: EtudeProps): BuildResult & { etude: Etude } {
  const { etude, errors } = etudeFromProps(props);
  const result = buildEtude(etude);
  if (errors.length === 0) return { ...result, etude };
  return { ...result, abc: "", errors: [...errors, ...result.errors], etude };
}

// ---------------------------------------------------------------------------------------
// The query string: an etude is a link, and a saved etude on the shelf is one of these.

/**
 * Props as a query string, leading `?` included. A switch is written only when it is off
 * its default, which is what links have always carried (`bows=0`, `up=1`); the key is
 * written as an offset, because a tonic name means nothing without its mode beside it.
 */
export function toSearch(props: EtudeProps): string {
  const params = new URLSearchParams();
  const mode = props.mode ?? ETUDE_DEFAULTS.mode;
  for (const prop of PROP_ORDER) {
    const value = props[prop];
    if (value === undefined || value === "") continue;
    if (prop === "bowMarks" || prop === "startUpBow" || prop === "repeat") {
      if (value !== ETUDE_DEFAULTS[prop]) params.set(PARAM_NAMES[prop], value ? "1" : "0");
      continue;
    }
    if (prop === "key") {
      const offset = keyOffset(mode, value as string | number);
      params.set(PARAM_NAMES.key, String(offset ?? value));
      continue;
    }
    params.set(PARAM_NAMES[prop], String(value));
  }
  const search = params.toString();
  return search === "" ? "" : `?${search}`;
}

/** A number from the query string, or nothing for an empty or unreadable one. */
function numberParam(value: string | null): number | undefined {
  if (value === null || value.trim() === "") return undefined;
  const number = Number(value);
  return Number.isFinite(number) ? number : undefined;
}

/**
 * Props back out of a query string — every prop the string carries and none it does
 * not. Links made before today's spellings are respelled rather than left to fail,
 * because a bookmark is an etude.
 */
export function fromSearch(search: string): EtudeProps {
  const params = new URLSearchParams(search);
  const get = (prop: keyof EtudeProps) => params.get(PARAM_NAMES[prop]);

  // Modes used to be parallel — major and minor on one tonic — and are now rotations
  // of one parent scale. Aeolian *is* natural minor, so an old link keeps its sound:
  // written on A at root 3 and transposed up a minor third, the tonic lands on the
  // same C it always did. Only applied when the link carries no key of its own.
  const legacyMode = get("mode");
  if ((legacyMode === "major" || legacyMode === "minor") && get("key") === null) {
    params.set(PARAM_NAMES.mode, legacyMode === "major" ? "ionian" : "aeolian");
    params.set(PARAM_NAMES.key, legacyMode === "major" ? "0" : "3");
    params.set(PARAM_NAMES.octave, legacyMode === "major" ? "4" : "3");
  }

  // Notes used to be spelled `1'`, `7,` and `1+3`, with the fingers in a field of their
  // own. An old one is respelled, fingers moved onto the notes.
  const notes = get("notes");
  if (notes !== null && (params.has("fingering") || parseNotes(notes).errors.length > 0)) {
    const respelled = fromLegacyNotes(notes, params.get("fingering") ?? "");
    if (respelled !== null) params.set(PARAM_NAMES.notes, respelled);
  }

  const settings: EtudeSettings = {
    title: get("title") ?? undefined,
    notes: get("notes") ?? undefined,
    rhythm: get("rhythm") ?? undefined,
    bowing: get("bowing") ?? undefined,
    articulation: get("articulation") ?? undefined,
    mode: (get("mode") ?? undefined) as ModeSlug | undefined,
    key: get("key") ?? undefined,
    instrument: (get("instrument") ?? undefined) as InstrumentSlug | undefined,
    octave: numberParam(get("octave")),
    meter: get("meter") ?? undefined,
    tempo: numberParam(get("tempo")),
    length: numberParam(get("length")),
    repeat: get("repeat") === null ? undefined : get("repeat") === "1",
    bowMarks: get("bowMarks") === null ? undefined : get("bowMarks") !== "0",
    startUpBow: get("startUpBow") === null ? undefined : get("startUpBow") === "1",
  };
  return Object.fromEntries(
    Object.entries(settings).filter(([, value]) => value !== undefined),
  ) as EtudeProps;
}

// ---------------------------------------------------------------------------------------
// The component, written out: what the builder copies so an etude made by tapping can be
// pasted into a page.

/** An attribute value as Astro reads it: quoted when it can be, an expression when not. */
function attribute(name: string, value: string | number | boolean): string {
  if (value === true) return name;
  if (typeof value === "string" && !/["{}]/.test(value)) return `${name}="${value}"`;
  return `${name}={${JSON.stringify(value)}}`;
}

/**
 * `<Etude … />` for these props, leaving out every one that is already its default — so
 * what is written is what makes this etude this etude. The key is written as its tonic
 * and the octave only when it is not the instrument's own.
 */
export function componentSource(props: EtudeProps): string {
  const mode = props.mode ?? ETUDE_DEFAULTS.mode;
  const instrument = instrumentOf(props);
  const attributes: string[] = [];

  for (const prop of PROP_ORDER) {
    const value = props[prop];
    if (value === undefined) continue;
    if (prop === "octave") {
      if (value !== instrument?.rootOctave) attributes.push(attribute(prop, value));
      continue;
    }
    if (prop === "length") {
      if (typeof value === "number" && value > 0) attributes.push(attribute(prop, value));
      continue;
    }
    if (prop === "key") {
      const offset = keyOffset(mode, value as string | number);
      if (offset === null) attributes.push(attribute(prop, value));
      else if (offset !== ETUDE_DEFAULTS.key) attributes.push(attribute(prop, tonicName(mode, offset)));
      continue;
    }
    if (value !== ETUDE_DEFAULTS[prop]) attributes.push(attribute(prop, value));
  }

  if (attributes.length === 0) return "<Etude />";
  return `<Etude\n${attributes.map((line) => `  ${line}`).join("\n")}\n/>`;
}
