/**
 * Tests for the season the backdrop shows.
 *
 * The season follows the calendar in Maine, not the visitor's own clock or the
 * UTC date, so the boundaries are checked on both sides of midnight in
 * America/New_York, where the UTC date has already changed.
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

function expectSeason(iso: string, want: Season, why: string) {
  const got = seasonOn(new Date(iso));
  check(`${iso} is ${want} (${why})`, got === want, `got ${got}`);
}

console.log("seasonOn: months");
expectSeason("2027-01-01T17:00:00Z", "winter", "January");
expectSeason("2027-02-28T17:00:00Z", "winter", "last day of February");
expectSeason("2028-02-29T17:00:00Z", "winter", "leap day");
expectSeason("2027-03-01T17:00:00Z", "spring", "first day of March");
expectSeason("2027-05-31T16:00:00Z", "spring", "last day of May");
expectSeason("2027-06-01T16:00:00Z", "summer", "first day of June");
expectSeason("2027-08-31T16:00:00Z", "summer", "last day of August");
expectSeason("2027-09-01T16:00:00Z", "autumn", "first day of September");
expectSeason("2027-11-30T17:00:00Z", "autumn", "last day of November");
expectSeason("2027-12-01T17:00:00Z", "winter", "first day of December");
expectSeason("2027-12-31T17:00:00Z", "winter", "last day of the year");

console.log("seasonOn: midnight in Maine, not in UTC");
// EST (UTC-5) in winter, EDT (UTC-4) in summer.
expectSeason("2027-03-01T04:59:59Z", "winter", "still Feb 28, 23:59 EST");
expectSeason("2027-03-01T05:00:00Z", "spring", "Mar 1, 00:00 EST");
expectSeason("2027-09-01T03:59:59Z", "summer", "still Aug 31, 23:59 EDT");
expectSeason("2027-09-01T04:00:00Z", "autumn", "Sep 1, 00:00 EDT");
expectSeason("2027-12-01T04:59:59Z", "autumn", "still Nov 30, 23:59 EST");
expectSeason("2027-12-01T05:00:00Z", "winter", "Dec 1, 00:00 EST");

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
