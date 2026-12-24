// `/llms.txt` — the site, written for an agent rather than a reader.
//
// The premise: there is no API here and nothing runs on a server, but eight pages take
// their whole state from the query string, so **a URL is the API call**. Someone asking
// an AI to "make me something with nicobako.com" wants a link back to nicobako.com, and
// this file is what lets an agent build one that works.
//
// It is deliberately *not* an index of the site. An index would tell an agent what exists;
// this tells it which tool to reach for given what was asked, and how to spell that tool's
// URL. The routing — etude builder or ABC editor? — is the part a table cannot answer and
// the part Nico asked for.
//
// ## Written frame, generated inserts
//
// The judgement is written here; every fact is read out of the module that owns it. The
// parameter names come from `PARAM_NAMES`, the defaults from `ETUDE_DEFAULTS`,
// `CLIMB_DEFAULTS` and `SHIFT_DEFAULTS`, the vocabularies from the tables, the token
// grammars from the regexes `etude.ts` exports, and **every example URL is built by
// calling the real `toSearch`** rather than typed out. So a parameter cannot be renamed
// without this file following, and a published example cannot rot into a dead link.
//
// Three pages (vibrato, ear training, noise) read their parameters inline in the page's
// own script and export no grammar, so their names are written out below with a comment
// naming the page that owns each. Bringing those onto rule 5's shape would fix that, and
// is a separate job.
//
// ## What may be written here
//
// This file holds explanatory sentences about Nico's tools, which no page on this site is
// allowed. The line it stays on: `/llms.txt` is never rendered, never linked from the UI
// and has no reader but a machine, so it sits with the code comments — the standing
// exception to the one rule, because it explains how things work. What that permits is
// operational routing only: what a tool makes, and when it applies. It does not permit a
// sentence about Nico, a biography, a location, or any claim that a tool is good or worth
// using. A page's label and its URL are all a fixed route gets; an article gets Nico's own
// title, his optional description, and its date.

import { publishedArticles, isoDate } from "../articles/articles.ts";
import {
  ARTICULATION_TOKEN,
  BOWING_TOKEN,
  MAX_NOTES,
  NOTE_TOKEN,
  RHYTHM_TOKEN,
} from "../music/etudes/etude.ts";
import {
  ETUDE_DEFAULTS,
  PARAM_NAMES,
  componentSource,
  keyOffset,
  toSearch,
  type EtudeProps,
} from "../music/etudes/props.ts";
import { KEYS, MODES, type ModeSlug } from "../music/etudes/scale.ts";
import { INSTRUMENTS } from "../music/etudes/tables/instruments.ts";
import { TECHNIQUE_CODES } from "../music/etudes/tables/articulations.ts";
import { RHYTHM_NAMES } from "../music/etudes/tables/rhythms.ts";
import { BOWING_PRESETS, RHYTHM_PRESETS } from "../music/etudes/presets.ts";
import {
  CLIMB_DEFAULTS,
  CLIMB_INSTRUMENTS,
  CLIMB_SHIFTS,
  FIGURES,
  climbToSearch,
  type ClimbProps,
} from "../music/etudes/climb.ts";
import {
  METHOD_NAMES,
  SHIFT_DEFAULTS,
  SHIFT_METHODS,
  shiftToSearch,
  type ShiftProps,
} from "../music/etudes/shift.ts";
import { HIGHEST_POSITION, stringNames } from "../music/etudes/positions.ts";
import { SPEEDS, WIDTHS } from "../music/vibrato/vibrato.ts";
import { KEYS as EAR_KEYS, OCTAVES, THINKING_TIMES } from "../music/ear-training/ear-training.ts";
import { NOISES, SLEEP_MINUTES } from "../timers/noise/noise.ts";
import { SECTIONS } from "./navigation.ts";
import { EXPLORER_ROUTE, stateFromProps, toSearch as explorerSearch } from "../dates/explorer.ts";

const SITE = "https://nicobako.com";

/** The site's tagline, as the feed already says it. Nico's words, reused rather than rewritten. */
const TAGLINE = "Nico Bako's digital cornucopia";

// ---------------------------------------------------------------------------------------
// Small renderers. The vocabularies are data; these are the only places text is shaped.

