// ISO 8601 date maths for the date explorer: the ten time frames, stepping between them,
// writing a moment in each of the standard's forms, and reading those forms back.
//
// **A moment is a wall-clock reading, stored in a `Date`'s UTC fields.** The explorer is
// about how a date and time are *written*, not about an instant on a time line, so there is
// no time zone anywhere in this file: 2026-12-17T10:17 is that reading in every browser and
// at build time alike. Only the "with UTC offset" rows need a zone, and they ask for one
// (`zoneOffset`). Doing it this way is also what keeps a day 24 hours long here: a clock
// change cannot add or drop an hour from a day that has no zone.
//
// Ported from Nico's explorer artifact; the maths is the artifact's.

export const LEVELS = [
  "century",
  "decade",
  "year",
  "quarter",
  "month",
  "week",
  "day",
  "hour",
  "minute",
  "second",
] as const;

export type Level = (typeof LEVELS)[number];

export const LEVEL_NAMES: Record<Level, string> = {
  century: "Century",
  decade: "Decade",
  year: "Year",
  quarter: "Quarter",
  month: "Month",
  week: "ISO week",
  day: "Day",
  hour: "Hour",
  minute: "Minute",
  second: "Second",
};

export const MONTHS = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
];
export const WEEKDAYS = [
  "Monday",
  "Tuesday",
  "Wednesday",
  "Thursday",
  "Friday",
  "Saturday",
  "Sunday",
];

export const DAY = 864e5;

/** The range a four-digit year can be written in; the explorer refuses to step out of it. */
export const FIRST_YEAR = 1;
export const LAST_YEAR = 9999;

export const pad = (n: number, length = 2) => String(n).padStart(length, "0");

/** A moment from its fields. Years below 100 are taken literally (`Date.UTC` would add 1900). */
export function mk(y: number, mo = 1, d = 1, h = 0, mi = 0, s = 0): Date {
  const t = new Date(0);
  t.setUTCFullYear(y, mo - 1, d);
  t.setUTCHours(h, mi, s, 0);
  return t;
}

export interface Fields {
  y: number;
  mo: number;
  d: number;
  h: number;
  mi: number;
  s: number;
}

export const fields = (t: Date): Fields => ({
  y: t.getUTCFullYear(),
  mo: t.getUTCMonth() + 1,
  d: t.getUTCDate(),
  h: t.getUTCHours(),
  mi: t.getUTCMinutes(),
  s: t.getUTCSeconds(),
});

export const daysInMonth = (y: number, mo: number) => mk(y, mo + 1, 0).getUTCDate();
export const isLeap = (y: number) => daysInMonth(y, 2) === 29;
export const daysInYear = (y: number) => (isLeap(y) ? 366 : 365);
export const midnight = (t: Date) => {
  const f = fields(t);
  return mk(f.y, f.mo, f.d);
};
export const plusDays = (t: Date, n: number) => new Date(+t + n * DAY);

/** Day of the year, 1–366. */
export const ordinal = (t: Date) =>
  Math.round((+midnight(t) - +mk(t.getUTCFullYear())) / DAY) + 1;

/** ISO weekday: 1 is Monday, 7 is Sunday. */
export const weekday = (t: Date) => ((t.getUTCDay() + 6) % 7) + 1;

/**
 * The ISO week a day falls in. A week belongs to the year its Thursday is in, which is
 * why the week-year (`wy`) is not always the calendar year.
 */
export function isoWeek(t: Date): { wy: number; w: number; wd: number } {
  const d = midnight(t);
  const wd = weekday(d);
  const thursday = plusDays(d, 4 - wd);
  const wy = thursday.getUTCFullYear();
  return { wy, w: Math.floor((+thursday - +mk(wy)) / DAY / 7) + 1, wd };
}

/** 52 or 53. December 28 is always in a year's last week. */
export const weeksInYear = (y: number) => isoWeek(mk(y, 12, 28)).w;

/** The Monday of week `w` of week-year `wy`. January 4 is always in week 1. */
export function weekStart(wy: number, w: number): Date {
  const jan4 = mk(wy, 1, 4);
  return plusDays(jan4, -(weekday(jan4) - 1) + (w - 1) * 7);
}

