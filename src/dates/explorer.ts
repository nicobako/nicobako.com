// The ISO 8601 date explorer as data: everything `components/DateExplorer.astro` shows for
// a time frame and a moment in it, worked out here and returned as plain records, so the
// component (at build time) and `mount.ts` (in the browser) map the same thing to elements
// and can never disagree about what is on screen.
//
// **Props.** The explorer is two values: `at`, the frame being looked at, written as any
// ISO form `parse` reads (`2026`, `2026-W51`, `2026-12-17T10`), and optionally `point`, a
// moment *inside* that frame to keep the finer detail of — at the year 2026, the trail of
// finer frames still says which month, day and minute you came from. A missing or
// out-of-frame `point` is the frame's first moment.
//
// **The URL is the store.** Every cell, crumb and arrow is a real link to the explorer's
// page with those two in its query string (`?at=2026-03&t=2026-03-17T10:17:42`), so a
// frame can be bookmarked, an embedded explorer's cells open the page, and the page only
// has to intercept the click to redraw without a reload.
//
// The words in here — every note, label and description — are Nico's, from the artifact
// this was ported from.

import {
  DAY,
  LEVELS,
  LEVEL_NAMES,
  MONTHS,
  WEEKDAYS,
  dateB,
  dateE,
  dateTimeB,
  dateTimeE,
  daysInMonth,
  daysInYear,
  fields,
  frameCode,
  inRange,
  isLeap,
  isoWeek,
  mk,
  monthDay,
  offsetCode,
  ordinal,
  ordinalB,
  ordinalE,
  pad,
  parse,
  plusDays,
  shortMonthDay,
  startOf,
  step,
  suffix,
  timeB,
  timeE,
  weekB,
  weekE,
  weekStart,
  weekday,
  weeksInYear,
  yearCode,
  zoneOffset,
  zoomIn,
  type Level,
} from "./iso.ts";

export const EXPLORER_ROUTE = "/dates/iso-8601";

export interface ExplorerProps {
  /** The frame: any form `parse` reads. */
  at: string;
  /** A moment inside the frame whose finer detail to keep. */
  point?: string;
  /** The IANA zone the "with UTC offset" rows are written for. */
  zone?: string;
}

export interface ExplorerState {
  level: Level;
  point: Date;
}

/** Props to a state, or `null` when `at` is not a form the explorer reads. */
export function stateFromProps(props: ExplorerProps): ExplorerState | null {
  const frame = parse(props.at);
  if (frame === null || !inRange(frame.t)) return null;
  const start = startOf(frame.level, frame.t);
  const detail = props.point === undefined ? null : parse(props.point);
  const point =
    detail !== null && +startOf(frame.level, detail.t) === +start ? detail.t : start;
  return { level: frame.level, point };
}

/**
 * A state's query string. `t` is left out when the point is the frame's first moment,
 * because `at` already says that. Written by hand rather than through `URLSearchParams`,
 * which would encode every colon: nothing in either value needs encoding.
 */
export function toSearch(state: ExplorerState): string {
  const at = frameCode(state.level, state.point);
  const start = startOf(state.level, state.point);
  return +start === +state.point ? `?at=${at}` : `?at=${at}&t=${dateTimeE(state.point)}`;
}

export function fromSearch(search: string): ExplorerState | null {
  const params = new URLSearchParams(search);
  const at = params.get("at");
  if (at === null) return null;
  return stateFromProps({ at, point: params.get("t") ?? undefined });
}

const hrefFor = (level: Level, point: Date) =>
  `${EXPLORER_ROUTE}${toSearch({ level, point })}`;

// ---------------------------------------------------------------------------------------
// The view.

/** One link in a grid: where it goes, and whether it is the frame you are in. */
export interface Cell {
  href: string;
  current: boolean;
  label?: string;
}

export interface Crumb extends Cell {
  name: string;
  code: string;
  /** Finer than the frame being looked at. */
  finer: boolean;
}

export interface Format {
  name: string;
  tag?: "2" | "c";
  note?: string;
  extended: string;
  /** `null` where the form has no basic spelling. */
  basic: string | null;
}

export const FORMAT_TAGS = { "2": "ISO 8601-2 extension", c: "Not ISO" } as const;
export const FORMAT_COLUMNS = ["Representation", "Extended", "Basic"] as const;