/** `a`, `b` and `c` — a list as prose rather than as a comma salad. */
function list(items: readonly (string | number)[]): string {
  const strings = items.map(String);
  if (strings.length <= 1) return strings.join("");
  return `${strings.slice(0, -1).join(", ")} or ${strings.at(-1)}`;
}

/**
 * The alternatives a value may take, each quoted so a value is never mistaken for prose:
 * `` `violin` | `viola` | `cello` ``. The pipes are escaped inside a table cell by
 * `table` below, which is the only place they would otherwise end the cell.
 */
function choices(items: readonly (string | number)[]): string {
  return items.map((item) => `\`${item}\``).join(" | ");
}

/**
 * A block of text as an indented code block. Every line is indented, not just the first:
 * a multi-line value interpolated after four spaces puts only its opening line in the
 * block and lets the rest fall out into the prose.
 */
function indent(text: string): string {
  return text
    .split("\n")
    .map((line) => (line === "" ? "" : `    ${line}`))
    .join("\n");
}

/** A regex as a plain pattern, without the slashes a reader would mistake for syntax. */
function pattern(expression: RegExp): string {
  return expression.source;
}

/**
 * A parameter table. The default column is what the tool does when the parameter is
 * absent, so "—" means the tool derives it rather than that it has none.
 *
 * A cell's pipes are escaped, because `choices` separates alternatives with the one
 * character a table cell cannot hold — and an unescaped one silently splits the row,
 * which is the kind of break nothing here would fail on.
 */
function table(rows: [name: string, values: string, fallback: string][]): string {
  const cell = (text: string) => text.replace(/\|/g, "\\|");
  return [
    "| Parameter | Values | Default |",
    "|---|---|---|",
    ...rows.map(
      ([name, values, fallback]) => `| \`${name}\` | ${cell(values)} | ${cell(fallback)} |`,
    ),
  ].join("\n");
}

/** A default as it appears in the table: a switch as on/off, an absent one as a dash. */
function shown(value: string | number | boolean | undefined): string {
  if (value === undefined) return "—";
  if (typeof value === "boolean") return value ? "`1` (on)" : "`0` (off)";
  if (value === "") return "empty";
  return `\`${value}\``;
}

/**
 * A default key as the table shows it. `CLIMB_DEFAULTS` and `SHIFT_DEFAULTS` hold a tonic
 * name, because that is what a person writing the etude by hand would say — but a link
 * always carries the offset, so the table has to show the number and name the note.
 */
function keyDefault(mode: ModeSlug, key: string | number): string {
  const offset = keyOffset(mode, key);
  return offset === null ? shown(key) : `\`${offset}\` (${key})`;
}

/**
 * A worked example: the prose, the URL, and the props that made it. The URL comes from
 * the tool's own `toSearch`, so it is the link the tool itself would write.
 */
function example(route: string, search: string, gloss: string): string {
  return `${gloss}\n\n${indent(`${SITE}${route}${search}`)}`;
}

// ---------------------------------------------------------------------------------------
// The tool blocks.

const ETUDE_ROUTE = "/music/etude-builder";
const ABC_ROUTE = "/music/abc-editor";
const CLIMB_ROUTE = "/music/etudes/ascending-and-descending-on-a-string";
const SHIFT_ROUTE = "/music/etudes/shift-isolation";

/** The modes, as the `mode` parameter spells them. */
const MODE_SLUGS = MODES.map((mode) => mode.slug);

/** The instruments, as `instrument` spells them. */
const INSTRUMENT_SLUGS = INSTRUMENTS.map((instrument) => instrument.slug);

/**
 * What each etude parameter accepts. Written per parameter, with every *list* inside it
 * interpolated from the table that owns it — so a new mode, instrument or technique shows
 * up here without this file being touched.
 */
