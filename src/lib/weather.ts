/* Seasonal weather, drawn on a canvas behind the page: snow in winter, cherry
   blossom petals in spring, fireflies in summer, falling leaves in autumn.

   The weather stays in the side margins, out from behind text and images.
   --text-tertiary is 4.55:1 against --bg, just above the 4.5:1 floor for
   small text, and a snowflake at 1% opacity behind it computes to 4.48:1.
   Every frame therefore fades the weather out over FEATHER px toward each
   block of content, then clears the blocks themselves to the device pixel. A
   block is any visible element child of <body>, so new page furniture is
   covered without being listed here. Content positioned outside its block's
   box (absolute or fixed overflow) is not covered. Where the margins beside
   <main> are narrower than MIN_MARGIN (phones, small tablets) nothing is drawn
   and no frame is scheduled.

   This module only draws. Whether it runs at all (reduced motion, increased
   contrast, forced colours) is decided by SeasonalBackdrop.tsx, which loads it
   once the page is idle. */

import type { Season } from "./seasons";

export type Rect = { left: number; top: number; right: number; bottom: number };
export type Strip = { left: number; right: number };
export type Rng = () => number;

/* How far from content the weather fades to nothing, in CSS px. */
export const FEATHER = 56;
/* Narrower side margins get no weather. */
export const MIN_MARGIN = 120;
/* Capped at 2x: past that, more pixels to fill for shapes this soft. */
const MAX_DPR = 2;
/* The longest step one frame may take, so the first frame after a pause (a
   background tab) does not jump. */
const MAX_STEP_S = 0.05;

/* ---------------------------------------------------------------------------
   Geometry. Pure, and tested in weather.test.ts.
   ------------------------------------------------------------------------ */

/* The free strips left and right of the content column, or none when either
   is narrower than MIN_MARGIN. */
export function marginStrips(width: number, column: Strip): Strip[] {
  if (column.left < MIN_MARGIN || width - column.right < MIN_MARGIN) return [];
  return [
    { left: 0, right: column.left },
    { left: column.right, right: width },
  ];
}

/* A horizontal position inside one of the strips, uniform over their total
   width, edges included: at the largest draw below 1, rounding can land
   exactly on a strip's right edge. `rng` returns values in [0, 1). */
export function pickX(strips: readonly Strip[], rng: Rng): number {
  const total = strips.reduce((sum, s) => sum + (s.right - s.left), 0);
  let u = rng() * total;
  for (const s of strips) {
    const w = s.right - s.left;
    if (u < w) return s.left + u;
    u -= w;
  }
  const last = strips[strips.length - 1];
  return last ? last.right : 0;
}

/* True once a particle can no longer be seen in the margins: past either side
   of the screen by more than twice its size, or wholly inside the content
   column. One straddling the column edge is still in play. */
export function outOfPlay(p: { x: number; size: number }, width: number, column: Strip): boolean {
  const pad = p.size * 2;
  if (p.x < -pad || p.x > width + pad) return true;
  return p.x - p.size > column.left && p.x + p.size < column.right;
}

/* `density` is particles per 100,000 px² of margin, at most `max`. */
export function particleCount(density: number, max: number, strips: readonly Strip[], height: number): number {
  const area = strips.reduce((sum, s) => sum + (s.right - s.left), 0) * height;
  return Math.min(max, Math.round((density * area) / 100_000));
}

/* `value` folded into [lo, hi), however far outside it is. */
export function wrapInto(value: number, lo: number, hi: number): number {
  const span = hi - lo;
  return ((((value - lo) % span) + span) % span) + lo;
}

/* A CSS-pixel rectangle in device pixels at `scale`, grown outward to whole
   pixels, so clearing it leaves no partly covered pixel at its edge. */
export function roundOut(r: Rect, scale: number): Rect {
  return {
    left: Math.floor(r.left * scale),
    top: Math.floor(r.top * scale),
    right: Math.ceil(r.right * scale),
    bottom: Math.ceil(r.bottom * scale),
  };
}

/* ---------------------------------------------------------------------------
   The four looks.
   ------------------------------------------------------------------------ */

