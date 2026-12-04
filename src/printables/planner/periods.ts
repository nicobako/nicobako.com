// The periods a recurring task comes round in, as table columns.
//
// The recurring sheets are all one shape: a task per row, a period per column,
// and a cell big enough to write *when* in that period the task was done —
// a day of the month, a weekday — because when it was done last is what says
// when to do it next. A tick would only say that it was. (The daily sheet is
// the exception: its column is already the day, so a tick is all it needs.)
//
// They are laid out tight, for small handwriting, so that a year of them is a
// few sheets rather than a stack.
//
// Like the rest of the binder they are undated. A quarter, a month and a week
// of the year are the same every year, so they are printed; a year is not, so
// its columns are left blank to write in.
import type { PaperColumn } from "../../components/paper/Table.astro";

/** The task column, written once at the left of a page. */
export function taskColumn(width: number): PaperColumn {
  return { label: "Task", width };
}

function periods(labels: string[]): PaperColumn[] {
  return labels.map((label) => ({ label, width: 1, centre: true }));
}

/** Blank year columns, `count` of them, for the year to be written above. */
export function yearColumns(count: number): PaperColumn[] {
  return periods(Array.from({ length: count }, () => ""));
}

export function quarterColumns(): PaperColumn[] {
  return periods(["Q1", "Q2", "Q3", "Q4"]);
}

const MONTHS = [
  "Jan", "Feb", "Mar", "Apr", "May", "Jun",
  "Jul", "Aug", "Sep", "Oct", "Nov", "Dec",
];

export function monthColumns(): PaperColumn[] {
  return periods(MONTHS);
}

/**
 * The year's weeks, by ISO week number, in the four bands the weekly sheet
 * lays them out in: two bands down the sheet, each running across the cut.
 * The last band runs to 53, because an ISO year has a 53rd week every five or
 * six years; most years its column stays empty.
 */
const WEEK_BANDS: [number, number][] = [
  [1, 13],
  [14, 26],
  [27, 39],
  [40, 53],
];

export function weekColumns(band: 0 | 1 | 2 | 3): PaperColumn[] {
  const [from, to] = WEEK_BANDS[band];
  return periods(
    Array.from({ length: to - from + 1 }, (_, i) => String(from + i)),
  );
}