// ---------------------------------------------------------------------------------------
// Writing a moment. `E` is extended form (with separators), `B` is basic (without).

export const yearCode = (y: number) => pad(y, 4);
export const dateE = (t: Date) => {
  const f = fields(t);
  return `${yearCode(f.y)}-${pad(f.mo)}-${pad(f.d)}`;
};
export const dateB = (t: Date) => dateE(t).replace(/-/g, "");
export const ordinalE = (t: Date) => `${yearCode(t.getUTCFullYear())}-${pad(ordinal(t), 3)}`;
export const ordinalB = (t: Date) => ordinalE(t).replace("-", "");
export const weekE = (t: Date, withDay = true) => {
  const w = isoWeek(t);
  return `${yearCode(w.wy)}-W${pad(w.w)}` + (withDay ? `-${w.wd}` : "");
};
export const weekB = (t: Date, withDay = true) => weekE(t, withDay).replace(/-/g, "");
export const timeE = (t: Date) => {
  const f = fields(t);
  return `${pad(f.h)}:${pad(f.mi)}:${pad(f.s)}`;
};
export const timeB = (t: Date) => timeE(t).replace(/:/g, "");
export const dateTimeE = (t: Date) => `${dateE(t)}T${timeE(t)}`;
export const dateTimeB = (t: Date) => `${dateB(t)}T${timeB(t)}`;

/** `Z`, or `±hh:mm` (`±hhmm` in basic form), from an offset in minutes east of UTC. */
export const offsetCode = (minutes: number, basic = false) =>
  minutes === 0
    ? "Z"
    : (minutes < 0 ? "-" : "+") +
      pad(Math.floor(Math.abs(minutes) / 60)) +
      (basic ? "" : ":") +
      pad(Math.abs(minutes) % 60);

/** The offset from UTC, in minutes, that `zone` is at at an instant. 0 if it can't say. */
function offsetAtInstant(instant: number, zone: string): number {
  try {
    const name = new Intl.DateTimeFormat("en-US", {
      timeZone: zone,
      timeZoneName: "longOffset",
    })
      .formatToParts(new Date(instant))
      .find((part) => part.type === "timeZoneName")?.value;
    const m = name?.match(/GMT([+-])(\d{2}):?(\d{2})?/);
    if (!m) return 0;
    return (m[1] === "-" ? -1 : 1) * (Number(m[2]) * 60 + Number(m[3] ?? 0));
  } catch {
    return 0;
  }
}

/**
 * The offset in effect in `zone` when its clocks read the wall-clock moment `t`. The first
 * guess reads the offset at `t` taken as UTC; the second corrects for having been up to a
 * day off, which only matters within hours of a clock change.
 */
export function zoneOffset(t: Date, zone: string): number {
  const guess = offsetAtInstant(+t, zone);
  return offsetAtInstant(+t - guess * 6e4, zone);
}

/** English ordinal suffix: 1st, 2nd, 3rd, 11th, 21st. */
export const suffix = (n: number) =>
  n % 100 > 10 && n % 100 < 14 ? "th" : (["th", "st", "nd", "rd"][n % 10] ?? "th");
export const monthDay = (t: Date) => `${MONTHS[t.getUTCMonth()]} ${t.getUTCDate()}`;
export const shortMonthDay = (t: Date) =>
  `${MONTHS[t.getUTCMonth()]!.slice(0, 3)} ${t.getUTCDate()}`;

// ---------------------------------------------------------------------------------------
// The time frames.

/** The first moment of the `level` that `t` is in. */
export function startOf(level: Level, t: Date): Date {
  const f = fields(t);
  switch (level) {
    case "century":
      return mk(Math.floor(f.y / 100) * 100);
    case "decade":
      return mk(Math.floor(f.y / 10) * 10);
    case "year":
      return mk(f.y);
    case "quarter":
      return mk(f.y, Math.floor((f.mo - 1) / 3) * 3 + 1);
    case "month":
      return mk(f.y, f.mo);
    case "week": {
      const d = mk(f.y, f.mo, f.d);
      return plusDays(d, -(weekday(d) - 1));
    }
    case "day":
      return mk(f.y, f.mo, f.d);
    case "hour":
      return mk(f.y, f.mo, f.d, f.h);
    case "minute":
      return mk(f.y, f.mo, f.d, f.h, f.mi);
    case "second":
      return mk(f.y, f.mo, f.d, f.h, f.mi, f.s);
  }
}

