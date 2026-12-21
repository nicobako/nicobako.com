// The rows of the calendex: every time frame as the list of periods it is
// made of, each with a cell beside it for the index pages that mention it.
//
// A calendex is an index by date rather than by subject: a future thing is
// written on whatever page it was written on, and its page number goes in the
// row for the day, week, month, quarter or year it belongs to. So each frame
// is one table, a period per row, and the only thing written is page numbers.
//
// Like the rest of the binder it is undated. A quarter, a month, an ISO week
// and a day of the month are the same in every year, so they are printed; the
// years are blanks to write in.
import type { PaperColumn } from "../../components/paper/Table.astro";

/** Blank rows for the years, written in. */
export const YEARS = 6;

/** Two years of quarters, so the next year's can go in before this one ends. */
export const QUARTERS = ["Q1", "Q2", "Q3", "Q4", "Q1", "Q2", "Q3", "Q4"];

export const MONTHS = [
  "Jan", "Feb", "Mar", "Apr", "May", "Jun",
  "Jul", "Aug", "Sep", "Oct", "Nov", "Dec",
];

/**
 * The year's ISO weeks, in as many side-by-side tables as `bands`. Every
 * table gets the same number of rows — the last is padded with unlabelled
 * ones — because tables that stand side by side share their height, and
 * differing row counts would put their rows out of line.
 */
export const ISO_WEEKS = 53;

export function weekBands(bands: number): string[][] {
  const perBand = Math.ceil(ISO_WEEKS / bands);
  return Array.from({ length: bands }, (_, band) =>
    Array.from({ length: perBand }, (_, i) => {
      const week = band * perBand + i + 1;
      return week <= ISO_WEEKS ? String(week) : "";
    }),
  );
}

/**
 * How long each month is in a leap year. The day grid shades the days a
 * month never has; 29 February stays open, because some years have it.
 */
const MONTH_LENGTHS = [31, 29, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];

/** The day grid's rows: the days of the month. */
export const DAY_ROWS = Array.from({ length: 31 }, (_, i) => String(i + 1));

/**
 * The day grid is split at the cut: January to June on one page, July to
 * December on the other, a row per day of the month running across both.
 */
export type HalfYear = "first" | "second";

function monthIndices(half: HalfYear): number[] {
  const from = half === "first" ? 0 : 6;
  return Array.from({ length: 6 }, (_, i) => from + i);
}

/** One page of the day grid's columns: the day number, then a month each. */
export function dayGridColumns(half: HalfYear, monthWidth: number): PaperColumn[] {
  return [
    { label: "", width: 1, centre: true },
    ...monthIndices(half).map((m) => ({
      label: MONTHS[m],
      width: monthWidth,
      centre: true,
    })),
  ];
}

/**
 * Whether a cell on one page of the day grid is a date no year has: row 30
 * of February, row 31 of April. `row` counts from 0; `column` 0 is the day
 * number.
 */
export function noSuchDay(half: HalfYear): (row: number, column: number) => boolean {
  const months = monthIndices(half);
  return (row, column) =>
    column > 0 && row + 1 > MONTH_LENGTHS[months[column - 1]];
}