const ETUDE_VALUES: Record<keyof EtudeProps, string> = {
  title: "Any text. Written above the staff and used as the download's filename.",
  notes: "Space-separated scale degrees — see **The four lanes** below.",
  rhythm: "Space-separated note values — see **The four lanes**.",
  bowing: "Space-separated slur lengths — see **The four lanes**.",
  articulation: `Space-separated bow strokes: ${choices(TECHNIQUE_CODES)}. Empty marks nothing.`,
  mode: choices(MODE_SLUGS),
  key: "Semitones from C, `-6` to `5`. In a link this is always a number, never a tonic name.",
  instrument: `${choices(INSTRUMENT_SLUGS)} — picks the clef and the register.`,
  octave: "The octave degree 1 is written in; middle C is `4`. Defaults to the instrument's own.",
  meter: "`n/n`, e.g. `4/4`, `6/8`, `3/4`.",
  tempo: "Quarter notes a minute.",
  length: `How many notes to write, up to ${MAX_NOTES}. Omit to run until the lanes realign.`,
  repeat: "`1` closes the tune with `:|`, `0` leaves it open.",
  bowMarks: "`1` marks bow directions at each stroke, `0` leaves them off.",
  startUpBow: "`1` starts on an up-bow, `0` on a down-bow.",
};

function etudeBlock(): string {
  const rows = (Object.keys(PARAM_NAMES) as (keyof EtudeProps)[]).map(
    (prop): [string, string, string] => [
      PARAM_NAMES[prop]!,
      ETUDE_VALUES[prop],
      shown(ETUDE_DEFAULTS[prop as keyof typeof ETUDE_DEFAULTS]),
    ],
  );

  // Three worked examples, built from props by the builder's own writer. The third is the
  // premise of the tool: lists of 5, 3 and 2 do not line up for thirty notes.
  const scale: EtudeProps = {
    notes: "1 2 3 4 5 6 7 1u 7 6 5 4 3 2",
    rhythm: "e",
    bowing: "2",
    mode: "ionian",
    key: "D",
  };
  const thirds: EtudeProps = {
    notes: "1 3 2 4 3 5 4 6 5 7 6 1u",
    rhythm: "e",
    articulation: "mart",
    mode: "ionian",
    key: "Bb",
  };
  const drift: EtudeProps = { notes: "1 2 3 4 5", rhythm: "q q e", bowing: "2", mode: "dorian", key: "D" };

  return `### Etude builder

**Route:** \`${ETUDE_ROUTE}\`

**Makes:** notation with playback, from three patterns rather than from written-out music.
Scale degrees, a rhythm and a bowing each cycle at their own length, and the tune runs
until all three realign — five notes against a rhythm of three against a bowing of two
do not repeat for thirty notes. That drift is the exercise.

**Use it for:** a technical drill. Scales, arpeggios, patterns in thirds, a bowing
exercise, a rhythm to practise against a scale. Anything where the request names a
*pattern* rather than a piece.

**Do not use it for:** written-out music. It cannot be told "and then this bar" — there
is no way to say a phrase, a form, a second ending or a key change. That is the ABC
editor's job.

${table(rows)}

Every parameter is optional and a parameter at its default may be left out. With no query
string at all the page opens on a plain scale, an octave up and back down.

#### The four lanes

The patterns are spelled to be typed on a phone: digits, letters, \`.\` and \`,\` only.
Parsing is case-insensitive. Each lane is a space-separated list of tokens.

**\`notes\`** — \`${pattern(NOTE_TOKEN)}\`

- A scale degree \`1\`–\`7\`. Degree 1 is the tonic of the mode, not the letter C.
- \`s\` or \`#\` in front sharpens, \`b\` flattens: \`b3\`, \`s4\`. Repeatable.
- \`u\` or \`d\` after shifts an octave: \`1u\` is the tonic an octave up, \`5d\` a fifth below.
- \`.\` and a digit \`0\`–\`4\` is the finger on that note: \`3.2\` is degree 3, second finger.
  \`0\` is an open string.
- \`,\` joins a double stop, which is one bow stroke: \`1.1,3.3\`.

**\`rhythm\`** — \`${pattern(RHYTHM_TOKEN)}\`

- One letter per note: ${RHYTHM_NAMES.map(([letter, name]) => `\`${letter}\` ${name}`).join(", ")}.
- A trailing \`.\` dots it: \`q.\` is a dotted quarter.
- A **leading \`3\`** makes a triplet: \`3e\` is three eighths in the time of two.
- A **trailing number** repeats the token: \`q14 h\` is fourteen quarters then a half.
  Unambiguous because a rhythm token is a letter, so a number on the end can only be a count.

**\`bowing\`** — \`${pattern(BOWING_TOKEN)}\`

- A slur length. \`1\` is separate bows, \`4\` slurs four notes under one, \`2 1 1\` slurs two
  then plays two separately. The bow changes direction at each token.

**\`articulation\`** — \`${pattern(ARTICULATION_TOKEN)}\`

- A technique code, optionally with a repeat count: \`stac3 mart\`. Codes:
  ${choices(TECHNIQUE_CODES)}.
- A symbol cannot name a bow stroke — a dot is staccato on the string, spiccato off it —
  so each code draws its mark *and* writes its instruction once above the run.
- Empty marks nothing, and contributes nothing to the cycle.

#### Keys

\`key\` is a number of semitones in a link, not a tonic name, because a tonic means nothing
without its mode beside it. The tonic each offset lands on, per mode:

${MODES.map(
  (mode) =>
    `- **${mode.name}** (\`${mode.slug}\`): ${KEYS[mode.slug]
      .map((entry) => `${entry.tonicName} = \`${entry.offset}\``)
      .join(", ")}`,
).join("\n")}

So D Dorian is \`mode=dorian&key=${KEYS.dorian.find((entry) => entry.tonicName === "D")!.offset}\`.

#### Examples

${example(ETUDE_ROUTE, toSearch(scale), "A D major scale, an octave up and down, in eighths slurred two to a bow:")}

${example(ETUDE_ROUTE, toSearch(thirds), "Thirds up B♭ major, martelé:")}

${example(ETUDE_ROUTE, toSearch(drift), "Five notes against a rhythm of three against a bowing of two, in D Dorian — thirty notes before it repeats:")}`;
}