type Particle = {
  x: number;
  y: number;
  size: number; // CSS px across
  depth: number; // 0 far to 1 near: speed, size, opacity and scroll parallax
  fall: number; // px/s, negative rises
  drift: number; // px/s sideways
  sway: number; // px/s, peak of the side-to-side swing
  swayRate: number; // rad/s
  phase: number;
  rot: number;
  spin: number; // rad/s
  flip: number; // turning over, as a phase
  flipRate: number; // rad/s; 0 never turns
  alpha: number;
  sprite: number;
};

type Look = {
  density: number;
  max: number;
  /* Sets everything but position. */
  init: (p: Particle, rng: Rng, sprites: number) => void;
  /* Sideways air movement at time t, px/s at full depth. */
  wind: (t: number) => number;
  sprites: (px: number) => HTMLCanvasElement[];
  /* Tumbles and turns over while falling, rather than drifting flat. */
  tumbles: boolean;
  /* Wanders and flashes instead of falling: dark most of the time, then a
     slow glow and fade, as a firefly does. */
  blinks: boolean;
};

const range = (rng: Rng, lo: number, hi: number) => lo + rng() * (hi - lo);

function sprite(px: number, draw: (ctx: CanvasRenderingContext2D) => void): HTMLCanvasElement {
  const c = document.createElement("canvas");
  c.width = c.height = px;
  const ctx = c.getContext("2d");
  if (ctx) {
    /* Shapes are drawn in a -1..1 box. */
    ctx.setTransform(px / 2, 0, 0, px / 2, px / 2, px / 2);
    draw(ctx);
  }
  return c;
}

/* A firefly's light: a small bright core in a wide, faint halo. */
function firefly(ctx: CanvasRenderingContext2D) {
  const g = ctx.createRadialGradient(0, 0, 0, 0, 0, 1);
  g.addColorStop(0, "rgba(246,250,196,1)");
  g.addColorStop(0.12, "rgba(226,242,140,0.95)");
  g.addColorStop(0.3, `rgba(${FIREFLY},0.32)`);
  g.addColorStop(1, `rgba(${FIREFLY},0)`);
  ctx.fillStyle = g;
  ctx.fillRect(-1, -1, 2, 2);
}

/* A soft round point: full strength in the middle, gone at the rim. */
function softDot(rgb: string) {
  return (ctx: CanvasRenderingContext2D) => {
    const g = ctx.createRadialGradient(0, 0, 0, 0, 0, 1);
    g.addColorStop(0, `rgba(${rgb},1)`);
    g.addColorStop(0.45, `rgba(${rgb},0.75)`);
    g.addColorStop(1, `rgba(${rgb},0)`);
    ctx.fillStyle = g;
    ctx.fillRect(-1, -1, 2, 2);
  };
}

/* Light from the upper left across a filled shape, and darker veins from
   `base` to each point in `veins`, so a leaf or petal reads as a thing with a
   surface rather than a flat cutout. Veins stay inside the outline. */
type Point = readonly [number, number];

function shade(ctx: CanvasRenderingContext2D, outline: () => void, color: string, base?: Point, veins: readonly Point[] = []) {
  outline();
  ctx.fillStyle = color;
  ctx.fill();
  ctx.save();
  outline();
  ctx.clip();
  const light = ctx.createLinearGradient(-0.9, -0.9, 0.8, 0.9);
  light.addColorStop(0, "rgba(255,255,255,0.22)");
  light.addColorStop(0.55, "rgba(255,255,255,0)");
  light.addColorStop(1, "rgba(0,0,0,0.18)");
  ctx.fillStyle = light;
  ctx.fillRect(-1, -1, 2, 2);
  if (base) {
    ctx.beginPath();
    for (const [x, y] of veins) {
      ctx.moveTo(base[0], base[1]);
      ctx.lineTo(x, y);
    }
    ctx.strokeStyle = "rgba(40,10,0,0.3)";
    ctx.lineWidth = 0.045;
    ctx.stroke();
  }
  ctx.restore();
}

/* A maple leaf: five lobes (a tall top lobe, two broad upper ones, two small
   lower ones) with rounded sinuses and a few teeth. One half is listed, top
   tip to stem, and mirrored. */
