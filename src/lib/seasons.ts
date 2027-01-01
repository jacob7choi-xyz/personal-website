/* The season the backdrop shows. It follows the calendar where Jacob lives, in
   Maine, rather than the visitor's own clock: the weather is a window onto one
   place, so a visitor in Sydney in July sees Maine's summer, not their winter.

   Meteorological seasons, whole months: winter is December to February,
   spring March to May, summer June to August, autumn September to November. */

export const SEASONS = ["winter", "spring", "summer", "autumn"] as const;
export type Season = (typeof SEASONS)[number];

export const SEASON_TIME_ZONE = "America/New_York";

/* Index 0 is January. */
const BY_MONTH: readonly Season[] = [
  "winter", "winter",
  "spring", "spring", "spring",
  "summer", "summer", "summer",
  "autumn", "autumn", "autumn",
  "winter",
];

const MONTH_IN_MAINE = new Intl.DateTimeFormat("en-US", { timeZone: SEASON_TIME_ZONE, month: "numeric" });

export function seasonOn(date: Date): Season {
  const month = Number(MONTH_IN_MAINE.format(date));
  const season = BY_MONTH[month - 1];
  if (!season) throw new RangeError(`no season for month ${JSON.stringify(month)}`);
  return season;
}

/* Accepts exactly one of the four names, nothing else (no case folding, no
   trimming, no inherited keys). */
export function parseSeason(value: string | null | undefined): Season | null {
  return SEASONS.find((s) => s === value) ?? null;
}