function abcBlock(): string {
  const tune = [
    "X:1",
    "T:Reading in D",
    "M:4/4",
    "L:1/8",
    "Q:1/4=72",
    "K:D",
    "|: FA dc BA FG | AB cB A2 F2 | GB ed cA Bc |1 d4 z4 :|2 d2 A2 F4 |",
  ].join("\n");
  const search = `?${new URLSearchParams({ tune }).toString()}`;

  return `### ABC editor

**Route:** \`${ABC_ROUTE}\`

**Makes:** notation with playback and transposition, from music written out note by note
in [ABC notation](https://abcnotation.com/wiki/abc:standard:v2.1). Also download buttons
for MIDI and the source.

**Use it for:** an actual piece of music. Something to sight-read, a tune, a melody, a
study by a composer, a duet, a riff — anything with phrases, repeats, endings or a form.
**Sight-reading is always this tool**, never the etude builder: a drill is built to
repeat, and reading practice must not.

| Parameter | Values | Default |
|---|---|---|
| \`tune\` | The ABC source, URL-encoded. No compression. | the editor's own starting tune |
| \`transpose\` | Whole semitones, e.g. \`-3\`. Shifts notation *and* playback. | \`0\` |

Opening a link imports the tune into the editor's saved list as an imported tune; it does
not overwrite anything already saved there.

#### Writing the ABC

- Always include a header: \`X:\`, \`T:\` (title), \`M:\` (meter), \`L:\` (unit note length),
  \`Q:\` (tempo), \`K:\` (key, plus \`clef=alto\` or \`clef=bass\` where the instrument needs it).
- Respect the instrument's range: ${INSTRUMENTS.map(
    (instrument) => `${instrument.name} from ${instrument.strings[0]} up`,
  ).join(", ")}.
- Check every bar adds up to the meter before building the link.
- For several parts use \`V:1\`, \`V:2\` voices with \`name=\` labels.
- Newlines in \`tune\` are fine; encode the whole value rather than hand-rolling the escapes.
  A URL over roughly 6,000 characters may be truncated by a messaging app, so for a long
  piece say that the ABC can be pasted into the editor instead.

#### Example

${example(ABC_ROUTE, search, "Four bars in D under a repeat, with first and second endings, for reading:")}`;
}