const MAPLE_HALF: ReadonlyArray<readonly [number, number]> = [
  [0, -0.96], [0.09, -0.78], [0.21, -0.83], [0.19, -0.6], [0.15, -0.42],
  [0.2, -0.3], [0.42, -0.43], [0.5, -0.6], [0.59, -0.45], [0.88, -0.56],
  [0.75, -0.31], [0.9, -0.18], [0.67, -0.06], [0.5, 0.04], [0.43, 0.11],
  [0.58, 0.28], [0.61, 0.43], [0.42, 0.35], [0.27, 0.43], [0.08, 0.3], [0.03, 0.36],
];

function maplePath(ctx: CanvasRenderingContext2D) {
  const lift = 0.2;
  ctx.beginPath();
  MAPLE_HALF.forEach(([x, y], i) => (i ? ctx.lineTo(x, y + lift) : ctx.moveTo(x, y + lift)));
  for (let i = MAPLE_HALF.length - 1; i >= 1; i--) {
    const [x, y] = MAPLE_HALF[i]!;
    ctx.lineTo(-x, y + lift);
  }
  ctx.closePath();
}

/* A plain oval leaf with a pointed tip, as on a birch or beech. */
function ovalLeafPath(ctx: CanvasRenderingContext2D) {
  ctx.beginPath();
  ctx.moveTo(0, -0.95);
  ctx.bezierCurveTo(0.55, -0.6, 0.55, 0.45, 0, 0.78);
  ctx.bezierCurveTo(-0.55, 0.45, -0.55, -0.6, 0, -0.95);
  ctx.closePath();
}

/* A cherry blossom petal: narrow at the base, round at the top, with the
   small notch at its tip. */
function petalPath(ctx: CanvasRenderingContext2D) {
  ctx.beginPath();
  ctx.moveTo(0, 0.95);
  ctx.bezierCurveTo(-0.62, 0.55, -0.82, -0.62, -0.22, -0.88);
  ctx.lineTo(0, -0.74);
  ctx.lineTo(0.22, -0.88);
  ctx.bezierCurveTo(0.82, -0.62, 0.62, 0.55, 0, 0.95);
  ctx.closePath();
}

function stem(ctx: CanvasRenderingContext2D) {
  ctx.beginPath();
  ctx.moveTo(0, 0.5);
  ctx.lineTo(0.03, 0.98);
  ctx.strokeStyle = "rgba(60,25,10,0.7)";
  ctx.lineWidth = 0.06;
  ctx.lineCap = "round";
  ctx.stroke();
}

/* Maine in October: maple crimson and scarlet, oak rust, birch amber. Kept a
   little below full saturation so they sit in the dark palette. */
const FOLIAGE = ["#B8322B", "#CF4A26", "#A8401F", "#D98A2B", "#C4642A"];
/* Pale pinks, from almost white to the deeper pink near a petal's base. */
const BLOSSOM = ["#F6D3DA", "#F0B9C6", "#EAA6B7"];
/* The page's own warm off-white (--text-primary), so snow belongs to the palette. */
const SNOW = "236,232,225";
/* Yellow-green, the colour a firefly's light actually is, and close kin to
   the page's own green accent. */
const FIREFLY = "206,230,110";