export interface CalendarDay extends Cell {
  day: number;
  outside: boolean;
  ordinal: string;
  weekDate: string;
}

export interface CalendarWeek extends Cell {
  week: string;
  /** `null` for a day outside the month in a small calendar, which leaves it blank. */
  days: (CalendarDay | null)[];
}

export type Viz =
  | {
      kind: "century";
      rows: {
        decade: Cell & { code: string; years: string };
        years: (Cell & { short: string; leap: boolean; w53: boolean })[];
      }[];
      note: string;
      legend: { leap: string; w53: string };
    }
  | {
      kind: "decade";
      years: (Cell & { year: string; days: string; weeks: string; w53: boolean; starts: string })[];
    }
  | {
      kind: "year";
      quarters: (Cell & {
        name: string;
        code: string;
        months: (Cell & { name: string; weeks: CalendarWeek[] })[];
      })[];
    }
  | {
      kind: "quarter";
      months: (Cell & { name: string; code: string })[];
      weeks: (Cell & {
        week: string;
        days: (Cell & { day: number; shade: number; out: boolean; monthStart: string | null })[];
      })[];
    }
  | { kind: "month"; weeks: CalendarWeek[]; note: string }
  | {
      kind: "week";
      days: (Cell & {
        name: string;
        day: number;
        dates: string[];
        thursday: string | null;
      })[];
    }
  | {
      kind: "day";
      hours: (Cell & { hour: string; night: boolean; path: string; x: string; y: string })[];
      weekday: string;
      date: string;
      centre: string;
      note: string;
    }
  | { kind: "units"; cells: (Cell & { unit: string; shaded: boolean })[]; note: string }
  | { kind: "second"; time: string; tenths: string[]; note: string };

export interface ExplorerView {
  level: Level;
  levelName: string;
  code: string;
  description: string;
  crumbs: Crumb[];
  prev: string | null;
  next: string | null;
  up: { href: string; label: string } | null;
  /** The next finer frame, for the keyboard. */
  down: string | null;
  facts: { value: string; label: string }[];
  vizTitle: string;
  vizHint: string;
  viz: Viz;
  formatsTitle: string;
  formats: Format[];
}

const DURATIONS: Record<Level, string> = {
  century: "P100Y",
  decade: "P10Y",
  year: "P1Y",
  quarter: "P3M",
  month: "P1M",
  week: "P1W",
  day: "P1D",
  hour: "PT1H",
  minute: "PT1M",
  second: "PT1S",
};

const HINTS: Record<Level, string> = {
  century: "Click a decade or a year to zoom in.",
  decade: "Click a year to zoom in.",
  year: "Click a quarter, month, week number or day to zoom in.",
  quarter: "Click a month, week number or day to zoom in.",
  month: "Click a week number or a day to zoom in.",
  week: "Click a day to zoom in.",
  day: "Click an hour to zoom in.",
  hour: "Click a minute to zoom in.",
  minute: "Click a second to zoom in.",
  second: "The smallest unit here; below it, ISO 8601 uses decimal fractions.",
};

const VIZ_TITLES: Record<Level, string> = {
  century: "A century of years",
  decade: "Ten years at a glance",
  year: "The year by quarter",
  quarter: "The quarter, week by week",
  month: "Month calendar with ISO weeks",
  week: "Seven days, Monday first",
  day: "Twenty-four hours",
  hour: "Sixty minutes",
  minute: "Sixty seconds",
  second: "Tenths of the second",
};

const count = (n: number) => n.toLocaleString("en-US");

/** The frame's start, the next frame's start, and its last day. */
function span(level: Level, point: Date) {
  const s = startOf(level, point);
  const e = step(level, s, 1);
  return { s, e, last: new Date(+e - DAY) };
}

// --- representations ------------------------------------------------------------------