function climbBlock(): string {
  const figures = FIGURES[4] ?? [];
  const props: ClimbProps = { pattern: "1 3 2 4", string: "D", mode: "ionian", key: "G", to: 5, shifts: "ofos" };

  return `### Ascending and descending on a string

**Route:** \`${CLIMB_ROUTE}\`

**Makes:** one study — a figure of fingers played in each position up a single string, then
backwards coming down. Violin and viola only; a cellist's hand and positions do not work
this way.

**Use it for:** position work along one string, and for getting used to where the hand
lands. Not for a general drill — the figure is always four fingers in some order, and the
shape of the hand in each position *is* the study.

${table([
  ["pattern", `Four fingers 1–4 in the order they play: ${list(figures.slice(0, 3).map((figure) => `\`${figure}\``))}, … (all ${figures.length} orderings are studies)`, shown(CLIMB_DEFAULTS.pattern)],
  ["instrument", choices(CLIMB_INSTRUMENTS), shown(CLIMB_DEFAULTS.instrument)],
  ["string", `The string's letter: ${CLIMB_INSTRUMENTS.map((slug) => `${slug} ${choices(stringNames(slug))}`).join("; ")}`, shown(CLIMB_DEFAULTS.string)],
  ["mode", choices(MODE_SLUGS), shown(CLIMB_DEFAULTS.mode)],
  ["key", "Semitones from C — see **Keys** under the etude builder.", keyDefault(CLIMB_DEFAULTS.mode, CLIMB_DEFAULTS.key)],
  ["from", "Lowest position played with the fingers, 1 and up.", shown(CLIMB_DEFAULTS.from)],
  ["to", `Highest position, up to ${HIGHEST_POSITION}.`, shown(CLIMB_DEFAULTS.to)],
  ["open", "`1` starts and finishes on the open string, which adds one window below first position. Needs `from=1`.", shown(CLIMB_DEFAULTS.open)],
  ["rhythm", `One value per note of the figure, e.g. ${list((RHYTHM_PRESETS[4] ?? []).slice(0, 3).map((preset) => `\`${preset.rhythm}\``))}`, shown(CLIMB_DEFAULTS.rhythm)],
  ["bowing", `Slur lengths over one figure: ${choices(BOWING_PRESETS[4] ?? [])}`, shown(CLIMB_DEFAULTS.bowing)],
  ["meter", "`n/n`. Defaults to the meter the rhythm fills whole bars of.", "—"],
  ["tempo", "Quarter notes a minute.", shown(CLIMB_DEFAULTS.tempo)],
  ["shifts", `${choices(CLIMB_SHIFTS)} — whether each change of position is broken open, and how. See **Shift isolation**.`, shown(CLIMB_DEFAULTS.shifts)],
  ["bows", "`1` marks bow directions, `0` leaves them off.", shown(CLIMB_DEFAULTS.bowMarks)],
  ["up", "`1` starts on an up-bow.", shown(CLIMB_DEFAULTS.startUpBow)],
])}

#### Example

${example(CLIMB_ROUTE, climbToSearch(props), "A 1–3–2–4 figure up the D string in G major, first to fifth position, each shift broken open with the old finger on the old string:")}`;
}

function shiftBlock(): string {
  const props: ShiftProps = { from: "a1.1", to: "a5.3", method: "nfns", key: "A", tempo: 52 };

  return `### Shift isolation

**Route:** \`${SHIFT_ROUTE}\`

**Makes:** one shift, broken open. In real music a shift is invisible; practising one
means sounding the note the sliding finger passes through, and that intermediate note is
what this writes — up, then back down, under a repeat sign. Violin and viola only.

**Use it for:** one particular shift between two named notes. A *ladder* of shifts is not
this tool.

A note is one value — string, position and finger — spelled \`g1.3\`: G string, first
position, third finger. \`g0.0\` is the open G.

The two ways to carry the hand:

${SHIFT_METHODS.map((method) => `- \`${method}\` — ${METHOD_NAMES[method]}.`).join("\n")}

They give **different intermediate notes**, which is the point: old finger, old string puts
the intermediate on the old string with the old finger in the *new* position; new finger,
new string puts it on the new string with the new finger in the *old* position.

The rhythm and the bowing are stated over the *real* notes. The intermediate is absorbed
into the bow of the note it slides with and takes half of that note's time, so the bow
sequence is never altered by a shift and the real notes keep their places in the bar.

