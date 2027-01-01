/* The season the backdrop shows. It follows the calendar where Jacob lives, in
   Maine, rather than the visitor's own clock: the weather is a window onto one
   place, so a visitor in Sydney in July sees Maine's summer, not their winter.

   Each season starts at midnight in Maine on the day of its equinox or
   solstice. */

export const SEASONS = ["winter", "spring", "summer", "autumn"] as const;
export type Season = (typeof SEASONS)[number];

export const SEASON_TIME_ZONE = "America/New_York";

type MonthDay = readonly [month: number, day: number];
type Starts = readonly [spring: MonthDay, summer: MonthDay, autumn: MonthDay, winter: MonthDay];

/* The days of the equinoxes and solstices in America/New_York, from the US
   Naval Observatory (aa.usno.navy.mil/api/seasons, tz=-5 with daylight saving,
   read 2027-01-01). */
const OBSERVATORY = new Map<number, Starts>([
  [2027, [[3, 20], [6, 21], [9, 23], [12, 21]]],
  [2028, [[3, 19], [6, 20], [9, 22], [12, 21]]],
  [2029, [[3, 20], [6, 20], [9, 22], [12, 21]]],
  [2030, [[3, 20], [6, 21], [9, 22], [12, 21]]],
  [2031, [[3, 20], [6, 21], [9, 23], [12, 21]]],
  [2032, [[3, 19], [6, 20], [9, 22], [12, 21]]],
  [2033, [[3, 20], [6, 20], [9, 22], [12, 21]]],
  [2034, [[3, 20], [6, 21], [9, 22], [12, 21]]],
  [2035, [[3, 20], [6, 21], [9, 23], [12, 21]]],
  [2036, [[3, 19], [6, 20], [9, 22], [12, 21]]],
  [2037, [[3, 20], [6, 20], [9, 22], [12, 21]]],
  [2038, [[3, 20], [6, 21], [9, 22], [12, 21]]],
  [2039, [[3, 20], [6, 21], [9, 22], [12, 21]]],
  [2040, [[3, 19], [6, 20], [9, 22], [12, 21]]],
  [2041, [[3, 20], [6, 20], [9, 22], [12, 21]]],
]);

/* Any other year uses the usual days. Each is within one day of the
   Observatory's for every year above, and the backdrop is decoration, so a
   season a day early or late is an accepted cost of not shipping a longer
   table. */
const USUAL: Starts = [[3, 20], [6, 21], [9, 22], [12, 21]];

/* The season in force after 0, 1, 2, 3 or 4 of the year's starts have passed. */
const AFTER_STARTS: readonly Season[] = ["winter", "spring", "summer", "autumn", "winter"];

const DATE_IN_MAINE = new Intl.DateTimeFormat("en-US", {
  timeZone: SEASON_TIME_ZONE,
  year: "numeric",
  month: "numeric",
  day: "numeric",
});

export function seasonOn(date: Date): Season {
  const parts = DATE_IN_MAINE.formatToParts(date);
  const part = (type: "year" | "month" | "day") => Number(parts.find((p) => p.type === type)?.value);
  const year = part("year");
  const today = part("month") * 100 + part("day");
  if (!Number.isInteger(year) || !Number.isInteger(today)) throw new RangeError(`no date in Maine for ${String(date)}`);
  const starts = OBSERVATORY.get(year) ?? USUAL;
  const passed = starts.filter(([month, day]) => today >= month * 100 + day).length;
  const season = AFTER_STARTS[passed];
  if (!season) throw new RangeError(`no season for ${date.toISOString()}`);
  return season;
}

/* Accepts exactly one of the four names, nothing else (no case folding, no
   trimming, no inherited keys). */
export function parseSeason(value: string | null | undefined): Season | null {
  return SEASONS.find((s) => s === value) ?? null;
}
