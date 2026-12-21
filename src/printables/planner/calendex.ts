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
 * The year's ISO weeks, in two tables side by side: 1–26, a half year, and
 * then 27–53, which carries the 53rd week an ISO year has every five or six
 * years. The tables sit on the same grid, so the longer one simply runs a
 * row further.
 */
export const ISO_WEEKS = 53;
const FIRST_HALF = 26;

function weekRange(from: number, to: number): string[] {
  return Array.from({ length: to - from + 1 }, (_, i) => String(from + i));
}

export const WEEK_COLUMNS: string[][] = [
  weekRange(1, FIRST_HALF),
  weekRange(FIRST_HALF + 1, ISO_WEEKS),
];

/**
 * How long each month is in a leap year. The day grid shades the days a
 * month never has; 29 February stays open, because some years have it.
 */
const MONTH_LENGTHS = [31, 29, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];

/**
 * The grid every table on the calendex is drawn on: rows and columns a whole
 * number of 5 mm cells, like graph paper, so that every table on a page
 * lines up with every other.
 */
export const CELL_MM = 5;

/** The day grid's rows: the days of the month. */
export const DAY_ROWS = Array.from({ length: 31 }, (_, i) => String(i + 1));

/**
 * The day grid is a quarter to a page, three months across: January to
 * March on the left page of one sheet and April to June on the right, then
 * July to December the same way on the next. A row per day of the month runs
 * across both pages of a sheet.
 */
export type Quarter = 0 | 1 | 2 | 3;
export const QUARTER_INDICES: Quarter[] = [0, 1, 2, 3];

function monthIndices(quarter: Quarter): number[] {
  return [0, 1, 2].map((i) => quarter * 3 + i);
}

/** One page of the day grid's columns: the day number, then a month each. */
export function dayGridColumns(
  quarter: Quarter,
  dayWidth: number,
  monthWidth: number,
): PaperColumn[] {
  return [
    { label: "", width: dayWidth, centre: true },
    ...monthIndices(quarter).map((m) => ({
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
export function noSuchDay(quarter: Quarter): (row: number, column: number) => boolean {
  const months = monthIndices(quarter);
  return (row, column) =>
    column > 0 && row + 1 > MONTH_LENGTHS[months[column - 1]];
}