function tail(level: Level, s: Date, e: Date, sE: string, sB: string | null): Format[] {
  const D = DURATIONS[level];
  return [
    { name: "Start + duration", extended: `${sE}/${D}`, basic: sB === null ? null : `${sB}/${D}` },
    {
      name: "Duration + end",
      extended: `${D}/${dateTimeE(e)}`,
      basic: `${D}/${dateTimeB(e)}`,
      note: "Same span, counted back from the end instant",
    },
    {
      name: "Duration",
      extended: D,
      basic: D,
      note:
        level === "week"
          ? "Equal to P7D"
          : level === "day"
            ? "A calendar day; not always PT24H across a clock change"
            : level === "quarter"
              ? "Three calendar months, 90 to 92 days"
              : undefined,
    },
    {
      name: "Half-open time span",
      extended: `${dateTimeE(s)}/${dateTimeE(e)}`,
      basic: `${dateTimeB(s)}/${dateTimeB(e)}`,
      note: "Exact instants; the end is the next period’s start",
    },
    {
      name: "Repeating, every period",
      extended: `R/${sE}/${D}`,
      basic: sB === null ? null : `R/${sB}/${D}`,
      note: "R alone repeats forever; R12 would stop after 12",
    },
  ];
}

function formats(level: Level, point: Date, zone: string): Format[] {
  const { s, e, last } = span(level, point);
  const f = fields(s);
  const y = f.y;
  const o = zoneOffset(s, zone);
  const u = new Date(+s - o * 6e4);

  const dateInterval: Format = {
    name: "Date interval",
    extended: `${dateE(s)}/${dateE(last)}`,
    basic: `${dateB(s)}/${dateB(last)}`,
    note: "Both ends inclusive, at day precision",
  };
  const ordinalSpan: Format = {
    name: "Ordinal span",
    extended: `${ordinalE(s)}/${ordinalE(last)}`,
    basic: `${ordinalB(s)}/${ordinalB(last)}`,
  };
  const weekSpan: Format = {
    name: "As week dates",
    extended: `${weekE(s)}/${weekE(last)}`,
    basic: `${weekB(s)}/${weekB(last)}`,
  };
  const withOffset = (sE: string, sB: string, uE: string): Format[] => [
    {
      name: `With UTC offset (${zone})`,
      extended: sE + offsetCode(o),
      basic: sB + offsetCode(o, true),
      note: "Offset in effect at this local time",
    },
    { name: "Same instant in UTC", extended: `${uE}Z`, basic: `${uE.replace(/[-:]/g, "")}Z` },
  ];
  const yearOnly = (from: number, to: number): Format => ({
    name: "Year interval",
    extended: `${yearCode(from)}/${yearCode(to)}`,
    basic: `${yearCode(from)}/${yearCode(to)}`,
  });

  switch (level) {
    case "century": {
      const c = Math.floor(y / 100);
      const cc = c + 1;
      return [
        {
          name: "Century",
          extended: pad(c),
          basic: pad(c),
          note: `Reduced precision: years ${yearCode(c * 100)}–${yearCode(c * 100 + 99)}. The ${cc}${suffix(cc)} century in everyday use runs ${c * 100 + 1}–${c * 100 + 100}.`,
        },
        {
          name: "Unspecified digits",
          extended: `${pad(c)}XX`,
          basic: `${pad(c)}XX`,
          tag: "2",
          note: "Any year in this century",
        },
        yearOnly(c * 100, c * 100 + 99),
        dateInterval,
        ...tail(level, s, e, yearCode(c * 100), yearCode(c * 100)),
      ];
    }
    case "decade": {
      const d = Math.floor(y / 10);
      return [
        {
          name: "Decade",
          extended: pad(d, 3),
          basic: pad(d, 3),
          note: `Reduced precision: years ${yearCode(d * 10)}–${yearCode(d * 10 + 9)}`,
        },
        { name: "Unspecified digit", extended: `${pad(d, 3)}X`, basic: `${pad(d, 3)}X`, tag: "2" },
        yearOnly(d * 10, d * 10 + 9),
        dateInterval,
        ...tail(level, s, e, yearCode(d * 10), yearCode(d * 10)),
      ];
    }
    case "year": {
      const n = weeksInYear(y);
      return [
        { name: "Calendar year", extended: yearCode(y), basic: yearCode(y) },
        {
          name: "Expanded year",
          extended: `+${pad(y, 6)}`,
          basic: `+${pad(y, 6)}`,
          note: "Sign and extra digits, by agreement between parties",
        },
        {
          name: "ISO week-year",
          extended: `${yearCode(y)}-W01-1/${yearCode(y)}-W${pad(n)}-7`,
          basic: `${yearCode(y)}W011/${yearCode(y)}W${pad(n)}7`,
          note: `${n} weeks, ${dateE(weekStart(y, 1))} to ${dateE(plusDays(weekStart(y, n), 6))}. Not always the calendar year.`,
        },
        dateInterval,
        ordinalSpan,
        { ...weekSpan, name: "Jan 1 and Dec 31 as week dates" },
        ...tail(level, s, e, yearCode(y), yearCode(y)),
      ];
    }
    case "quarter": {
      const q = (f.mo + 2) / 3;
      const lastMonth = fields(last).mo;
      const sE = `${yearCode(y)}-${pad(f.mo)}`;
      return [
        {
          name: "Quarter",
          extended: `${yearCode(y)}-${32 + q}`,
          basic: `${yearCode(y)}-${32 + q}`,
          tag: "2",
          note: "Sub-year groupings 33, 34, 35, 36 are quarters 1–4",
        },
        {
          name: "Quarter label",
          extended: `${yearCode(y)}-Q${q}`,
          basic: `${yearCode(y)}Q${q}`,
          tag: "c",
          note: "Widely used, but not defined by ISO 8601",
        },
        {
          name: "Half-year (semester)",
          extended: `${yearCode(y)}-${q < 3 ? 40 : 41}`,
          basic: `${yearCode(y)}-${q < 3 ? 40 : 41}`,
          tag: "2",
          note: "40 is the first half, 41 the second",
        },
        { name: "Month interval", extended: `${sE}/${yearCode(y)}-${pad(lastMonth)}`, basic: null },
        dateInterval,
        ordinalSpan,
        weekSpan,
        ...tail(level, s, e, sE, null),
      ];
    }
    case "month": {
      const sE = `${yearCode(y)}-${pad(f.mo)}`;
      const ld = last.getUTCDate();
      return [
        {
          name: "Calendar month",
          extended: sE,
          basic: null,
          note: "No basic form: YYYYMM could be misread as YYMMDD",
        },
        dateInterval,
        {
          name: "Shortened end",
          extended: `${dateE(s)}/${pad(ld)}`,
          basic: `${dateB(s)}/${pad(ld)}`,
          note: "The end may drop units it shares with the start",
        },
        ordinalSpan,
        weekSpan,
        ...tail(level, s, e, sE, null),
      ];
    }
    case "week": {
      const w = isoWeek(s);
      return [
        {
          name: "ISO week",
          extended: weekE(s, false),
          basic: weekB(s, false),
          note:
            w.wy !== y || w.wy !== fields(last).y
              ? `Belongs to week-year ${w.wy}, decided by its Thursday`
              : "Weeks run Monday to Sunday",
        },
        {
          name: "Week-date interval",
          extended: `${weekE(s)}/${weekE(last)}`,
          basic: `${weekB(s)}/${weekB(last)}`,
        },
        dateInterval,
        ordinalSpan,
        ...tail(level, s, e, weekE(s, false), weekB(s, false)),
      ];
    }
    case "day":
      return [
        { name: "Calendar date", extended: dateE(s), basic: dateB(s) },
        {
          name: "Ordinal date",
          extended: ordinalE(s),
          basic: ordinalB(s),
          note: `Day ${ordinal(s)} of ${daysInYear(y)}`,
        },
        {
          name: "Week date",
          extended: weekE(s),
          basic: weekB(s),
          note: `${WEEKDAYS[weekday(s) - 1]} is day ${weekday(s)} of the ISO week`,
        },
        { name: "Start of day", extended: dateTimeE(s), basic: dateTimeB(s) },
        {
          name: "End of day",
          extended: `${dateE(s)}T24:00:00`,
          basic: `${dateB(s)}T240000`,
          note: "24:00 means the end of the day: equal to the next day at 00:00",
        },
        ...withOffset(dateTimeE(s), dateTimeB(s), dateTimeE(u)),
        ...tail(level, s, e, dateE(s), dateB(s)),
      ];
    case "hour": {
      const H = pad(f.h);
      const n = fields(e);
      return [
        {
          name: "Date and hour",
          extended: `${dateE(s)}T${H}`,
          basic: `${dateB(s)}T${H}`,
          note: "Reduced precision: minutes and seconds left off",
        },
        { name: "Hour only", extended: `T${H}`, basic: `T${H}` },
        { name: "Ordinal date and hour", extended: `${ordinalE(s)}T${H}`, basic: `${ordinalB(s)}T${H}` },
        { name: "Week date and hour", extended: `${weekE(s)}T${H}`, basic: `${weekB(s)}T${H}` },
        ...withOffset(`${dateE(s)}T${H}`, `${dateB(s)}T${H}`, `${dateE(u)}T${pad(fields(u).h)}`),
        {
          name: "Decimal fraction",
          extended: `${dateE(s)}T${H},5`,
          basic: `${dateB(s)}T${H},5`,
          note: `Half past ${H}. A comma is preferred; a full stop is allowed.`,
        },
        {
          name: "Shortened end",
          extended: `${dateE(s)}T${H}:00/${pad(n.h)}:00`,
          basic: `${dateB(s)}T${H}00/${pad(n.h)}00`,
        },
        ...tail(level, s, e, `${dateE(s)}T${H}:00`, `${dateB(s)}T${H}00`),
      ];
    }
    case "minute": {
      const T = `${pad(f.h)}:${pad(f.mi)}`;
      const TB = T.replace(":", "");
      const n = fields(e);
      const uf = fields(u);
      return [
        { name: "Date and time", extended: `${dateE(s)}T${T}`, basic: `${dateB(s)}T${TB}` },
        {
          name: "Time only",
          extended: T,
          basic: TB,
          note: "Add a leading T where it could be mistaken for something else",
        },
        { name: "Ordinal date and time", extended: `${ordinalE(s)}T${T}`, basic: `${ordinalB(s)}T${TB}` },
        { name: "Week date and time", extended: `${weekE(s)}T${T}`, basic: `${weekB(s)}T${TB}` },
        ...withOffset(`${dateE(s)}T${T}`, `${dateB(s)}T${TB}`, `${dateE(u)}T${pad(uf.h)}:${pad(uf.mi)}`),
        {
          name: "Decimal fraction",
          extended: `${T},5`,
          basic: `${TB},5`,
          note: "Thirty seconds past the minute",
        },
        {
          name: "Shortened end",
          extended: `${dateE(s)}T${T}/${pad(n.h)}:${pad(n.mi)}`,
          basic: `${dateB(s)}T${TB}/${pad(n.h)}${pad(n.mi)}`,
        },
        ...tail(level, s, e, `${dateE(s)}T${T}`, `${dateB(s)}T${TB}`),
      ];
    }
    case "second":
      return [
        { name: "Date and time", extended: dateTimeE(s), basic: dateTimeB(s) },
        { name: "Time only", extended: timeE(s), basic: timeB(s) },
        { name: "Ordinal date and time", extended: `${ordinalE(s)}T${timeE(s)}`, basic: `${ordinalB(s)}T${timeB(s)}` },
        { name: "Week date and time", extended: `${weekE(s)}T${timeE(s)}`, basic: `${weekB(s)}T${timeB(s)}` },
        ...withOffset(dateTimeE(s), dateTimeB(s), dateTimeE(u)),
        {
          name: "Fraction of a second",
          extended: `${timeE(s)},250`,
          basic: `${timeB(s)},250`,
          note: "Any number of decimal places, by agreement",
        },
        {
          name: "Leap second",
          extended: `${dateE(s)}T23:59:60Z`,
          basic: `${dateE(s)}T23:59:60Z`,
          note: "Allowed only where a leap second is actually inserted, in UTC",
        },
        ...tail(level, s, e, dateTimeE(s), dateTimeB(s)),
      ];
  }
}

