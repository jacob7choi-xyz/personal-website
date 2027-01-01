/**
 * Tests for the season the backdrop shows.
 *
 * Each season starts at midnight in Maine on the day of its equinox or
 * solstice. The expected days below are copied from the US Naval
 * Observatory for America/New_York with daylight saving
 * (aa.usno.navy.mil/api/seasons, read 2027-01-01), as is the table in
 * seasons.ts. So these checks prove the lookup and the midnight boundaries,
 * not the astronomy: a day copied wrongly into both would pass. Every
 * boundary is checked on both sides of midnight in Maine, where the UTC date
 * has already changed.
 *
 * Same approach as the other tests here: no framework, run by tsx.
 *
 *   npm run test:backdrop
 */

import { parseSeason, SEASONS, seasonOn, type Season } from "./seasons";

let failed = 0;

function check(what: string, ok: boolean, detail = "") {
  if (ok) {
    console.log(`  ok   ${what}`);
  } else {
    failed++;
    console.log(`  FAIL ${what}${detail ? `: ${detail}` : ""}`);
  }
}

function expectSeason(date: Date, want: Season, why: string) {
  const got = seasonOn(date);
  check(`${date.toISOString()} is ${want} (${why})`, got === want, `got ${got}`);
}

type MonthDay = readonly [month: number, day: number];

/* First day of spring, summer, autumn and winter. */
const OBSERVATORY: readonly (readonly [number, readonly [MonthDay, MonthDay, MonthDay, MonthDay]])[] = [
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
];

/* Outside the Observatory's years the seasons start on the usual days. */
const USUAL: readonly [MonthDay, MonthDay, MonthDay, MonthDay] = [[3, 20], [6, 21], [9, 22], [12, 21]];

const BEFORE: readonly Season[] = ["winter", "spring", "summer", "autumn"];
const AFTER: readonly Season[] = ["spring", "summer", "autumn", "winter"];

const WALL_CLOCK_IN_MAINE = new Intl.DateTimeFormat("en-US", {
  timeZone: "America/New_York",
  year: "numeric", month: "numeric", day: "numeric",
  hour: "2-digit", minute: "2-digit", second: "2-digit", hourCycle: "h23",
});

/* 00:00 in Maine: 04:00 UTC under EDT or 05:00 UTC under EST, whichever the
   time zone database shows as midnight that day. */
function midnightInMaine(year: number, [month, day]: MonthDay): Date {
  const want = `${month}/${day}/${year}, 00:00:00`;
  for (const utcHour of [4, 5]) {
    const at = new Date(Date.UTC(year, month - 1, day, utcHour));
    if (WALL_CLOCK_IN_MAINE.format(at) === want) return at;
  }
  throw new Error(`test helper: no midnight found in Maine for ${want}`);
}

function expectBoundaries(year: number, starts: readonly MonthDay[], source: string) {
  starts.forEach((start, i) => {
    const at = midnightInMaine(year, start);
    const day = `${start[0]}/${start[1]}/${year}`;
    expectSeason(new Date(at.getTime() - 1000), BEFORE[i], `23:59:59 the night before ${day}, ${source}`);
    expectSeason(at, AFTER[i], `00:00 on ${day}, ${source}`);
  });
}

console.log("seasonOn: the Observatory's days");
for (const [year, starts] of OBSERVATORY) expectBoundaries(year, starts, "Observatory");

console.log("seasonOn: the turn of the year stays winter");
expectSeason(midnightInMaine(2027, [12, 31]), "winter", "New Year's Eve");
expectSeason(midnightInMaine(2028, [1, 1]), "winter", "New Year's Day");
expectSeason(new Date("2028-02-29T17:00:00Z"), "winter", "leap day");

console.log("seasonOn: outside the Observatory's years");
expectBoundaries(2026, USUAL, "usual days");
expectBoundaries(2042, USUAL, "usual days");

console.log("parseSeason");
for (const s of SEASONS) check(`accepts ${s}`, parseSeason(s) === s, String(parseSeason(s)));
for (const bad of ["Winter", "fall", "", " winter", "winter ", "toString", "__proto__", null, undefined]) {
  check(`rejects ${JSON.stringify(bad)}`, parseSeason(bad) === null, String(parseSeason(bad)));
}

if (failed) {
  console.log(`\n${failed} check(s) failed`);
  process.exit(1);
}
console.log("\nall season checks passed");