${table([
  ["from", "The note the shift leaves, as `g1.3`.", shown(SHIFT_DEFAULTS.from)],
  ["to", "The note it arrives on.", shown(SHIFT_DEFAULTS.to)],
  ["method", choices(SHIFT_METHODS), shown(SHIFT_DEFAULTS.method)],
  ["instrument", choices(CLIMB_INSTRUMENTS), shown(SHIFT_DEFAULTS.instrument)],
  ["mode", choices(MODE_SLUGS), shown(SHIFT_DEFAULTS.mode)],
  ["key", "Semitones from C — see **Keys** under the etude builder.", keyDefault(SHIFT_DEFAULTS.mode, SHIFT_DEFAULTS.key)],
  ["back", "`1` writes the shift back down too. Isolating a shift means both ways.", shown(SHIFT_DEFAULTS.back)],
  ["repeat", "`1` closes with `:|`.", shown(SHIFT_DEFAULTS.repeat)],
  ["rhythm", `One value per real note, e.g. ${list((RHYTHM_PRESETS[2] ?? []).map((preset) => `\`${preset.rhythm}\``))}`, shown(SHIFT_DEFAULTS.rhythm)],
  ["bowing", `Slur lengths over the real notes: ${choices(BOWING_PRESETS[2] ?? [])}`, shown(SHIFT_DEFAULTS.bowing)],
  ["meter", "`n/n`. Defaults to the rhythm's own.", "—"],
  ["tempo", "Quarter notes a minute.", shown(SHIFT_DEFAULTS.tempo)],
  ["bows", "`1` marks bow directions.", shown(SHIFT_DEFAULTS.bowMarks)],
  ["up", "`1` starts on an up-bow.", shown(SHIFT_DEFAULTS.startUpBow)],
])}

#### Example

${example(SHIFT_ROUTE, shiftToSearch(props), "First finger in first position on the A string up to third finger in fifth position, carried on the new finger and the new string, in A major:")}`;
}

function explorerBlock(): string {
  // Built through the explorer's own `toSearch`, like every other example here; a state
  // that stopped parsing would throw at build time rather than publish a dead link.
  const search = (at: string, point?: string) => {
    const state = stateFromProps({ at, point });
    if (state === null) throw new Error(`llms.txt: the explorer no longer reads "${at}".`);
    return explorerSearch(state);
  };

  return `### ISO 8601 date explorer

**Route:** \`${EXPLORER_ROUTE}\`

**Makes:** one time frame — a century, decade, year, quarter, month, ISO week, day, hour,
minute or second — with every way ISO 8601 writes it: calendar, ordinal and week dates,
basic and extended forms, durations, intervals and repeats.

**Use it for:** "what week is this date in", "how do I write this in ISO 8601", converting
between calendar, ordinal and week dates. Opens on today with no parameters.

${table([
  ["at", "The frame, written as ISO 8601: `20` (century), `202` (decade), `2026`, `2026-Q4` or `2026-36` (quarter), `2026-12`, `2026-W51`, `2026-12-17`, `2026-351`, `2026-W51-4`, `2026-12-17T10`, `2026-12-17T10:17`, `2026-12-17T10:17:42`. Basic forms read too. Years 0001–9999.", "today"],
  ["t", "A moment inside the frame, `YYYY-MM-DDThh:mm:ss`, whose finer detail the page keeps for zooming back in. Ignored if it is outside the frame.", "the frame's start"],
])}

${example(EXPLORER_ROUTE, search("2026-W53"), "Week 53 of 2026, which runs into January 2027:")}

${example(EXPLORER_ROUTE, search("2026-36"), "The fourth quarter of 2026:")}`;
}

/**
 * The three pages whose parameters are read inline in the page's own script. Each row's
 * names are written out here because there is no module to read them from; the comment
 * before each names the page that owns them.
 */