// --- facts and descriptions -------------------------------------------------------------

function facts(level: Level, point: Date, zone: string): { value: string; label: string }[] {
  const { s, e, last } = span(level, point);
  const f = fields(s);
  const tally = (a: number, b: number, test: (y: number) => boolean) => {
    let n = 0;
    for (let y = a; y <= b; y++) if (test(y)) n++;
    return n;
  };
  const days = Math.round((+e - +s) / DAY);
  const offset = offsetCode(zoneOffset(s, zone));
  const row = (value: string | number, label: string) => ({ value: String(value), label });

  switch (level) {
    case "century":
      return [
        row(100, "years"),
        row(tally(f.y, f.y + 99, isLeap), "leap years"),
        row(tally(f.y, f.y + 99, (y) => weeksInYear(y) === 53), "years with 53 ISO weeks"),
      ];
    case "decade":
      return [row(10, "years"), row(tally(f.y, f.y + 9, isLeap), "leap years"), row(count(days), "days")];
    case "year":
      return [
        row(daysInYear(f.y), "days"),
        row(weeksInYear(f.y), "ISO weeks"),
        row(WEEKDAYS[weekday(s) - 1]!, "Jan 1 falls on"),
        row(isLeap(f.y) ? "Yes" : "No", "leap year"),
      ];
    case "quarter":
      return [
        row(days, "days"),
        row(`W${pad(isoWeek(s).w)}–W${pad(isoWeek(last).w)}`, "ISO weeks touched"),
        row(`${ordinal(s)}–${ordinal(last)}`, "days of year"),
      ];
    case "month":
      return [
        row(last.getUTCDate(), "days"),
        row(`W${pad(isoWeek(s).w)}–W${pad(isoWeek(last).w)}`, "ISO weeks touched"),
        row(WEEKDAYS[weekday(s) - 1]!, "starts on"),
        row(`${ordinal(s)}–${ordinal(last)}`, "days of year"),
      ];
    case "week": {
      const w = isoWeek(s);
      return [
        row(w.w, `of ${weeksInYear(w.wy)} weeks`),
        row(w.wy, "week-year"),
        row(`${shortMonthDay(s)} – ${shortMonthDay(last)}`, "Monday to Sunday"),
      ];
    }
    case "day":
      return [
        row(ordinal(s), `of ${daysInYear(f.y)} days`),
        row(weekday(s), `day of week (${WEEKDAYS[weekday(s) - 1]})`),
        row(`W${pad(isoWeek(s).w)}`, `week of ${isoWeek(s).wy}`),
      ];
    case "hour":
      return [row(f.h, "hour of 24 (00–23)"), row(offset, "UTC offset here")];
    case "minute":
      return [row(count(f.h * 60 + f.mi), "of 1,440 minutes in the day"), row(offset, "UTC offset here")];
    case "second":
      return [
        row(count(f.h * 3600 + f.mi * 60 + f.s), "of 86,400 seconds in the day"),
        row(offset, "UTC offset here"),
      ];
  }
}