const LOOKS: Record<Season, Look> = {
  winter: {
    density: 6.5,
    max: 110,
    tumbles: false,
    blinks: false,
    wind: (t) => 5 * Math.sin(t * 0.11) + 3 * Math.sin(t * 0.27 + 1.3),
    sprites: (px) => [sprite(px, softDot(SNOW))],
    init(p, rng) {
      /* Three loose layers, so near flakes pass in front of far ones. */
      p.depth = [0.12, 0.5, 0.9][Math.floor(rng() * 3)]! + range(rng, -0.08, 0.08);
      p.size = 2 + p.depth * 4.2;
      p.fall = 13 + p.depth * 34 + range(rng, 0, 6);
      p.drift = 0;
      p.sway = range(rng, 5, 14);
      p.swayRate = range(rng, 0.5, 1.4);
      p.alpha = 0.22 + p.depth * 0.5;
    },
  },
  spring: {
    density: 2.4,
    max: 36,
    tumbles: true,
    blinks: false,
    wind: (t) => 12 * Math.sin(t * 0.07) + 6 * Math.sin(t * 0.19 + 1),
    sprites: (px) => BLOSSOM.map((c) => sprite(px, (ctx) => shade(ctx, () => petalPath(ctx), c))),
    init(p, rng, n) {
      p.depth = range(rng, 0.3, 1);
      p.size = 8 + p.depth * 6;
      p.fall = 11 + p.depth * 16;
      p.drift = range(rng, -4, 4);
      p.sway = range(rng, 10, 24);
      p.swayRate = range(rng, 1, 2.2);
      p.spin = range(rng, -1.2, 1.2);
      p.flipRate = range(rng, 1.2, 3.2);
      p.alpha = 0.5 + p.depth * 0.35;
      p.sprite = Math.floor(rng() * n);
    },
  },
  summer: {
    density: 2.2,
    max: 30,
    tumbles: false,
    blinks: true,
    wind: (t) => 2 * Math.sin(t * 0.05),
    sprites: (px) => [sprite(px, firefly)],
    init(p, rng) {
      p.depth = range(rng, 0.3, 1);
      p.size = 12 + p.depth * 12;
      /* Hovering, with a slight lean: up or down, never a steady fall. */
      p.fall = range(rng, -5, 4);
      p.drift = range(rng, -4, 4);
      p.sway = range(rng, 8, 16);
      p.swayRate = range(rng, 0.25, 0.6);
      /* One flash every 5 to 12 seconds. */
      p.flipRate = range(rng, 0.5, 1.25);
      p.alpha = 0.55 + p.depth * 0.45;
    },
  },
  autumn: {
    density: 1.5,
    max: 22,
    tumbles: true,
    blinks: false,
    wind: (t) => 10 * Math.sin(t * 0.09) + 5 * Math.sin(t * 0.23 + 2),
    sprites: (px) => [
      ...FOLIAGE.map((c) =>
        sprite(px, (ctx) => {
          stem(ctx);
          shade(ctx, () => maplePath(ctx), c, [0, 0.52], [[0, -0.76], [0.8, -0.34], [-0.8, -0.34], [0.55, 0.6], [-0.55, 0.6]]);
        }),
      ),
      ...FOLIAGE.slice(2).map((c) =>
        sprite(px, (ctx) => {
          stem(ctx);
          shade(ctx, () => ovalLeafPath(ctx), c, [0, 0.78], [[0, -0.9]]);
        }),
      ),
    ],
    init(p, rng, n) {
      p.depth = range(rng, 0.35, 1);
      p.size = 16 + p.depth * 10;
      p.fall = 17 + p.depth * 22;
      p.drift = range(rng, -3, 3);
      p.sway = range(rng, 18, 40);
      p.swayRate = range(rng, 0.6, 1.2);
      p.spin = range(rng, -0.6, 0.6);
      p.flipRate = range(rng, 0.8, 2.4);
      p.alpha = 0.62 + p.depth * 0.3;
      p.sprite = Math.floor(rng() * n);
    },
  },
};

/* ---------------------------------------------------------------------------
   The loop.
   ------------------------------------------------------------------------ */

/* Fade-out ramp for the edge of a block: how much of the weather to remove at
   0, 1/4, 1/2, 3/4 and all of FEATHER away (a smoothstep, sampled). */
const RAMP: ReadonlyArray<[number, number]> = [
  [0, 1],
  [0.25, 0.84],
  [0.5, 0.5],
  [0.75, 0.16],
  [1, 0],
];

function ramp(g: CanvasGradient) {
  for (const [at, a] of RAMP) g.addColorStop(at, `rgba(0,0,0,${a})`);
  return g;
}

/* Removes the weather over each block and fades it out around it: a solid
   core, a linear ramp along each side, a radial one at each corner. Drawn with
   destination-out, so overlapping ramps multiply rather than add. */
