"use client";

import { useEffect, useRef } from "react";
import { parseSeason, seasonOn, type Season } from "@/lib/seasons";

/* Weather for the season in Maine, in the margins behind every page: snow,
   cherry blossom, fireflies or falling leaves. Rendered by layout.tsx.

   The server renders an empty canvas and nothing else, so the server HTML and
   the first client render are identical; the season depends on the visitor's
   clock, which the server cannot know. Everything else happens in the effect,
   on the canvas itself, with no React state.

   It stays off for visitors who ask for reduced motion, increased contrast or
   forced colours, and turns off if they change that setting while the page is
   open. The drawing code (src/lib/weather.ts) is a separate chunk, fetched
   only once the browser is idle, so it never competes with the page's own
   first paint. Print hides the canvas (globals.css). */

const QUIET = "(prefers-reduced-motion: reduce), (prefers-contrast: more), (forced-colors: active)";

/* `next dev` only: ?season=winter|spring|summer|autumn previews a season. The
   condition is a build-time constant, so production bundles leave this out. */
function chosenSeason(): Season {
  if (process.env.NODE_ENV === "development") {
    const preview = parseSeason(new URLSearchParams(window.location.search).get("season"));
    if (preview) return preview;
  }
  return seasonOn(new Date());
}

/* requestIdleCallback where the browser has it, a fixed delay where it does
   not. Returns the cancel function. */
function whenIdle(run: () => void): () => void {
  if (typeof window.requestIdleCallback === "function") {
    const id = window.requestIdleCallback(run, { timeout: 3000 });
    return () => window.cancelIdleCallback(id);
  }
  const id = window.setTimeout(run, 1500);
  return () => window.clearTimeout(id);
}

export default function SeasonalBackdrop() {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    const season = chosenSeason();
    canvas.dataset.season = season;
    const quiet = window.matchMedia(QUIET);
    let weather: { stop: () => void } | null = null;
    let mounted = true;

    const start = () => {
      if (weather || quiet.matches) return;
      import("@/lib/weather")
        .then(({ startWeather }) => {
          if (mounted && !weather && !quiet.matches) weather = startWeather(canvas, season);
        })
        /* The chunk did not load (offline, a deploy in between). The backdrop
           is decoration, so the page goes on without it: nothing is drawn and
           nothing is left half started. */
        .catch(() => {});
    };
    const stop = () => {
      weather?.stop();
      weather = null;
    };
    const onQuietChange = () => (quiet.matches ? stop() : start());

    quiet.addEventListener("change", onQuietChange);
    const cancelIdle = whenIdle(start);
    return () => {
      mounted = false;
      cancelIdle();
      quiet.removeEventListener("change", onQuietChange);
      stop();
    };
  }, []);

  return <canvas ref={ref} className="seasonal-backdrop" aria-hidden="true" />;
}
