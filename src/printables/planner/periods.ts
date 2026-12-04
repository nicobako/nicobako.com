// The periods a recurring task comes round in, as table columns.
//
// The recurring sheets are all one shape: a task per row, a period per column,
// and a cell big enough to write *when* in that period the task was done —
// a day of the month, a weekday — because when it was done last is what says
// when to do it next. A tick would only say that it was.
//
// Like the rest of the binder they are undated. A quarter, a month and a week
// of a quarter are the same every year, so they are printed; a year is not, so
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

/** Half a year: January to June, or July to December, one per page. */
export function monthColumns(half: "first" | "second"): PaperColumn[] {
  return periods(half === "first" ? MONTHS.slice(0, 6) : MONTHS.slice(6));
}

/** A quarter is thirteen weeks: the last only partly, in some quarters. */
export const QUARTER_WEEKS = 13;

/** Where a quarter is split across the cut: weeks 1–6 left, 7–13 right. */
const WEEK_SPLIT = 6;

/** A quarter's weeks, numbered within the quarter, split at the cut. */
export function weekColumns(half: "first" | "second"): PaperColumn[] {
  const numbers = Array.from({ length: QUARTER_WEEKS }, (_, i) => String(i + 1));
  return periods(
    half === "first" ? numbers.slice(0, WEEK_SPLIT) : numbers.slice(WEEK_SPLIT),
  );
}