function fadeAround(ctx: CanvasRenderingContext2D, blocks: readonly Rect[], f: number) {
  ctx.globalCompositeOperation = "destination-out";
  ctx.globalAlpha = 1;
  for (const b of blocks) {
    const w = b.right - b.left;
    const h = b.bottom - b.top;
    ctx.fillStyle = "#000";
    ctx.fillRect(b.left, b.top, w, h);
    ctx.fillStyle = ramp(ctx.createLinearGradient(b.left, 0, b.left - f, 0));
    ctx.fillRect(b.left - f, b.top, f, h);
    ctx.fillStyle = ramp(ctx.createLinearGradient(b.right, 0, b.right + f, 0));
    ctx.fillRect(b.right, b.top, f, h);
    ctx.fillStyle = ramp(ctx.createLinearGradient(0, b.top, 0, b.top - f));
    ctx.fillRect(b.left, b.top - f, w, f);
    ctx.fillStyle = ramp(ctx.createLinearGradient(0, b.bottom, 0, b.bottom + f));
    ctx.fillRect(b.left, b.bottom, w, f);
    for (const [cx, cy, sx, sy] of [
      [b.left, b.top, -1, -1],
      [b.right, b.top, 1, -1],
      [b.left, b.bottom, -1, 1],
      [b.right, b.bottom, 1, 1],
    ] as const) {
      ctx.fillStyle = ramp(ctx.createRadialGradient(cx, cy, 0, cx, cy, f));
      ctx.fillRect(Math.min(cx, cx + sx * f), Math.min(cy, cy + sy * f), f, f);
    }
  }
  ctx.globalCompositeOperation = "source-over";
}

/* Every visible element child of <body> except the canvas. */
function contentBlocks(canvas: HTMLCanvasElement): Rect[] {
  const out: Rect[] = [];
  for (const el of document.body.children) {
    if (el === canvas) continue;
    const r = el.getBoundingClientRect();
    if (r.width > 0 && r.height > 0) out.push({ left: r.left, top: r.top, right: r.right, bottom: r.bottom });
  }
  return out;
}

export type Weather = { stop: () => void };