function settingsBlock(): string {
  // src/pages/music/vibrato.astro — note, speed, width, vibrato.
  const vibrato = table([
    ["note", "A pitch slug from G3 to G5, lower-case with `s` for sharp: `a4`, `cs5`, `eb4`.", "`a4`"],
    ["speed", `Oscillations a second: ${choices(SPEEDS.map((speed) => speed.hz))}`, `\`${SPEEDS[2]!.hz}\``],
    ["width", `Cents the pitch swings *below* the note: ${choices(WIDTHS.map((width) => width.cents))}`, `\`${WIDTHS[2]!.cents}\``],
    ["vibrato", "`off` sounds the note dead straight, for comparison.", "on"],
  ]);

  // src/pages/music/ear-training.astro — key, octaves, labels, acc, think.
  const ear = table([
    ["key", `A key slug; minor takes a trailing \`m\`: ${choices(["c", "g", "fs", "am", "ebm"])}, … (${EAR_KEYS.length} in all)`, "`c`"],
    ["octaves", `Comma-separated, from ${choices(OCTAVES)} — the octave the *tonic* sits in.`, "`4`"],
    ["labels", "`both` | `solfege` | `letters` — how the answer buttons are named.", "`both`"],
    ["acc", "`1` puts the five non-diatonic notes in play as well.", "`0` (off)"],
    ["think", `Seconds before the answer is given: ${choices(THINKING_TIMES)}`, "`5`"],
  ]);

  // src/pages/timers/noise.astro — colour, sleep.
  const noise = table([
    ["colour", choices(NOISES.map((entry) => entry.colour)), "`brown`"],
    ["sleep", `Minutes until it fades out: ${choices(SLEEP_MINUTES.filter((minutes) => minutes > 0))}`, "no timer"],
  ]);

  return `### Vibrato

**Route:** \`/music/vibrato\` — a sustained tone whose pitch swings below the note and back
up to it, which is what vibrato actually is. Width is in cents, because a finger's travel
is a distance and means the same thing on every note.

${vibrato}

Example: \`${SITE}/music/vibrato?note=d5&speed=6&width=35\`

### Ear training

**Route:** \`/music/ear-training\` — a I–IV–V–I cadence to fix the key, then a note to name.
It answers by ear, climbing from the tonic up to the question.

${ear}

Example: \`${SITE}/music/ear-training?key=g&octaves=4,5&labels=letters&think=8\`

### Noise

**Route:** \`/timers/noise\` — white, pink or brown static with a sleep timer that fades out.

${noise}

Example: \`${SITE}/timers/noise?colour=pink&sleep=60\``;
}

function componentBlock(): string {
  // A Dorian etude on A rather than on D: D Dorian is offset 0, which is the default key,
  // so `componentSource` would rightly leave the key out — and the one thing this example
  // is here to show is that the component spells a key as its tonic.
  const props: EtudeProps = { notes: "1 3 5 1u", rhythm: "e", bowing: "2", mode: "dorian", key: "A" };

  return `## Embedding an etude in an article

An etude is also a component, so one can be dropped into the middle of a paragraph of an
article on this site rather than linked. The props are the parameters above, spelled as
they are written by hand — \`key\` as a tonic name rather than an offset, and anything at
its default left out:

${indent(componentSource(props))}

This is only useful when writing an article in the repository; a link is what a reader
gets.`;
}

// ---------------------------------------------------------------------------------------
// The fixed pages, and the articles.

/** Pages that take no parameters, grouped under the section they live in. */
const FIXED_ROUTES: Record<string, string[]> = {
  "/music/": ["/music/metronome", "/music/drone"],
  "/timers/": [
    "/timers/timer",
    "/timers/stopwatch",
    "/timers/pomodoro",
    "/timers/interval",
    "/timers/meditation",
  ],
  "/printables/": [
    "/printables/bookmark-calendar",
    "/printables/sketchbook",
    "/printables/planner/",
  ],
};

function fixedBlock(): string {
  const groups = SECTIONS.filter((section) => FIXED_ROUTES[section.href] !== undefined).map(
    (section) => {
      const routes = FIXED_ROUTES[section.href]!;
      return `- **${section.label}** (\`${section.href}\`): ${routes
        .map((route) => `\`${route}\``)
        .join(", ")}`;
    },
  );

  return `## Pages with no parameters

These take no query string. Link them as they are; there is nothing to configure from a
URL. A metronome, a tuning drone and the timers are all set on the page itself, and the
printables are laid out for a particular sheet of paper.

${groups.join("\n")}

The planner is seventeen A5 sheets, each its own route under \`/printables/planner/\`, and
the bookmark calendar has a page per year under \`/printables/bookmark-calendar/\`.`;
}