/** Calendar months forward, landing on the last day of a shorter month rather than past it. */
function addMonths(t: Date, n: number): Date {
  const f = fields(t);
  const m0 = f.mo - 1 + n;
  const y = f.y + Math.floor(m0 / 12);
  const mo = (((m0 % 12) + 12) % 12) + 1;
  return mk(y, mo, Math.min(f.d, daysInMonth(y, mo)), f.h, f.mi, f.s);
}

/** `n` of `level` on from `t`. */
export function step(level: Level, t: Date, n: number): Date {
  switch (level) {
    case "century":
      return addMonths(t, 1200 * n);
    case "decade":
      return addMonths(t, 120 * n);
    case "year":
      return addMonths(t, 12 * n);
    case "quarter":
      return addMonths(t, 3 * n);
    case "month":
      return addMonths(t, n);
    case "week":
      return plusDays(t, 7 * n);
    case "day":
      return plusDays(t, n);
    case "hour":
      return new Date(+t + n * 36e5);
    case "minute":
      return new Date(+t + n * 6e4);
    case "second":
      return new Date(+t + n * 1e3);
  }
}

export const inRange = (t: Date) => {
  const y = t.getUTCFullYear();
  return y >= FIRST_YEAR && y <= LAST_YEAR;
};

/**
 * Zooming in on `cell` (the start of a `level`) from `point`, keeping the finer detail of
 * `point`: from December 17 at 10:17, a click on March lands on March 17 at 10:17 rather
 * than on March 1 at midnight, so the trail of finer frames stays where it was.
 */
export function zoomIn(level: Level, cell: Date, point: Date): Date {
  const f = fields(cell);
  const g = fields(point);
  let y = f.y;
  let mo = g.mo;
  if (level === "decade") y = f.y + (g.y % 10);
  if (level === "quarter") mo = f.mo + ((g.mo - 1) % 3);
  if (level === "month") mo = f.mo;
  if (level === "week") {
    const q = fields(plusDays(cell, weekday(point) - 1));
    return mk(q.y, q.mo, q.d, g.h, g.mi, g.s);
  }
  if (level === "day" || level === "hour" || level === "minute" || level === "second") {
    return mk(
      f.y,
      f.mo,
      f.d,
      level === "day" ? g.h : f.h,
      level === "day" || level === "hour" ? g.mi : f.mi,
      level === "second" ? f.s : g.s,
    );
  }
  return mk(y, mo, Math.min(g.d, daysInMonth(y, mo)), g.h, g.mi, g.s);
}

/**
 * The short code a frame is named by — the hero of the page, and the `at` of its URL. Every
 * one reads back through `parse` to the same frame.
 */
export function frameCode(level: Level, t: Date): string {
  const s = startOf(level, t);
  const f = fields(s);
  switch (level) {
    case "century":
      return pad(Math.floor(f.y / 100));
    case "decade":
      return pad(Math.floor(f.y / 10), 3);
    case "year":
      return yearCode(f.y);
    case "quarter":
      return `${yearCode(f.y)}-${32 + (f.mo + 2) / 3}`;
    case "month":
      return `${yearCode(f.y)}-${pad(f.mo)}`;
    case "week":
      return weekE(s, false);
    case "day":
      return dateE(s);
    case "hour":
      return `${dateE(s)}T${pad(f.h)}`;
    case "minute":
      return `${dateE(s)}T${pad(f.h)}:${pad(f.mi)}`;
    case "second":
      return dateTimeE(s);
  }
}

// ---------------------------------------------------------------------------------------
// Reading.

export interface Parsed {
  level: Level;
  t: Date;
}

