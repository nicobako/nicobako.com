// Rhythms and bowings, filed by how many notes they cover.
//
// This is the shape etude books use: a page of rhythms for figures of four, a page for
// figures of eight, and the student picks one to play a figure with. A preset here is
// a pattern for exactly one figure — the rhythm has one value per note of it, the
// bowing's slurs add up to it — so whichever preset is chosen, every figure is said the
// same way and the bow and the bar come back to the same place at the start of each.
//
// These are deliberately **standalone**: nothing here is wired into the etude builder,
// whose lanes are for patterns that drift against each other rather than fit. An etude
// whose figure has a fixed length (see `climb.ts`) offers the presets for that length.
//
// No names and no descriptions. A preset is its own label — `e e e q.` says exactly what
// it is to anyone who reads the rhythm field — and the list is a starting set, to be
// pruned or added to by whoever practises from it.
//
// Checked when the module loads, so a rhythm with the wrong number of notes or a bowing
// that does not fit its figure fails `npm run build` rather than drifting on a page.

import { parseBowing, parseRhythm } from "./etude.ts";

export interface RhythmPreset {
  /** The rhythm field, exactly as typed: one value per note of the figure. */
  rhythm: string;
  /** The meter it fills whole bars of, or an exact fraction of one. */
  meter: string;
}

/**
 * Rhythms by figure length. Several end on a longer value: in a shifting study the last
 * note of a figure is the one the hand moves on, and a long one is time to move.
 */
export const RHYTHM_PRESETS: Record<number, RhythmPreset[]> = {
  2: [{ rhythm: "h h", meter: "4/4" }],
  4: [
    { rhythm: "q q q q", meter: "4/4" },
    { rhythm: "e e e e", meter: "2/4" },
    { rhythm: "s s s s", meter: "2/4" },
    { rhythm: "e. s e. s", meter: "2/4" },
    { rhythm: "s e. s e.", meter: "2/4" },
    { rhythm: "s s e q", meter: "2/4" },
    { rhythm: "3e q", meter: "2/4" },
    { rhythm: "e e e q.", meter: "6/8" },
  ],
  8: [
    { rhythm: "e e e e e e e e", meter: "4/4" },
    { rhythm: "s s s s s s s s", meter: "2/4" },
    { rhythm: "e. s e. s e. s e. s", meter: "4/4" },
    { rhythm: "s s s s e e e e", meter: "3/4" },
    { rhythm: "s s s s s s e q", meter: "3/4" },
    { rhythm: "3e 3e q q", meter: "4/4" },
  ],
};

/**
 * Bowings by figure length. A bowing may cover the figure once or divide it — `2` over a
 * figure of four is two slurs — but never overrun it, or the bow would cross into the
 * next figure differently each time.
 */
export const BOWING_PRESETS: Record<number, string[]> = {
  2: ["1", "2"],
  4: ["1", "2", "4", "3 1", "1 3", "2 1 1", "1 1 2"],
  8: ["1", "2", "4", "8", "3 1", "1 3", "2 1 1", "1 1 2", "7 1"],
};

/** The rhythms for a figure of `length` notes; none when the book has no page for it. */
export function rhythmsFor(length: number): RhythmPreset[] {
  return RHYTHM_PRESETS[length] ?? [];
}

/** The bowings for a figure of `length` notes; none when the book has no page for it. */
export function bowingsFor(length: number): string[] {
  return BOWING_PRESETS[length] ?? [];
}

/**
 * The meter a rhythm is filed with, when it is one of the presets for this length. A
 * rhythm carries its meter here rather than on the page, so a page that offers these
 * doesn't have to say which bar each one fills.
 */
export function presetMeter(rhythm: string, length: number): string | undefined {
  const normalised = rhythm.trim().split(/\s+/).join(" ");
  return rhythmsFor(length).find((preset) => preset.rhythm === normalised)?.meter;
}

// ---------------------------------------------------------------------------------------
// The check. Thrown rather than reported, because a preset is code, not input.

const METER = /^(\d+)\/(\d+)$/;

for (const [key, presets] of Object.entries(RHYTHM_PRESETS)) {
  const length = Number(key);
  for (const { rhythm, meter } of presets) {
    const { slots, errors } = parseRhythm(rhythm);
    if (errors.length > 0) throw new Error(`Rhythm preset "${rhythm}": ${errors.join(" ")}`);
    if (slots.length !== length) {
      throw new Error(`Rhythm preset "${rhythm}" has ${slots.length} notes, filed under ${length}.`);
    }
    // In thirds of a 1/32 unit, as the generator counts, so triplets stay whole.
    const taken = slots.reduce((sum, slot) => sum + slot.occupies, 0);
    const [, beats = "0", unit = "1"] = METER.exec(meter) ?? [];
    const bar = ((Number(beats) * 32) / Number(unit)) * 3;
    // A figure may fill bars, or share one evenly with the figures beside it.
    if (bar <= 0 || (taken % bar !== 0 && bar % taken !== 0)) {
      throw new Error(`Rhythm preset "${rhythm}" doesn't fit bars of ${meter}.`);
    }
  }
}

for (const [key, presets] of Object.entries(BOWING_PRESETS)) {
  const length = Number(key);
  for (const bowing of presets) {
    const { groups, errors } = parseBowing(bowing);
    if (errors.length > 0) throw new Error(`Bowing preset "${bowing}": ${errors.join(" ")}`);
    const covers = groups.reduce((sum, group) => sum + group, 0);
    if (length % covers !== 0) {
      throw new Error(`Bowing preset "${bowing}" covers ${covers} notes, which doesn't divide ${length}.`);
    }
  }
}