export function startWeather(canvas: HTMLCanvasElement, season: Season, rng: Rng = Math.random): Weather {
  const ctx = canvas.getContext("2d");
  if (!ctx) return { stop: () => {} };
  const look = LOOKS[season];

  let dpr = 1;
  let width = 0;
  let height = 0;
  let column: Strip = { left: 0, right: 0 };
  let strips: Strip[] = [];
  let sprites: HTMLCanvasElement[] = [];
  let spriteDpr = 0;
  const particles: Particle[] = [];
  let frame = 0;
  let last = 0;
  let t = 0;
  let lastScroll = window.scrollY;

  const blank = (): Particle => ({
    x: 0, y: 0, size: 0, depth: 0, fall: 0, drift: 0, sway: 0, swayRate: 0,
    phase: rng() * Math.PI * 2, rot: rng() * Math.PI * 2, spin: 0,
    flip: rng() * Math.PI * 2, flipRate: 0, alpha: 0, sprite: 0,
  });

  /* A particle enters at the edge it moves away from: the top for falling
     weather, the bottom for rising motes. `anywhere` scatters the first ones
     over the whole height, so the weather is already under way when it fades
     in rather than arriving as one line. */
  const place = (p: Particle, anywhere: boolean) => {
    look.init(p, rng, sprites.length);
    p.x = pickX(strips, rng);
    const pad = p.size * 2;
    p.y = anywhere ? rng() * height : p.fall >= 0 ? -pad - rng() * 60 : height + pad + rng() * 60;
  };

  const measure = () => {
    dpr = Math.min(window.devicePixelRatio || 1, MAX_DPR);
    width = canvas.clientWidth;
    height = canvas.clientHeight;
    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(height * dpr);
    const main = document.querySelector("main")?.getBoundingClientRect();
    column = main ? { left: main.left, right: main.right } : { left: 0, right: width };
    strips = marginStrips(width, column);
    if (spriteDpr !== dpr) {
      /* About twice the largest leaf (26px), so scaling down stays smooth. */
      sprites = look.sprites(Math.ceil(56 * dpr));
      spriteDpr = dpr;
    }
    const want = particleCount(look.density, look.max, strips, height);
    particles.length = Math.min(particles.length, want);
    /* A resize keeps every particle still in play where it is, so dragging
       the window edge does not reshuffle the weather. */
    for (const p of particles) if (outOfPlay(p, width, column)) place(p, true);
    while (particles.length < want) {
      const p = blank();
      place(p, true);
      particles.push(p);
    }
  };

  const draw = (dt: number) => {
    const wind = look.wind(t);
    const scrolled = window.scrollY - lastScroll;
    lastScroll = window.scrollY;

    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    for (const p of particles) {
      p.phase += p.swayRate * dt;
      p.flip += p.flipRate * dt;
      p.rot += p.spin * dt;
      p.x += (p.drift + wind * (0.35 + 0.65 * p.depth) + Math.cos(p.phase) * p.sway) * dt;
      /* Fireflies bob up and down as they wander. Scrolling moves the page
         under the weather: near particles follow it a little, far ones
         barely, which gives the margins some depth. */
      const bob = look.blinks ? Math.sin(p.phase * 0.7 + p.rot) * p.sway * 0.6 : 0;
      p.y += (p.fall + bob) * dt - scrolled * 0.25 * p.depth;
      const pad = p.size * 2;
      if (outOfPlay(p, width, column)) {
        place(p, false);
        continue;
      }
      /* Off the top or the bottom (by falling, rising or a long scroll), it
         comes back in at the other edge, somewhere new in the margins. */
      if (p.y < -pad || p.y > height + pad) {
        p.y = wrapInto(p.y, -pad, height + pad);
        p.x = pickX(strips, rng);
        continue;
      }

      let sx = 1;
      let angle = p.rot;
      if (look.tumbles) {
        /* Turning over shows as a narrowing; the leaf also leans into its swing. */
        sx = 0.3 + 0.7 * Math.abs(Math.cos(p.flip));
        angle += Math.sin(p.phase) * 0.5;
      }
      /* sin^4 over half a cycle, nothing over the other half: dark for most of
         each period, one soft flash. */
      ctx.globalAlpha = look.blinks ? p.alpha * Math.max(0, Math.sin(p.flip)) ** 4 : p.alpha;
      if (ctx.globalAlpha < 0.004) continue;
      const cos = Math.cos(angle);
      const sin = Math.sin(angle);
      ctx.setTransform(dpr * cos * sx, dpr * sin * sx, -dpr * sin, dpr * cos, dpr * p.x, dpr * p.y);
      const img = sprites[p.sprite] ?? sprites[0];
      if (img) ctx.drawImage(img, -p.size / 2, -p.size / 2, p.size, p.size);
    }
    ctx.globalAlpha = 1;

    const blocks = contentBlocks(canvas);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    fadeAround(ctx, blocks, FEATHER);
    /* The ramps above already remove everything inside a block, but only to
       within antialiasing at fractional edges. This makes it exact. */
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    for (const b of blocks) {
      const d = roundOut(b, dpr);
      ctx.clearRect(d.left, d.top, d.right - d.left, d.bottom - d.top);
    }
  };

  const tick = (now: number) => {
    const dt = last ? Math.min((now - last) / 1000, MAX_STEP_S) : 0;
    last = now;
    t += dt;
    draw(dt);
    if (!canvas.hasAttribute("data-running")) canvas.setAttribute("data-running", "");
    frame = requestAnimationFrame(tick);
  };

  const run = () => {
    if (frame || !strips.length || document.hidden) return;
    last = 0;
    lastScroll = window.scrollY;
    frame = requestAnimationFrame(tick);
  };

  const halt = () => {
    cancelAnimationFrame(frame);
    frame = 0;
  };

  const onResize = () => {
    halt();
    measure();
    if (!strips.length) {
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      canvas.removeAttribute("data-running");
    }
    run();
  };

  const onVisibility = () => (document.hidden ? halt() : run());

  window.addEventListener("resize", onResize);
  document.addEventListener("visibilitychange", onVisibility);
  measure();
  run();

  return {
    stop() {
      halt();
      window.removeEventListener("resize", onResize);
      document.removeEventListener("visibilitychange", onVisibility);
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      canvas.removeAttribute("data-running");
    },
  };
}