/**
 * Any of the forms the explorer shows, read back to the frame it names: a century (`20`),
 * decade (`202`), year, quarter (`2026-Q4` or 8601-2's `2026-36`), half (`2026-41`),
 * month, ISO week, calendar, ordinal or week date, and a time of day with or without a
 * date. A time on its own (`T10:17`) is taken on the day of `base`. `null` for anything
 * else, including a date that doesn't exist.
 */
export function parse(raw: string, base: Date = mk(2000)): Parsed | null {
  const q = raw.trim().toUpperCase().replace(/\s+/, "T");
  if (!q) return null;
  let dp: string | null = q;
  let tp: string | null = null;
  let m: RegExpMatchArray | null;

  if (q[0] === "T") {
    dp = null;
    tp = q.slice(1);
  } else if (q.includes("T")) {
    [dp, tp] = q.split("T") as [string, string];
    if (!tp) return null;
  }

  let day: Date;
  if (dp !== null) {
    if (tp === null) {
      if ((m = dp.match(/^(\d{2})(XX)?$/))) return { level: "century", t: mk(+m[1]! * 100) };
      if ((m = dp.match(/^(\d{3})X?$/))) return { level: "decade", t: mk(+m[1]! * 10) };
      if ((m = dp.match(/^[+]?0*(\d{4})$/))) return { level: "year", t: mk(+m[1]!) };
      if ((m = dp.match(/^(\d{4})-?Q([1-4])$/)))
        return { level: "quarter", t: mk(+m[1]!, +m[2]! * 3 - 2) };
      if ((m = dp.match(/^(\d{4})-(3[3-6]|4[01])$/))) {
        const n = +m[2]!;
        const quarter = n < 40 ? n - 32 : (n - 40) * 2 + 1;
        return { level: "quarter", t: mk(+m[1]!, quarter * 3 - 2) };
      }
      if ((m = dp.match(/^(\d{4})-(\d{2})$/)))
        return +m[2]! >= 1 && +m[2]! <= 12 ? { level: "month", t: mk(+m[1]!, +m[2]!) } : null;
      if ((m = dp.match(/^(\d{4})-?W(\d{2})$/)))
        return +m[2]! >= 1 && +m[2]! <= weeksInYear(+m[1]!)
          ? { level: "week", t: weekStart(+m[1]!, +m[2]!) }
          : null;
    }
    if ((m = dp.match(/^(\d{4})-?W(\d{2})-?([1-7])$/))) {
      if (+m[2]! < 1 || +m[2]! > weeksInYear(+m[1]!)) return null;
      day = plusDays(weekStart(+m[1]!, +m[2]!), +m[3]! - 1);
    } else if ((m = dp.match(/^(\d{4})-(\d{2})-(\d{2})$/) ?? dp.match(/^(\d{4})(\d{2})(\d{2})$/))) {
      if (+m[2]! < 1 || +m[2]! > 12 || +m[3]! < 1 || +m[3]! > daysInMonth(+m[1]!, +m[2]!))
        return null;
      day = mk(+m[1]!, +m[2]!, +m[3]!);
    } else if ((m = dp.match(/^(\d{4})-?(\d{3})$/))) {
      const n = +m[2]!;
      if (n < 1 || n > daysInYear(+m[1]!)) return null;
      day = plusDays(mk(+m[1]!), n - 1);
    } else return null;
  } else day = startOf("day", base);

  if (tp === null) return { level: "day", t: day };

  m = tp.match(/^(\d{2})(?::?(\d{2})(?::?(\d{2}))?)?(?:[.,]\d+)?(Z|[+-]\d{2}(?::?\d{2})?)?$/);
  if (!m) return null;
  const h = +m[1]!;
  const mi = +(m[2] ?? 0);
  const s = +(m[3] ?? 0);
  if (h > 24 || mi > 59 || s > 60 || (h === 24 && (mi || s))) return null;
  // A leap second (:60) is read as :59, since there is no :60 to show it as.
  const t = new Date(+day + h * 36e5 + mi * 6e4 + Math.min(s, 59) * 1e3);
  return { level: m[3] != null ? "second" : m[2] != null ? "minute" : "hour", t };
}