async function articlesBlock(): Promise<string> {
  const articles = await publishedArticles();
  if (articles.length === 0) return "";

  const lines = articles.map((article) => {
    const description = article.data.description;
    const tail = description === undefined ? "" : `: ${description}`;
    return `- [${article.data.title}](${SITE}/articles/${article.id}/) — ${isoDate(
      article.data.date,
    )}${tail}`;
  });

  return `## Articles

Articles written by Nico, newest first. The feed is \`${SITE}/rss.xml\`.

${lines.join("\n")}`;
}

// ---------------------------------------------------------------------------------------

/** The whole file. */
export async function llmsText(): Promise<string> {
  const sections = [
    `# nicobako.com

> ${TAGLINE}

This file is for AI agents. It says what the tools on this site are, which one to reach
for given what someone asked, and how to build a URL that opens it with a given setting.

## How this site works

Every tool here is a static page. There is no API and nothing runs on a server — but a
tool's whole state lives in its query string, so **building a URL is how you use the
site**. The expected answer to "make me something with nicobako.com" is a link.

Rules that hold for every tool:

- Build absolute URLs on \`${SITE}\`. The routes below are exact; a trailing slash is
  optional.
- URL-encode every value. Several take spaces, and an unencoded \`#\` truncates the URL at
  a fragment — encode it as \`%23\`.
- Leave a parameter out to get its default. Write only what makes the thing itself.
- An unknown parameter is ignored. A **bad value is not**: the page loads and shows the
  problem where its control is, rather than returning an error. Nothing you build will
  fail loudly, so check values against the vocabularies below.
- Every page works offline after one visit to the site, and notation plays offline on the default piano.
  A tune that sets another instrument (\`%%MIDI program\`, drums) fetches that
  instrument's samples from a CDN at the first Play. Notes already fetched play offline
  too; offline, any other pitched note plays on the piano, and an unfetched drum is silent.`,

    `## Choosing a tool

| What was asked for | Tool |
|---|---|
| Something to sight-read; a tune, melody, piece, duet, study by a composer | **ABC editor** |
| A technical drill: scales, arpeggios, thirds, a bowing or rhythm exercise | **Etude builder** |
| Position work, or a finger figure carried up one string | **Ascending and descending** |
| One particular shift, practised on its own | **Shift isolation** |
| Vibrato practice at a named speed and width | **Vibrato** |
| Hearing and naming notes in a key | **Ear training** |
| Background noise, or noise with a sleep timer | **Noise** |
| A date or time in ISO 8601: week numbers, ordinal dates, intervals | **ISO 8601 date explorer** |
| A tempo, a tuning drone, a timer, something to print | a fixed page — see the last section |

### Etude builder or ABC editor?

Both draw notation with playback, and the choice between them is the one that goes wrong
most. The difference is **what you have to say**:

- The **etude builder** is given *patterns*, not music: a list of scale degrees, a rhythm,
  and a bowing, which cycle against each other and generate the tune. You never write a
  note. Reach for it when the request names a pattern — "a bowing exercise", "scales in
  thirds", "something in D Dorian to drill".
- The **ABC editor** is given *the music itself*, note by note. Reach for it when the
  request names a piece — "something to sight-read", "a minuet", "a tune in 6/8", "a duet
  for two violins". Anything with phrases, a form, endings, or a key change.

Two rules settle almost every case:

1. **Sight-reading is always the ABC editor.** A drill is built to repeat; reading
   practice must not.
2. **If you would have to write out particular notes to satisfy the request, it is the
   ABC editor.** The builder has no way to say "and then this bar".

The two etude pages are narrower still: reach for **Ascending and descending** when the
request is about positions on one string, and **Shift isolation** when it is about one
shift. Neither is a general-purpose generator.`,

    "## The tools",
    etudeBlock(),
    abcBlock(),
    climbBlock(),
    shiftBlock(),
    settingsBlock(),
    explorerBlock(),
    componentBlock(),
    fixedBlock(),
    await articlesBlock(),
  ];

  return `${sections.filter((section) => section !== "").join("\n\n")}\n`;
}