function description(level: Level, point: Date): string {
  const { s, last } = span(level, point);
  const f = fields(s);
  const long = (t: Date) => `${WEEKDAYS[weekday(t) - 1]}, ${monthDay(t)}, ${t.getUTCFullYear()}`;
  switch (level) {
    case "century":
      return `Years ${f.y}–${f.y + 99}`;
    case "decade":
      return `Years ${f.y}–${f.y + 9}`;
    case "year":
      return `January 1 – December 31, ${f.y}`;
    case "quarter":
      return `Q${(f.mo + 2) / 3}: ${MONTHS[f.mo - 1]} – ${MONTHS[f.mo + 1]} ${f.y}`;
    case "month":
      return `${MONTHS[f.mo - 1]} ${f.y}`;
    case "week":
      return `Monday ${monthDay(s)} – Sunday ${monthDay(last)}, ${last.getUTCFullYear()}`;
    case "day":
      return long(s);
    case "hour":
      return `${pad(f.h)}:00 – ${pad(f.h)}:59 on ${long(s)}`;
    case "minute":
      return `${pad(f.h)}:${pad(f.mi)} on ${long(s)}`;
    case "second":
      return `${timeE(s)} on ${long(s)}`;
  }
}

/** The short name a frame has in the trail, which is not always its `at` code. */
function crumbCode(level: Level, point: Date): string {
  const s = startOf(level, point);
  const f = fields(s);
  switch (level) {
    case "quarter":
      return `${yearCode(f.y)}-Q${(f.mo + 2) / 3}`;
    case "hour":
      return `T${pad(f.h)}`;
    case "minute":
      return `T${pad(f.h)}:${pad(f.mi)}`;
    case "second":
      return `T${timeE(s)}`;
    default:
      return frameCode(level, s);
  }
}

