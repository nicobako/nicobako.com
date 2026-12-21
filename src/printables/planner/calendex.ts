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

/**
 * The grid every table on the calendex is drawn on: rows and columns a whole
 * number of 5 mm cells, like graph paper, and the grid itself printed faintly
 * behind them, so that every table lines up with every other and with the
 * squares around it.
 */
export const CELL_MM = 5;

/**
 * The cells an A5 page's writing area holds: 124 × 192 mm between the
 * margins, so 24 whole cells across and 38 down.
 */
export const PAGE_CELLS = { across: 24, down: 38 };

/** Blank rows for the years, written in. */
export const YEARS = 6;

export const MONTHS = [
  "Jan", "Feb", "Mar", "Apr", "May", "Jun",
  "Jul", "Aug", "Sep", "Oct", "Nov", "Dec",
];

/**
 * How many years the quarters and the months each run to, so that the next
 * year's can go in before this one ends. Each year is a run of rows with a
 * cell beside it to write the year in, since the sheet prints none.
 */
export const QUARTER_YEARS = 4;
export const MONTH_YEARS = 2;

const QUARTER_NAMES = ["Q1", "Q2", "Q3", "Q4"];

function repeat(labels: string[], years: number): string[] {
  return Array.from({ length: years }, () => labels).flat();
}

export const QUARTERS = repeat(QUARTER_NAMES, QUARTER_YEARS);
export const QUARTERS_PER_YEAR = QUARTER_NAMES.length;
export const MONTH_ROWS = repeat(MONTHS, MONTH_YEARS);
export const MONTHS_PER_YEAR = MONTHS.length;

/**
 * The year's ISO weeks, a page each half: 1–26, then 27–53, which carries
 * the 53rd week an ISO year has every five or six years.
 */
export const ISO_WEEKS = 53;
const FIRST_HALF = 26;

function range(from: number, to: number): string[] {
  return Array.from({ length: to - from + 1 }, (_, i) => String(from + i));
}

export const WEEK_HALVES: [string[], string[]] = [
  range(1, FIRST_HALF),
  range(FIRST_HALF + 1, ISO_WEEKS),
];

/**
 * The days, a month to a page. Every page has 31 rows, so the two pages of a
 * sheet stay level and every month's page is the same shape; the days a month
 * never has are hatched out. Lengths are a leap year's, so 29 February stays
 * open.
 */
const MONTH_LENGTHS = [31, 29, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];

export const DAY_ROWS = range(1, 31);

/**
 * Whether a row of a month's page is a date no year has: rows 30 and 31 of
 * February, row 31 of April. `row` counts from 0; `column` 0 is the day
 * number, which stays readable.
 */
export function noSuchDay(month: number): (row: number, column: number) => boolean {
  return (row, column) => column > 0 && row + 1 > MONTH_LENGTHS[month];
}

/** The months in sheet order: January | February, March | April, and on. */
export const MONTH_SHEETS: [number, number][] = [0, 2, 4, 6, 8, 10].map(
  (m) => [m, m + 1],
);
