/**
 * Tests for the post ordering in posts.ts.
 *
 * postsByDate drives the home page list and the RSS feed. Array.prototype.sort
 * only promises a defined order when the comparator is consistent: it must
 * return 0 for equal keys and the opposite sign when the arguments swap.
 * Otherwise the order of two posts with the same date is up to the engine.
 *
 * Same approach as the other tests here: no framework, run by tsx.
 *
 *   npm run test:posts
 */

import { compareByDateDesc, type Post } from "./posts";

let failed = 0;

function check(what: string, ok: boolean, detail = "") {
  if (ok) {
    console.log(`  ok   ${what}`);
  } else {
    failed++;
    console.log(`  FAIL ${what}${detail ? `: ${detail}` : ""}`);
  }
}

const post = (slug: string, date: string): Post => ({ slug, title: slug, date, summary: "" });

const older = post("older", "2026-01-02");
const newer = post("newer", "2026-03-04");
const sameA = post("same-a", "2026-02-01");
const sameB = post("same-b", "2026-02-01");

console.log("comparator");
check("newer sorts before older", compareByDateDesc(newer, older) < 0, String(compareByDateDesc(newer, older)));
check("older sorts after newer", compareByDateDesc(older, newer) > 0, String(compareByDateDesc(older, newer)));
check("same date compares equal", compareByDateDesc(sameA, sameB) === 0, String(compareByDateDesc(sameA, sameB)));
check(
  "swapping the arguments flips the sign",
  [
    [newer, older],
    [sameA, sameB],
    [older, sameA],
  ].every(([a, b]) => Math.sign(compareByDateDesc(a, b)) === -Math.sign(compareByDateDesc(b, a))),
);

console.log("order");
/* Equal dates keep the order they have in posts.ts (sort is stable when the
   comparator returns 0), so the author decides same-day order. */
const sorted = [older, sameA, sameB, newer].sort(compareByDateDesc).map((p) => p.slug);
const expected = ["newer", "same-a", "same-b", "older"];
check("newest first, same-day posts in posts.ts order", sorted.join() === expected.join(), `got ${sorted.join(", ")}`);
const sortedRev = [sameB, sameA].sort(compareByDateDesc).map((p) => p.slug);
check("same-day order follows the array, not the slug", sortedRev.join() === "same-b,same-a", `got ${sortedRev.join(", ")}`);

if (failed) {
  console.log(`\nposts tests: ${failed} FAILED`);
  process.exit(1);
}
console.log("\nposts tests: all passed");