// --- the visualisation ------------------------------------------------------------------

function vizFor(level: Level, point: Date): Viz {
  const s = startOf(level, point);
  const f = fields(s);
  /** A link to zoom into the `into` frame starting at `t`, keeping the point's detail. */
  const cell = (into: Level, t: Date, label?: string): Cell => ({
    href: hrefFor(into, zoomIn(into, t, point)),
    current: +startOf(into, point) === +t,
    label,
  });

  /** A month as weeks of days, Monday first; `big` keeps the neighbouring months' days. */
  const calendar = (y: number, mo: number, big: boolean): CalendarWeek[] => {
    const first = mk(y, mo);
    const lastDay = mk(y, mo, daysInMonth(y, mo));
    const weeks: CalendarWeek[] = [];
    for (let d = plusDays(first, -(weekday(first) - 1)); +d <= +lastDay; d = plusDays(d, 7)) {
      const days: (CalendarDay | null)[] = [];
      for (let i = 0; i < 7; i++) {
        const c = plusDays(d, i);
        const inMonth = c.getUTCMonth() + 1 === mo;
        days.push(
          !inMonth && !big
            ? null
            : {
                ...cell("day", c, dateE(c)),
                day: c.getUTCDate(),
                outside: !inMonth,
                ordinal: pad(ordinal(c), 3),
                weekDate: `W${pad(isoWeek(c).w)}-${weekday(c)}`,
              },
        );
      }
      weeks.push({ ...cell("week", d, `Week ${weekE(d, false)}`), week: pad(isoWeek(d).w), days });
    }
    return weeks;
  };

  switch (level) {
    case "century":
      return {
        kind: "century",
        rows: Array.from({ length: 10 }, (_, r) => {
          const dy = f.y + r * 10;
          return {
            decade: { ...cell("decade", mk(dy)), code: pad(dy / 10, 3), years: `${dy}s` },
            years: Array.from({ length: 10 }, (_, i) => {
              const y = dy + i;
              return {
                ...cell("year", mk(y), String(y)),
                short: pad(y % 100),
                leap: isLeap(y),
                w53: weeksInYear(y) === 53,
              };
            }),
          };
        }),
        note: "Cells show the last two digits of each year.",
        legend: { leap: "leap year (366 days)", w53: "53 ISO weeks" },
      };
    case "decade":
      return {
        kind: "decade",
        years: Array.from({ length: 10 }, (_, i) => {
          const y = f.y + i;
          const jan1 = mk(y);
          return {
            ...cell("year", jan1),
            year: yearCode(y),
            days: isLeap(y) ? "366 days, leap" : "365 days",
            weeks: `${weeksInYear(y)} ISO weeks`,
            w53: weeksInYear(y) === 53,
            starts: `Starts ${WEEKDAYS[weekday(jan1) - 1]}`,
          };
        }),
      };
    case "year":
      return {
        kind: "year",
        quarters: [1, 2, 3, 4].map((q) => ({
          ...cell("quarter", mk(f.y, q * 3 - 2)),
          name: `Q${q}`,
          code: `${yearCode(f.y)}-${32 + q}`,
          months: [0, 1, 2].map((i) => {
            const m = q * 3 - 2 + i;
            return { ...cell("month", mk(f.y, m)), name: MONTHS[m - 1]!, weeks: calendar(f.y, m, false) };
          }),
        })),
      };
    case "quarter": {
      const e = step(level, s, 1);
      const last = new Date(+e - DAY);
      const weeks: Extract<Viz, { kind: "quarter" }>["weeks"] = [];
      for (let d = plusDays(s, -(weekday(s) - 1)); +d <= +last; d = plusDays(d, 7)) {
        weeks.push({
          ...cell("week", d),
          week: `W${pad(isoWeek(d).w)}`,
          days: Array.from({ length: 7 }, (_, i) => {
            const c = plusDays(d, i);
            const cf = fields(c);
            const inQuarter = +c >= +s && +c < +e;
            return {
              ...cell("day", c, dateE(c)),
              day: cf.d,
              shade: inQuarter ? cf.mo - f.mo : 0,
              out: !inQuarter,
              monthStart: cf.d === 1 && inQuarter ? MONTHS[cf.mo - 1]!.slice(0, 3) : null,
            };
          }),
        });
      }
      return {
        kind: "quarter",
        months: [0, 1, 2].map((i) => ({
          ...cell("month", mk(f.y, f.mo + i)),
          // The quarter's own months are its parts, not where you are, so none is lit.
          current: false,
          name: MONTHS[f.mo + i - 1]!,
          code: `${yearCode(f.y)}-${pad(f.mo + i)}`,
        })),
        weeks,
      };
    }
    case "month":
      return {
        kind: "month",
        weeks: calendar(f.y, f.mo, true),
        note: "Each day shows its ordinal (day of year) and week date. Faded days belong to the neighbouring months.",
      };
    case "week":
      return {
        kind: "week",
        days: Array.from({ length: 7 }, (_, i) => {
          const c = plusDays(s, i);
          return {
            ...cell("day", c),
            name: `${WEEKDAYS[i]!.slice(0, 3)} · ${i + 1}`,
            day: c.getUTCDate(),
            dates: [dateE(c), ordinalE(c), weekE(c)],
            thursday: i === 3 ? `Thursday sets the week-year: ${c.getUTCFullYear()}` : null,
          };
        }),
      };
    case "day": {
      // A ring of 24 segments, midnight at the top, in a 320 × 320 box.
      const R = 150;
      const r = 92;
      const cx = 160;
      const cy = 160;
      const at = (radius: number, a: number) =>
        `${(cx + radius * Math.cos(a)).toFixed(2)} ${(cy + radius * Math.sin(a)).toFixed(2)}`;
      return {
        kind: "day",
        hours: Array.from({ length: 24 }, (_, h) => {
          const a0 = (h / 24) * 2 * Math.PI - Math.PI / 2 + 0.012;
          const a1 = ((h + 1) / 24) * 2 * Math.PI - Math.PI / 2 - 0.012;
          const am = (a0 + a1) / 2;
          return {
            ...cell("hour", mk(f.y, f.mo, f.d, h), `Hour ${pad(h)}`),
            hour: pad(h),
            night: h < 6 || h >= 20,
            path: `M${at(R, a0)} A${R} ${R} 0 0 1 ${at(R, a1)} L${at(r, a1)} A${r} ${r} 0 0 0 ${at(r, a0)}Z`,
            x: (cx + 121 * Math.cos(am)).toFixed(1),
            y: (cy + 121 * Math.sin(am)).toFixed(1),
          };
        }),
        weekday: WEEKDAYS[weekday(s) - 1]!,
        date: dateE(s),
        centre: "midnight at top",
        note: "Dark segments are night hours, 20:00 to 05:59.",
      };
    }
    case "hour":
    case "minute": {
      const unit = level === "hour" ? "minute" : "second";
      return {
        kind: "units",
        cells: Array.from({ length: 60 }, (_, i) => {
          const t =
            level === "hour" ? mk(f.y, f.mo, f.d, f.h, i) : mk(f.y, f.mo, f.d, f.h, f.mi, i);
          return { ...cell(unit, t, `${unit} ${pad(i)}`), unit: `:${pad(i)}`, shaded: Math.floor(i / 15) % 2 === 1 };
        }),
        note: `Shading marks each quarter of the ${level}.`,
      };
    }
    case "second":
      return {
        kind: "second",
        time: `T${timeE(s)},`,
        tenths: Array.from({ length: 10 }, (_, i) => `,${i}`),
        note: "Fractions attach to the smallest unit written. Each block below is one tenth.",
      };
  }
}

