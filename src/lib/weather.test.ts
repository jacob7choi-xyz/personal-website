/**
 * Tests for the geometry the seasonal backdrop relies on to keep weather out
 * from behind text: where the margins are, where particles may start, how many
 * there are, and how a block is rounded to whole device pixels before it is
 * cleared. The drawing itself is checked in a real browser
 * by scripts/check-render.mjs, which reads the canvas pixels.
 *
 * Same approach as the other tests here: no framework, run by tsx.
 *
 *   npm run test:backdrop
 */

import { marginStrips, MIN_MARGIN, outOfPlay, particleCount, pickX, roundOut, wrapInto, type Rect } from "./weather";

let failed = 0;

function check(what: string, ok: boolean, detail = "") {
  if (ok) {
    console.log(`  ok   ${what}`);
  } else {
    failed++;
    console.log(`  FAIL ${what}${detail ? `: ${detail}` : ""}`);
  }
}

/* Deterministic, so a failure reproduces: a 32-bit LCG, values in [0, 1). */
function seeded(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s / 2 ** 32;
  };
}

console.log("marginStrips");
const at1440 = marginStrips(1440, { left: 336, right: 1104 });
check(
  "1440px with a 768px column: a strip each side",
  JSON.stringify(at1440) === JSON.stringify([{ left: 0, right: 336 }, { left: 1104, right: 1440 }]),
  JSON.stringify(at1440),
);
check("exactly MIN_MARGIN each side still runs", marginStrips(768 + 2 * MIN_MARGIN, { left: MIN_MARGIN, right: 768 + MIN_MARGIN }).length === 2);
check("one pixel under MIN_MARGIN does not", marginStrips(768 + 2 * MIN_MARGIN - 2, { left: MIN_MARGIN - 1, right: 768 + MIN_MARGIN - 1 }).length === 0);
check("a phone, where the column is the whole width, gets none", marginStrips(390, { left: 0, right: 390 }).length === 0);
check("one wide margin and one narrow one gets none", marginStrips(1440, { left: 600, right: 1400 }).length === 0);

console.log("pickX");
{
  const rng = seeded(7);
  const xs = Array.from({ length: 20000 }, () => pickX(at1440, rng));
  const outside = xs.filter((x) => !at1440.some((s) => x >= s.left && x <= s.right));
  check("every start lies in a margin (20,000 draws)", outside.length === 0, `${outside.length} outside, first ${outside[0]}`);
  const left = xs.filter((x) => x <= 336).length / xs.length;
  check("equal margins get about half each", Math.abs(left - 0.5) < 0.02, left.toFixed(3));
  /* The largest double below 1. At 1008px with a 120px margin it rounds to
     exactly the right edge, which is allowed. */
  const largest = () => 1 - Number.EPSILON / 2;
  const edge = pickX(at1440, largest);
  check("the largest draw stays inside the last strip", edge <= 1440 && edge >= 1104, String(edge));
  const narrow = marginStrips(1008, { left: 120, right: 888 });
  const atEdge = pickX(narrow, largest);
  check("rounding at the largest draw stops at the right edge", atEdge <= 1008 && atEdge >= 888, String(atEdge));
}

console.log("outOfPlay");
{
  const column = { left: 336, right: 1104 };
  const at = (x: number, size = 10) => outOfPlay({ x, size }, 1440, column);
  check("in the left margin, in play", !at(200));
  check("in the right margin, in play", !at(1300));
  check("straddling the left column edge, in play", !at(336));
  check("straddling the right column edge, in play", !at(1100));
  check("wholly inside the column, out", at(720));
  check("just inside the column by more than its size, out", at(347));
  check("within its size of the column edge, in play", !at(345));
  check("off the left side by up to twice its size, in play", !at(-20));
  check("off the left side by more, out", at(-21));
  check("off the right side by up to twice its size, in play", !at(1460));
  check("off the right side by more, out", at(1461));
  check("a narrower window puts the old right margin off screen", outOfPlay({ x: 1300, size: 10 }, 1100, { left: 166, right: 934 }));
  check("a wider window can bring the column over a flake", outOfPlay({ x: 1150, size: 10 }, 1920, { left: 576, right: 1344 }));
}

console.log("particleCount");
check("no margins, no particles", particleCount(10, 50, [], 900) === 0);
check("scales with margin area", particleCount(5, 500, at1440, 900) === Math.round((5 * 2 * 336 * 900) / 100_000));
check("stops at the cap", particleCount(5, 12, at1440, 900) === 12);

console.log("wrapInto");
/* A particle that leaves the top or bottom comes back in at the other edge.
   A long scroll can move one far past either edge in a single frame, which a
   single add or subtract of the span would not bring back. */
check("inside is unchanged", wrapInto(250, -20, 920) === 250);
check("the low edge is inside", wrapInto(-20, -20, 920) === -20);
check("the high edge folds to the low one", wrapInto(920, -20, 920) === -20, String(wrapInto(920, -20, 920)));
check("just past the bottom comes back at the top", wrapInto(925, -20, 920) === -15, String(wrapInto(925, -20, 920)));
check("just past the top comes back at the bottom", wrapInto(-25, -20, 920) === 915, String(wrapInto(-25, -20, 920)));
check("far above, after a long scroll, lands inside", (() => { const v = wrapInto(-5000, -20, 920); return v >= -20 && v < 920; })(), String(wrapInto(-5000, -20, 920)));
check("far below lands inside", (() => { const v = wrapInto(12_345, -20, 920); return v >= -20 && v < 920; })(), String(wrapInto(12_345, -20, 920)));

console.log("roundOut");
const frac: Rect = { left: 10.4, top: 20.6, right: 30.2, bottom: 40.5 };
check("grows to whole pixels at scale 1", JSON.stringify(roundOut(frac, 1)) === JSON.stringify({ left: 10, top: 20, right: 31, bottom: 41 }), JSON.stringify(roundOut(frac, 1)));
check(
  "works in device pixels at a fractional scale",
  JSON.stringify(roundOut(frac, 1.5)) === JSON.stringify({ left: 15, top: 30, right: 46, bottom: 61 }),
  JSON.stringify(roundOut(frac, 1.5)),
);
const whole: Rect = { left: 0, top: 0, right: 768, bottom: 900 };
check("a whole-pixel block is unchanged at scale 2", JSON.stringify(roundOut(whole, 2)) === JSON.stringify({ left: 0, top: 0, right: 1536, bottom: 1800 }));

if (failed) {
  console.log(`\n${failed} check(s) failed`);
  process.exit(1);
}
console.log("\nall weather checks passed");