// --- all of it --------------------------------------------------------------------------

export function explorerView(state: ExplorerState, zone = "UTC"): ExplorerView {
  const { level, point } = state;
  const i = LEVELS.indexOf(level);
  const reachable = (t: Date) => (inRange(t) ? hrefFor(level, t) : null);
  const upLevel = LEVELS[i - 1];
  const downLevel = LEVELS[i + 1];
  const forms = formats(level, point, zone);

  return {
    level,
    levelName: LEVEL_NAMES[level],
    code: forms[0]!.extended,
    description: description(level, point),
    crumbs: LEVELS.map((l, j) => ({
      href: hrefFor(l, point),
      current: l === level,
      name: LEVEL_NAMES[l],
      code: crumbCode(l, point),
      finer: j > i,
    })),
    prev: reachable(step(level, point, -1)),
    next: reachable(step(level, point, 1)),
    up:
      upLevel === undefined
        ? null
        : { href: hrefFor(upLevel, point), label: `↑ ${LEVEL_NAMES[upLevel]} ${crumbCode(upLevel, point)}` },
    down: downLevel === undefined ? null : hrefFor(downLevel, point),
    facts: facts(level, point, zone),
    vizTitle: VIZ_TITLES[level],
    vizHint: HINTS[level],
    viz: vizFor(level, point),
    formatsTitle: `Representations of this ${LEVEL_NAMES[level].toLowerCase()}`,
    formats: forms,
  };
}
