#!/usr/bin/env node
/**
 * Rendered-visibility check. Fails CLOSED.
 *
 * Why this exists: from 2026-05-30 to 2026-10-15 the site rendered an
 * essentially blank page for visitors with prefers-reduced-motion, and for
 * visitors without JavaScript. The server HTML ships every animated block at
 * opacity 0, and the reduced-motion branch never moved it. The code looked
 * correct and the docs said reduced motion was "honored"; only rendering under
 * the emulated preference showed the problem. This makes that a gate instead of
 * a one-off check.
 *
 * What it does: serves the existing production build (`next start`, bound to
 * 127.0.0.1 only), drives headless Chrome over the DevTools protocol, and for
 * each case asserts that the hero and every section (heading and body) are
 * fully visible, the waveform and footer signature are drawn, the name and
 * every section label sit on one line, nothing overflows horizontally, and the
 * console carries no unexpected errors.
 *
 *   npm run build && npm run check:render
 *
 * Chrome is located via CHROME_PATH or the usual install paths. If none is
 * found the check fails; a skipped check would read as a pass.
 */

import { execFileSync, spawn } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const PORT = Number(process.env.CHECK_RENDER_PORT ?? 3217);
const BASE = `http://127.0.0.1:${PORT}/`;
/* The whole run took 139s locally on 2027-01-01 with the backdrop cases,
   which sample each page for several seconds; 300s left a slow CI runner
   little room. */
const OVERALL_TIMEOUT_MS = 600_000;
/* Generous on purpose: a slow CI runner once took ~12s just for
   `chrome --version`, and a 20s startup budget failed the required check on
   main (2026-10-15) without testing anything. */
const CHROME_START_TIMEOUT_MS = 60_000;

/* Cases chosen to cover the failure that shipped: no-motion paths at both
   breakpoints, plus normal motion so the check also proves the animated path
   still ends visible after the reveals fire. 320px is the narrowest width the
   fluid type was measured at: the name and the longest section label
   ("Honors & Credentials") shrink with the viewport there and should stay on
   one line. "print" emulates print media on an unscrolled page, where blocks
   below the fold are still at their opacity-0 starting state. Before the
   2026-10-17 fix, Chrome's print to PDF of such a page left every section
   after the hero blank. The two short cases are a phone held sideways: wide
   enough for the md layout but only 330 to 370px tall once the browser bar
   is drawn, so the name and the title line under it must fit on the first
   screen. */
const CASES = [
  { motion: "reduce", width: 320 },
  { motion: "reduce", width: 390 },
  { motion: "reduce", width: 1440 },
  { motion: "nojs", width: 390 },
  { motion: "nojs", width: 1440 },
  { motion: "no-preference", width: 1440 },
  { motion: "print", width: 1440 },
  { motion: "reduce", width: 844, height: 330, phone: true },
  { motion: "reduce", width: 932, height: 370, phone: true },
];

/* The side inset the two sideways phone cases emulate: the light strip in a
   screenshot of an iPhone held sideways in Chrome was 177 device pixels wide
   at 3x, so 59px. */
const NOTCH_INSET = 59;

/* Console lines that are expected locally and are not defects. Speed Insights
   loads its script from a path that only exists on Vercel. Matched exactly by
   prefix so an unrelated error cannot hide behind it. */
const EXPECTED_CONSOLE = ["[Vercel Speed Insights] Failed to load script"];

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const children = [];
const profiles = [];

function cleanup() {
  for (const c of children) {
    try {
      c.kill("SIGTERM");
    } catch {}
  }
  for (const p of profiles) {
    try {
      rmSync(p, { recursive: true, force: true });
    } catch {}
  }
}

function fail(message) {
  console.error(`check-render: FAIL\n  ${message}`);
  cleanup();
  process.exit(1);
}

process.on("SIGINT", () => fail("interrupted"));
process.on("SIGTERM", () => fail("terminated"));
setTimeout(() => fail(`timed out after ${OVERALL_TIMEOUT_MS / 1000}s`), OVERALL_TIMEOUT_MS).unref();

function findChrome() {
  const candidates = [
    process.env.CHROME_PATH,
    "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
    "/usr/bin/google-chrome",
    "/usr/bin/google-chrome-stable",
    "/usr/bin/chromium",
    "/usr/bin/chromium-browser",
  ].filter(Boolean);
  return candidates.find((p) => existsSync(p));
}

async function waitFor(url, label) {
  for (let i = 0; i < 100; i++) {
    try {
      const res = await fetch(url);
      if (res.ok) return res;
    } catch {}
    await sleep(200);
  }
  fail(`${label} did not become ready at ${url}`);
}

async function startServer() {
  if (!existsSync(".next/BUILD_ID")) fail("no production build found; run `npm run build` first");
  const server = spawn("node_modules/.bin/next", ["start", "-H", "127.0.0.1", "-p", String(PORT)], {
    stdio: "ignore",
  });
  children.push(server);
  server.on("exit", (code) => {
    if (code !== null && code !== 0) fail(`next start exited with code ${code} (is port ${PORT} free?)`);
  });
  await waitFor(BASE, "next start");
}

/* One Chrome for the whole run; each case gets its own fresh tab. Chrome picks
   a free debugging port itself (--remote-debugging-port=0) and writes it to
   DevToolsActivePort in the profile, so there is no port to collide on. */
async function startChrome(chromePath) {
  const profile = mkdtempSync(join(tmpdir(), "check-render-"));
  profiles.push(profile);
  const chrome = spawn(
    chromePath,
    ["--headless=new", "--remote-debugging-port=0", `--user-data-dir=${profile}`, "--hide-scrollbars", "--disable-gpu", "about:blank"],
    { stdio: ["ignore", "ignore", "pipe"] },
  );
  children.push(chrome);
  let stderrTail = "";
  chrome.stderr.on("data", (d) => {
    stderrTail = (stderrTail + d.toString()).slice(-2000);
  });
  const portFile = join(profile, "DevToolsActivePort");
  const started = Date.now();
  while (Date.now() - started < CHROME_START_TIMEOUT_MS) {
    if (chrome.exitCode !== null) fail(`Chrome exited during startup (code ${chrome.exitCode}). stderr tail:\n${stderrTail}`);
    if (existsSync(portFile)) {
      const port = Number(readFileSync(portFile, "utf8").split("\n")[0]);
      if (Number.isInteger(port) && port > 0) {
        await waitFor(`http://127.0.0.1:${port}/json/version`, "Chrome DevTools endpoint");
        return port;
      }
    }
    await sleep(250);
  }
  fail(`Chrome did not start within ${CHROME_START_TIMEOUT_MS / 1000}s. stderr tail:\n${stderrTail}`);
}

async function openPage(devtoolsPort) {
  const res = await fetch(`http://127.0.0.1:${devtoolsPort}/json/new?about:blank`, { method: "PUT" });
  if (!res.ok) fail(`could not open a tab: HTTP ${res.status}`);
  const target = await res.json();
  const ws = new WebSocket(target.webSocketDebuggerUrl);
  await new Promise((resolve, reject) => {
    ws.addEventListener("open", resolve);
    ws.addEventListener("error", () => reject(new Error("DevTools socket error")));
  });
  let id = 0;
  const pending = new Map();
  const consoleLines = [];
  ws.addEventListener("message", (event) => {
    const msg = JSON.parse(event.data);
    if (msg.id && pending.has(msg.id)) {
      pending.get(msg.id)(msg);
      pending.delete(msg.id);
    } else if (msg.method === "Runtime.consoleAPICalled" && ["error", "warning", "log"].includes(msg.params.type)) {
      consoleLines.push(msg.params.args.map((a) => a.value ?? a.description ?? "").join(" "));
    } else if (msg.method === "Runtime.exceptionThrown") {
      consoleLines.push(`exception: ${msg.params.exceptionDetails.text}`);
    }
  });
  const send = (method, params = {}) =>
    new Promise((resolve) => {
      const n = ++id;
      pending.set(n, resolve);
      ws.send(JSON.stringify({ id: n, method, params }));
    });
  const evaluate = async (expression) => {
    const r = await send("Runtime.evaluate", { expression, awaitPromise: true, returnByValue: true });
    if (r.result?.exceptionDetails) fail(`probe threw: ${r.result.exceptionDetails.text}`);
    return r.result.result.value;
  };
  const close = async () => {
    ws.close();
    await fetch(`http://127.0.0.1:${devtoolsPort}/json/close/${target.id}`).catch(() => {});
  };
  return { send, evaluate, consoleLines, close };
}

/* Content wider than the width under test. Two ways this site can hide it,
   both found 2026-12-05 when a planted 100-character word overflowed a post at
   320px and earlier versions of this check passed:
   - globals.css sets overflow-x: hidden on body, so wide content is clipped (cut
     off for the visitor) instead of widening the document;
   - under mobile emulation the layout viewport grows to fit wide content (the
     word widened it to 961px), so comparing against innerWidth compares the
     page with itself.
   So this compares against W, the width the case asked for, and also flags any
   element whose content is wider than its own box (text spilling out of a
   paragraph does not move the paragraph's edge). Deliberate scroll boxes (a
   code block with overflow-x: auto) and their contents are skipped. */
const OVERFLOW_FN = `(W) => {
  const boxed = (el) => ['auto', 'scroll', 'hidden', 'clip'].includes(getComputedStyle(el).overflowX);
  const inBox = (el) => {
    for (let a = el.parentElement; a && a !== document.body; a = a.parentElement) if (boxed(a)) return true;
    return false;
  };
  const name = (el) => el.tagName.toLowerCase() + (typeof el.className === 'string' && el.className.trim() ? '.' + el.className.trim().split(' ')[0] : '');
  const out = [];
  if (innerWidth > W + 1) out.push('layout viewport widened to ' + innerWidth + 'px');
  for (const el of document.body.querySelectorAll('*')) {
    if (out.length >= 4) break;
    if (boxed(el) || inBox(el)) continue;
    const r = el.getBoundingClientRect();
    if (r.width === 0 || r.height === 0) continue;
    if (r.right > W + 1) out.push(name(el) + ' ends at ' + Math.round(r.right) + 'px');
    else if (el.scrollWidth > el.clientWidth + 1 && el.clientWidth > 0) out.push(name(el) + ' content ' + el.scrollWidth + 'px in a ' + el.clientWidth + 'px box');
  }
  return out;
}`;

/* Runs in the page. Reads computed values, so it measures what a visitor
   actually sees rather than what the markup intends. */
const PROBE = `(() => {
  const opacity = (el) => (el ? Number(getComputedStyle(el).opacity) : -1);
  // The hero is main's own header; the site bar is a separate header outside main.
  const hero = [...document.querySelectorAll('main > header > div')].map(opacity);
  // Every site-bar link must land on an id that exists on this page.
  const navLinks = [...document.querySelectorAll('body > header a[href^="/#"]')];
  const navMissing = navLinks.map((a) => a.getAttribute('href').slice(2)).filter((id) => !document.getElementById(id));
  // Each section is [Reveal(heading), Reveal(body)]; both must end visible.
  const sections = [...document.querySelectorAll('section')].map((s) => Math.min(opacity(s.children[0]), opacity(s.children[1])));
  // Rendered lines of text: height over line height, rounded.
  const lines = (el) => Math.round(el.getBoundingClientRect().height / parseFloat(getComputedStyle(el).lineHeight));
  const wrapped = [document.querySelector('h1'), ...document.querySelectorAll('section h2')]
    .filter((el) => el && lines(el) > 1)
    .map((el) => el.textContent);
  const wave = document.querySelector('svg[viewBox="0 0 1000 70"] path');
  const dash = wave ? getComputedStyle(wave).strokeDasharray : null;
  const dashOffset = wave ? parseFloat(getComputedStyle(wave).strokeDashoffset) : NaN;
  const sigPieces = [...document.querySelectorAll('path[stroke="url(#sigGrad)"]')];
  const sigFill = document.querySelector('rect[fill="url(#sigFeather)"]');
  return {
    sigPieces: sigPieces.length,
    sigDrawn: sigPieces.length > 0 && sigPieces.every((p) => parseFloat(getComputedStyle(p).strokeDashoffset) === 0),
    sigFilled: !!sigFill && getComputedStyle(sigFill).transform === 'none',
    sigInstant: [...sigPieces, sigFill].every((el) => el && getComputedStyle(el).transitionProperty === 'none'),
    hero,
    sections,
    waveOpacity: opacity(wave),
    /* The path has pathLength=1, so a first dash of at least 1 with no offset
       draws all of it, whatever the gap. framer-motion 14 leaves "1px, 1px",
       15 leaves "1px, 0px", and the no-JS end state sets "none". */
    waveDrawn: dash === 'none' || (parseFloat(dash) >= 1 && dashOffset === 0),
    wrapped,
    navLinks: navLinks.length,
    navMissing: [...new Set(navMissing)],
  };
})()`;

/* A real key press, sent through the browser's input pipeline, so default
   actions such as Tab moving focus happen as they would for a visitor. */
async function pressKey(page, key, keyCode) {
  const base = { key, code: key, windowsVirtualKeyCode: keyCode, nativeVirtualKeyCode: keyCode };
  await page.send("Input.dispatchKeyEvent", { type: "rawKeyDown", ...base });
  await page.send("Input.dispatchKeyEvent", { type: "keyUp", ...base });
  await sleep(150);
}

/* Keyboard behaviour of the open phone menu. Each check first proves its own
   setup (the link really had focus, Tab really moved focus out) so a broken
   harness reports itself instead of passing or failing for the wrong reason. */
async function checkMenuKeyboard(page) {
  await page.send("Emulation.setFocusEmulationEnabled", { enabled: true });
  const openAndFocus = (which) =>
    page.evaluate(`(() => {
      const d = document.querySelector('details.site-menu');
      if (!d) return false;
      d.open = true;
      const links = [...d.querySelectorAll('nav a')];
      const a = links[${which === "last" ? "links.length - 1" : "0"}];
      if (!a) return false;
      a.focus();
      return document.activeElement === a;
    })()`);
  const state = () =>
    page.evaluate(`(() => {
      const d = document.querySelector('details.site-menu');
      return {
        open: d.open,
        focusInside: d.contains(document.activeElement),
        onSummary: document.activeElement === d.querySelector('summary'),
      };
    })()`);

  const escape = { setup: await openAndFocus("first") };
  if (escape.setup) {
    await pressKey(page, "Escape", 27);
    Object.assign(escape, await state());
  }
  const tab = { setup: await openAndFocus("last") };
  if (tab.setup) {
    await pressKey(page, "Tab", 9);
    Object.assign(tab, await state());
  }
  await page.evaluate(`(() => { const d = document.querySelector('details.site-menu'); if (d) d.open = false; return true; })()`);
  return { escape, tab };
}

/* Navigation landmarks a screen reader would list. The bar has two <nav>s
   (desktop row, phone menu), both labelled "Site"; that is only correct while
   at most one of them is exposed at a time. Expected: 1 at md and up; below md,
   0 while the menu is closed (its links are behind the Menu button) and 1 once
   it is open. */
async function countNavLandmarks(page) {
  await page.send("Accessibility.enable");
  const res = await page.send("Accessibility.getFullAXTree");
  return (res.result?.nodes ?? []).filter((n) => !n.ignored && n.role?.value === "navigation").length;
}

async function runCase(devtoolsPort, { motion, width, height = 900, phone = width < 500 }) {
  const label = height === 900 ? `${motion} @ ${width}px` : `${motion} @ ${width}x${height}px`;
  const page = await openPage(devtoolsPort);
  const noJs = motion === "nojs";
  const print = motion === "print";
  await page.send("Runtime.enable");
  await page.send("Page.enable");
  await page.send("Emulation.setDeviceMetricsOverride", {
    width,
    height,
    deviceScaleFactor: 1,
    mobile: phone,
    ...(phone && width > height ? { screenOrientation: { type: "landscapePrimary", angle: 90 } } : {}),
  });
  /* A phone held sideways has the camera cutout on one side. Both sides get
     the inset, so the check holds whichever way the phone is turned. */
  const notch = phone && width > height ? NOTCH_INSET : 0;
  if (notch) await page.send("Emulation.setSafeAreaInsetsOverride", { insets: { left: notch, right: notch, top: 0, bottom: 0 } });
  if (noJs) await page.send("Emulation.setScriptExecutionDisabled", { value: true });
  await page.send("Emulation.setEmulatedMedia", {
    media: print ? "print" : "",
    features: [{ name: "prefers-reduced-motion", value: noJs || print ? "no-preference" : motion }],
  });
  await page.send("Page.navigate", { url: `${BASE}?check=${motion}-${width}` });
  await sleep(3500);
  if (motion === "no-preference") {
    /* Viewport-triggered reveals only fire when scrolled into view, as for a
       real visitor. Skipped without JavaScript: page timers never run then. */
    await page.evaluate(`(async () => {
      document.documentElement.style.scrollBehavior = 'auto';
      for (let y = 0; y < document.documentElement.scrollHeight; y += 300) {
        scrollTo(0, y);
        await new Promise((r) => setTimeout(r, 150));
      }
      await new Promise((r) => setTimeout(r, 1200));
      return true;
    })()`);
  }
  const r = await page.evaluate(PROBE);
  r.overflowX = await page.evaluate(`(${OVERFLOW_FN})(${width})`);
  if (height < 500) {
    r.firstScreen = await page.evaluate(`(() => {
      const bottom = (s) => { const el = document.querySelector(s); return el ? Math.round(el.getBoundingClientRect().bottom) : null; };
      return { name: bottom("main > header h1"), title: bottom("main > header h1 + p"), screen: innerHeight };
    })()`);
  }
  if (notch) {
    r.notch = await page.evaluate(`(() => {
      const viewport = document.querySelector('meta[name="viewport"]')?.content ?? '';
      const under = [];
      const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
      const range = document.createRange();
      for (let n = walker.nextNode(); n && under.length < 4; n = walker.nextNode()) {
        if (!n.textContent.trim()) continue;
        range.selectNodeContents(n);
        for (const b of range.getClientRects()) {
          if (b.width > 0 && (b.left < ${notch} || b.right > innerWidth - ${notch})) { under.push(n.textContent.trim().slice(0, 24) + ' at ' + Math.round(b.left)); break; }
        }
      }
      for (const el of document.querySelectorAll('img, svg')) {
        const b = el.getBoundingClientRect();
        if (under.length < 4 && b.width > 0 && (b.left < ${notch} || b.right > innerWidth - ${notch})) under.push(el.tagName.toLowerCase() + ' at ' + Math.round(b.left));
      }
      return { cover: /viewport-fit=cover/.test(viewport), under };
    })()`);
  }
  /* The phone menu, opened: its panel hangs over the page, so it can only be
     checked for overflow while open. Opened by setting the attribute, which is
     what a tap does to a <details>, and works with page scripts off. */
  if (width < 768 && !print) {
    r.menu = await page.evaluate(`(() => {
      const d = document.querySelector('details.site-menu');
      if (!d) return { found: false };
      d.open = true;
      const links = [...d.querySelectorAll('nav a')].filter((a) => a.getBoundingClientRect().height > 0);
      const overflow = (${OVERFLOW_FN})(${width});
      d.open = false;
      return { found: true, links: links.length, overflow };
    })()`);
    if (motion === "reduce") r.keys = await checkMenuKeyboard(page);
  }
  if (!print) {
    r.navLandmarks = { closed: await countNavLandmarks(page) };
    if (width < 768) {
      await page.evaluate(`(() => { const d = document.querySelector('details.site-menu'); if (d) d.open = true; return true; })()`);
      r.navLandmarks.open = await countNavLandmarks(page);
      await page.evaluate(`(() => { const d = document.querySelector('details.site-menu'); if (d) d.open = false; return true; })()`);
    }
  }
  await page.close();

  const problems = [];
  if (r.hero.length === 0) problems.push("no hero blocks found");
  if (r.hero.some((o) => o < 0.99)) problems.push(`hero not fully visible: ${JSON.stringify(r.hero)}`);
  if (r.sections.length === 0) problems.push("no sections found");
  if (r.sections.some((o) => o < 0.99)) problems.push(`section(s) not fully visible: ${JSON.stringify(r.sections)}`);
  if (r.waveOpacity < 0.99 || !r.waveDrawn) problems.push(`waveform not drawn (opacity ${r.waveOpacity})`);
  /* The footer signature (outline pieces and fill) must be at its end state
     wherever the end state is immediate. Not checked under normal motion: the
     probe runs about 1s after the footer scrolls into view, mid-animation. */
  if (motion !== "no-preference" && (!r.sigDrawn || !r.sigFilled))
    problems.push(`signature not at its end state (${r.sigPieces} pieces, drawn ${r.sigDrawn}, filled ${r.sigFilled})`);
  /* By the time the probe runs, a staggered reveal would also have finished,
     so the end state alone cannot show that reduced motion skipped it. The
     global reduced-motion rule shortens transition durations but not delays;
     the component must turn the transitions off. */
  if (motion === "reduce" && !r.sigInstant) problems.push("signature still transitions under reduced motion");
  if (r.wrapped.length) problems.push(`wraps onto a second line: ${JSON.stringify(r.wrapped)}`);
  if (r.firstScreen) {
    const { name, title, screen } = r.firstScreen;
    if (name === null || title === null || name > screen || title > screen)
      problems.push(`name and title line not on the first screen: ${JSON.stringify(r.firstScreen)}`);
  }
  /* Without viewport-fit=cover the browser leaves the strip beside the cutout
     to itself (a light band on an iPhone held sideways); with it, the page's
     own background fills the strip and its content has to keep clear of it. */
  if (r.notch && !r.notch.cover) problems.push("viewport meta lacks viewport-fit=cover, so the page background stops short of the cutout");
  if (r.notch?.under.length) problems.push(`content sits beside the cutout: ${JSON.stringify(r.notch.under)}`);
  if (r.overflowX.length) problems.push(`content past the right edge: ${JSON.stringify(r.overflowX)}`);
  if (r.navLinks === 0) problems.push("no site bar links found");
  if (r.navMissing.length) problems.push(`site bar links point at ids not on the page: ${JSON.stringify(r.navMissing)}`);
  if (r.menu && (!r.menu.found || r.menu.links === 0)) problems.push(`phone menu missing or empty when open: ${JSON.stringify(r.menu)}`);
  if (r.menu?.overflow?.length) problems.push(`open phone menu past the right edge: ${JSON.stringify(r.menu.overflow)}`);
  if (r.keys) {
    const { escape, tab } = r.keys;
    if (!escape.setup) problems.push("phone menu keyboard check could not focus the first menu link");
    else if (escape.open || !escape.onSummary)
      problems.push(`Escape did not close the phone menu and return focus to Menu: ${JSON.stringify(escape)}`);
    if (!tab.setup) problems.push("phone menu keyboard check could not focus the last menu link");
    else if (tab.focusInside) problems.push(`Tab did not move focus out of the phone menu, so the check cannot judge: ${JSON.stringify(tab)}`);
    else if (tab.open) problems.push("phone menu stayed open after Tab moved focus out of it");
  }
  if (r.navLandmarks) {
    const want = width < 768 ? { closed: 0, open: 1 } : { closed: 1 };
    if (JSON.stringify(r.navLandmarks) !== JSON.stringify(want))
      problems.push(`navigation landmarks ${JSON.stringify(r.navLandmarks)}, expected ${JSON.stringify(want)}`);
  }
  const unexpected = page.consoleLines.filter((line) => !EXPECTED_CONSOLE.some((ok) => line.startsWith(ok)));
  if (unexpected.length) problems.push(`unexpected console output: ${JSON.stringify(unexpected.slice(0, 3))}`);

  console.log(`  ${problems.length ? "FAIL" : "ok  "} ${label}: hero ${JSON.stringify(r.hero)}, ${r.sections.length} sections visible=${!r.sections.some((o) => o < 0.99)}`);
  for (const p of problems) console.log(`         ${p}`);
  return problems.length === 0;
}

/* The seasonal backdrop: weather drawn on a fixed canvas behind the page.
   The rule it must keep is that nothing it draws sits behind text or an
   image: --text-tertiary has almost no contrast headroom against --bg. So
   each case reads the canvas pixels and counts lit ones inside the boxes of
   every text run (Range.getClientRects, not the blocks the backdrop itself
   steers around) and every image, at the top of the page and at the bottom,
   several frames apart. It must also draw something where it runs, keep the
   margins about as full after a long scroll as before it, pick the
   season for the date, let clicks through, and stay off where it should:
   narrow viewports, reduced motion, increased contrast, forced colours, no
   JavaScript, print. Each emulated preference is read back in the page, so a
   case cannot pass because the emulation did not apply. The date is fixed by
   replacing Date before any page script runs. The ?season= preview exists
   only under next dev, so here it must change nothing. */
const SEASON_DATES = {
  winter: "2027-01-15T17:00:00Z",
  spring: "2027-04-15T16:00:00Z",
  summer: "2027-07-15T16:00:00Z",
  autumn: "2027-10-15T16:00:00Z",
};
const BACKDROP_CASES = [
  ...Object.keys(SEASON_DATES).map((season) => ({ path: "/", season, width: 1440, motion: "no-preference", runs: true })),
  { path: "/", season: "winter", width: 1024, motion: "no-preference", runs: true },
  { path: "/", season: "winter", width: 900, motion: "no-preference", runs: false },
  { path: "/", season: "winter", width: 390, motion: "no-preference", runs: false },
  { path: "/", season: "autumn", width: 1440, motion: "reduce", runs: false },
  { path: "/", season: "autumn", width: 1440, motion: "contrast", runs: false },
  { path: "/", season: "autumn", width: 1440, motion: "forced", runs: false },
  { path: "/", season: "winter", width: 1440, motion: "no-preference", runs: true, query: "?season=summer" },
  { path: "/", season: "autumn", width: 1440, motion: "nojs", runs: false },
];

const BACKDROP_PROBE = `(async (runs) => {
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const c = document.querySelector('body > canvas.seasonal-backdrop');
  if (!c) return { found: false };
  for (let i = 0; i < 100 && runs && !c.hasAttribute('data-running'); i++) await sleep(100);
  const st = getComputedStyle(c);
  const link = document.querySelector('body > header a');
  let clickThrough = null;
  if (link) {
    const r = link.getBoundingClientRect();
    const hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
    clickThrough = !!hit && link.contains(hit);
  }
  const boxes = () => {
    const out = [];
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    for (let n = walker.nextNode(); n; n = walker.nextNode()) {
      if (!n.textContent.trim() || n.parentElement.closest('script, style, noscript, template')) continue;
      const range = document.createRange();
      range.selectNodeContents(n);
      for (const r of range.getClientRects()) out.push([r, n.parentElement.tagName.toLowerCase()]);
    }
    for (const el of document.querySelectorAll('img, svg, video, iframe')) out.push([el.getBoundingClientRect(), el.tagName.toLowerCase()]);
    return out.filter(([r]) => r.width > 0 && r.height > 0 && r.bottom > 0 && r.top < innerHeight && r.right > 0 && r.left < innerWidth);
  };
  const ctx = c.getContext('2d');
  const scan = () => {
    const W = c.width, H = c.height;
    if (!W || !H) return { lit: 0, behind: 0, where: null, boxes: 0 };
    const k = W / c.clientWidth;
    const a = ctx.getImageData(0, 0, W, H).data;
    let lit = 0;
    for (let i = 3; i < a.length; i += 4) if (a[i]) lit++;
    let behind = 0, where = null;
    const bs = boxes();
    for (const [r, tag] of bs) {
      const x0 = Math.max(0, Math.floor(r.left * k)), x1 = Math.min(W, Math.ceil(r.right * k));
      const y0 = Math.max(0, Math.floor(r.top * k)), y1 = Math.min(H, Math.ceil(r.bottom * k));
      for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) if (a[(y * W + x) * 4 + 3]) { behind++; where ??= tag + ' at ' + x + ',' + y; }
    }
    return { lit, behind, where, boxes: bs.length };
  };
  const samples = [];
  const litAt = [];
  document.documentElement.style.scrollBehavior = 'auto';
  for (const y of [0, document.documentElement.scrollHeight]) {
    scrollTo(0, y);
    await sleep(400);
    let lit = 0;
    for (let i = 0; i < 6; i++) {
      const s = scan();
      samples.push(s);
      lit += s.lit;
      await sleep(450);
    }
    litAt.push(lit);
  }
  return {
    found: true,
    season: c.dataset.season ?? null,
    running: c.hasAttribute('data-running'),
    ariaHidden: c.getAttribute('aria-hidden'),
    position: st.position,
    pointerEvents: st.pointerEvents,
    zIndex: st.zIndex,
    clickThrough,
    lit: samples.reduce((s, x) => s + x.lit, 0),
    litTop: litAt[0],
    litBottom: litAt[1],
    behind: samples.reduce((s, x) => s + x.behind, 0),
    where: samples.find((x) => x.where)?.where ?? null,
    boxes: Math.min(...samples.map((x) => x.boxes)),
    emulated: {
      reduce: matchMedia('(prefers-reduced-motion: reduce)').matches,
      contrast: matchMedia('(prefers-contrast: more)').matches,
      forced: matchMedia('(forced-colors: active)').matches,
    },
  };
})`;

const FAKE_DATE = (iso) => `(() => {
  const T = Date.parse(${JSON.stringify(iso)});
  const Real = Date;
  const offset = T - Real.now();
  globalThis.Date = class extends Real {
    constructor(...args) { if (args.length) super(...args); else super(Real.now() + offset); }
    static now() { return Real.now() + offset; }
  };
})();`;

async function runBackdropCase(devtoolsPort, { path, season, width, motion, runs, query = "" }) {
  const label = `backdrop ${path}${query} ${season} ${motion} @ ${width}px`;
  const page = await openPage(devtoolsPort);
  await page.send("Runtime.enable");
  await page.send("Page.enable");
  await page.send("Emulation.setDeviceMetricsOverride", { width, height: 900, deviceScaleFactor: 1, mobile: width < 500 });
  if (motion === "nojs") await page.send("Emulation.setScriptExecutionDisabled", { value: true });
  await page.send("Emulation.setEmulatedMedia", {
    media: "",
    features: [
      { name: "prefers-reduced-motion", value: motion === "reduce" ? "reduce" : "no-preference" },
      { name: "prefers-contrast", value: motion === "contrast" ? "more" : "no-preference" },
      { name: "forced-colors", value: motion === "forced" ? "active" : "none" },
    ],
  });
  await page.send("Page.addScriptToEvaluateOnNewDocument", { source: FAKE_DATE(SEASON_DATES[season]) });
  await page.send("Page.navigate", { url: `${BASE}${path.slice(1)}${query}` });
  await sleep(2500);
  const problems = [];
  let r;
  if (motion === "nojs") {
    /* Page scripts are off, so nothing can have drawn; the markup is read
       directly (DevTools evaluation still runs with page scripts disabled). */
    r = await page.evaluate(`(() => {
      const c = document.querySelector('body > canvas.seasonal-backdrop');
      return c ? { found: true, running: c.hasAttribute('data-running'), season: c.dataset.season ?? null, lit: 0, behind: 0 } : { found: false };
    })()`);
    if (r.found && r.season !== null) problems.push(`season ${JSON.stringify(r.season)} set without JavaScript`);
  } else {
    r = await page.evaluate(`${BACKDROP_PROBE}(${runs})`);
  }
  await page.close();
  if (!r.found) {
    problems.push("no backdrop canvas");
  } else {
    if (r.running !== runs) problems.push(`backdrop ${r.running ? "running" : "not running"}, expected ${runs ? "running" : "off"}`);
    if (r.behind) problems.push(`${r.behind} lit backdrop pixel(s) behind text or an image, first: ${r.where}`);
    if (motion !== "nojs") {
      if (r.season !== season) problems.push(`season ${JSON.stringify(r.season)} for ${SEASON_DATES[season]}, expected ${season}`);
      if (runs && r.lit === 0) problems.push("backdrop is running but drew nothing");
      /* Scrolling shifts near particles with the page. One long scroll (top to
         bottom in a frame) must not strand them off screen: measured on a
         6000px page over the 3s after the scroll, weather that was not wrapped
         back in kept 17-26% of its lit pixels, wrapped weather 101-119%.
         Judged on winter at 1440px only, whose 40-odd flakes give a stable
         ratio. Over 15 runs each of the current and the previous engine, the
         ratio at 1440px stayed at 0.79 or above, while at 1024px (about 15
         flakes) 2 of 15 runs of each fell below 0.7. Unwrapped weather
         measured 0.44 at 1440px. The few leaves or blinking fireflies vary
         too much from run to run. */
      if (runs && season === "winter" && width === 1440 && r.litBottom < 0.7 * r.litTop) problems.push(`a long scroll left weather off screen: ${r.litBottom} lit px after it, ${r.litTop} before`);
      if (!runs && r.lit) problems.push(`backdrop is off but ${r.lit} pixel(s) are lit`);
      if (r.boxes === 0) problems.push("found no text to check against, so the check cannot judge");
      if (r.ariaHidden !== "true") problems.push(`canvas aria-hidden is ${JSON.stringify(r.ariaHidden)}`);
      if (r.position !== "fixed" || r.pointerEvents !== "none" || r.zIndex !== "-1") problems.push(`canvas is ${r.position}, pointer-events ${r.pointerEvents}, z-index ${r.zIndex}; expected fixed, none, -1`);
      if (r.clickThrough !== true) problems.push("a site bar link is not the element under its own centre");
      const want = { reduce: motion === "reduce", contrast: motion === "contrast", forced: motion === "forced" };
      if (JSON.stringify(r.emulated) !== JSON.stringify(want)) problems.push(`emulated preferences ${JSON.stringify(r.emulated)}, expected ${JSON.stringify(want)}, so the case cannot judge`);
    }
  }
  const unexpected = page.consoleLines.filter((line) => !EXPECTED_CONSOLE.some((ok) => line.startsWith(ok)));
  if (unexpected.length) problems.push(`unexpected console output: ${JSON.stringify(unexpected.slice(0, 3))}`);
  console.log(`  ${problems.length ? "FAIL" : "ok  "} ${label}: ${r.found ? `${r.running ? "running" : "off"}, ${r.lit} lit px sampled (${r.litTop ?? 0} top, ${r.litBottom ?? 0} bottom), ${r.behind} behind content` : "no canvas"}`);
  for (const p of problems) console.log(`         ${p}`);
  return problems.length === 0;
}

/* Turning reduced motion on while the page is open stops the weather and
   clears it, without a reload. */
async function checkBackdropStopsOnChange(devtoolsPort) {
  const page = await openPage(devtoolsPort);
  await page.send("Runtime.enable");
  await page.send("Emulation.setDeviceMetricsOverride", { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false });
  await page.send("Emulation.setEmulatedMedia", { media: "", features: [{ name: "prefers-reduced-motion", value: "no-preference" }] });
  await page.send("Page.addScriptToEvaluateOnNewDocument", { source: FAKE_DATE(SEASON_DATES.winter) });
  await page.send("Page.navigate", { url: BASE });
  const state = `(() => {
    const c = document.querySelector('body > canvas.seasonal-backdrop');
    if (!c) return null;
    const a = c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
    let lit = 0;
    for (let i = 3; i < a.length; i += 4) if (a[i]) lit++;
    return { running: c.hasAttribute('data-running'), lit, reduce: matchMedia('(prefers-reduced-motion: reduce)').matches };
  })()`;
  let before = null;
  for (let i = 0; i < 40 && !before?.running; i++) {
    await sleep(250);
    before = await page.evaluate(state);
  }
  await page.send("Emulation.setEmulatedMedia", { media: "", features: [{ name: "prefers-reduced-motion", value: "reduce" }] });
  await sleep(1000);
  const after = await page.evaluate(state);
  await page.close();
  const problems = [];
  if (!before?.running || !before.lit) problems.push(`weather never started before the change (${JSON.stringify(before)}), so the check cannot judge`);
  else if (!after?.reduce) problems.push("reduced motion did not apply, so the check cannot judge");
  else if (after.running || after.lit) problems.push(`still ${after.running ? "running" : "stopped"} with ${after.lit} lit px after reduced motion was turned on`);
  console.log(`  ${problems.length ? "FAIL" : "ok  "} backdrop / turns off when reduced motion is turned on: before ${JSON.stringify(before)}, after ${JSON.stringify(after)}`);
  for (const p of problems) console.log(`         ${p}`);
  return problems.length === 0;
}

/* A resize keeps the weather where it is: dragging the window edge must not
   reshuffle it. Judged by the share of lit 16px cells two readings have in
   common. Measured on winter at 1440px (5 runs each): two frames 60ms apart
   with no resize shared 0.64-0.73; across a 20px resize, code that re-placed
   every particle shared 0.00-0.03, code that keeps them shared 0.62-0.82. */
async function checkBackdropKeepsOnResize(devtoolsPort) {
  const page = await openPage(devtoolsPort);
  await page.send("Runtime.enable");
  await page.send("Emulation.setDeviceMetricsOverride", { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false });
  await page.send("Emulation.setEmulatedMedia", { media: "", features: [{ name: "prefers-reduced-motion", value: "no-preference" }] });
  await page.send("Page.addScriptToEvaluateOnNewDocument", { source: FAKE_DATE(SEASON_DATES.winter) });
  await page.send("Page.navigate", { url: BASE });
  const cells = `(() => {
    const c = document.querySelector('body > canvas.seasonal-backdrop');
    if (!c || !c.hasAttribute('data-running')) return null;
    const a = c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
    const seen = new Set();
    for (let y = 0; y < c.height; y += 2) {
      for (let x = 0; x < c.width; x += 2) if (a[(y * c.width + x) * 4 + 3] > 8) seen.add(((y / 16) | 0) * 100000 + ((x / 16) | 0));
    }
    return [...seen];
  })()`;
  let started = null;
  for (let i = 0; i < 40 && !started; i++) {
    await sleep(250);
    started = await page.evaluate(cells);
  }
  await sleep(1500);
  const a = await page.evaluate(cells);
  await sleep(60);
  const b = await page.evaluate(cells);
  await page.send("Emulation.setDeviceMetricsOverride", { width: 1440, height: 880, deviceScaleFactor: 1, mobile: false });
  await sleep(60);
  const c = await page.evaluate(cells);
  await page.close();
  const shared = (x, y) => {
    const xs = new Set(x);
    const both = y.filter((k) => xs.has(k)).length;
    return both / (xs.size + y.length - both);
  };
  const problems = [];
  let detail = "";
  if (!a?.length || !b?.length || !c?.length) {
    problems.push("weather was not running and drawing at all three readings, so the check cannot judge");
  } else {
    const still = shared(a, b);
    const resized = shared(b, c);
    detail = `shared ${still.toFixed(2)} without a resize, ${resized.toFixed(2)} across one`;
    if (still < 0.3) problems.push("two frames without a resize barely overlap, so the check cannot judge");
    else if (resized < 0.3) problems.push("a resize reshuffled the weather");
  }
  console.log(`  ${problems.length ? "FAIL" : "ok  "} backdrop / keeps its place on resize @ 1440px: ${detail}`);
  for (const p of problems) console.log(`         ${p}`);
  return problems.length === 0;
}

/* Print hides the backdrop outright. */
async function checkBackdropPrint(devtoolsPort) {
  const page = await openPage(devtoolsPort);
  await page.send("Runtime.enable");
  await page.send("Emulation.setDeviceMetricsOverride", { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false });
  await page.send("Emulation.setEmulatedMedia", { media: "print", features: [] });
  await page.send("Page.navigate", { url: BASE });
  await sleep(2500);
  const display = await page.evaluate(`(() => { const c = document.querySelector('body > canvas.seasonal-backdrop'); return c ? getComputedStyle(c).display : null; })()`);
  await page.close();
  const ok = display === "none";
  console.log(`  ${ok ? "ok  " : "FAIL"} backdrop / print @ 1440px: display ${display}`);
  return ok;
}

const chromePath = findChrome();
if (!chromePath) fail("no Chrome or Chromium found; set CHROME_PATH");
/* Logged so a green CI job is evidence of WHAT ran, not only that it passed. */
let chromeVersion = "unknown";
try {
  chromeVersion = execFileSync(chromePath, ["--version"], { encoding: "utf8", timeout: 15_000 }).trim();
} catch {}
console.log(`check-render: ${chromeVersion} at ${chromePath}`);
await startServer();
const devtoolsPort = await startChrome(chromePath);
let allOk = true;
for (const c of CASES) {
  allOk = (await runCase(devtoolsPort, c)) && allOk;
}
for (const c of BACKDROP_CASES) {
  allOk = (await runBackdropCase(devtoolsPort, c)) && allOk;
}
allOk = (await checkBackdropPrint(devtoolsPort)) && allOk;
allOk = (await checkBackdropStopsOnChange(devtoolsPort)) && allOk;
allOk = (await checkBackdropKeepsOnResize(devtoolsPort)) && allOk;
let backdropCases = BACKDROP_CASES.length + 3;

/* Post pages (/posts/<slug>). They carry no animation, so the risk is not a
   hidden reveal but a broken layout: the title and body must render, nothing
   may overflow at the narrowest width, and the console must stay clean, with
   JavaScript off and on. Posts are discovered from the built sitemap, the same
   list search engines get, and every one listed is checked. With no posts
   this says so explicitly instead of passing silently. */
const POST_PROBE = `(() => {
  const h1 = document.querySelectorAll('h1');
  const body = document.querySelector('.post-body');
  return {
    h1s: h1.length,
    titleVisible: h1.length === 1 && h1[0].getBoundingClientRect().height > 0 && Number(getComputedStyle(h1[0]).opacity) === 1,
    bodyBlocks: body ? body.children.length : 0,
    ogImage: document.querySelector('meta[property="og:image"]')?.content ?? null,
    cover: (() => {
      const img = document.querySelector('article figure.post-cover img');
      return img ? { loaded: img.complete && img.naturalWidth > 0, alt: img.getAttribute('alt') ?? '' } : null;
    })(),
    credit: document.querySelector('article .post-credit')?.textContent ?? null,
    footerLinks: [...document.querySelectorAll('main > footer a')].map((a) => ({
      text: a.textContent.trim(),
      href: a.getAttribute('href') ?? '',
      target: a.getAttribute('target'),
      rel: [...a.relList],
    })),
    headings: body ? [...body.querySelectorAll('h2, h3')].map((h) => h.id) : [],
    anchors: body ? [...body.querySelectorAll('a[href^="#"]')].map((a) => a.getAttribute('href').slice(1)) : [],
  };
})()`;

/* A post's card, fetched from this build by pathname (never from the live
   domain). Returns the problems found and the bytes. */
const PNG_SIGNATURE = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
async function fetchCard(ogImage) {
  let where;
  try {
    const u = new URL(ogImage);
    where = `${u.pathname.slice(1)}${u.search}`;
  } catch {
    return { problems: [`og:image is not a URL: ${JSON.stringify(ogImage)}`], bytes: null };
  }
  const res = await fetch(`${BASE}${where}`).catch((e) => ({ ok: false, status: e.message }));
  if (!res.ok) return { problems: [`card /${where} returned ${res.status}`], bytes: null };
  return { problems: [], bytes: Buffer.from(await res.arrayBuffer()), type: res.headers.get("content-type") ?? "", where };
}

/* The site card: a PNG (full signature and IHDR chunk) of exactly 1200x630,
   read from the header rather than trusted from the response. */
function pngCardProblems({ bytes, type, where }) {
  const isPng = type.startsWith("image/png") && bytes.length >= 24 && bytes.subarray(0, 8).equals(PNG_SIGNATURE) && bytes.toString("latin1", 12, 16) === "IHDR";
  if (!isPng) return [`card /${where} is not a PNG (${type})`];
  const w = bytes.readUInt32BE(16), h = bytes.readUInt32BE(20);
  return w === 1200 && h === 630 ? [] : [`card /${where} is ${w}x${h}, not 1200x630`];
}

async function runPostCase(devtoolsPort, path, { motion, width }) {
  const label = `post ${path} ${motion} @ ${width}px`;
  const page = await openPage(devtoolsPort);
  await page.send("Runtime.enable");
  await page.send("Page.enable");
  await page.send("Emulation.setDeviceMetricsOverride", { width, height: 900, deviceScaleFactor: 1, mobile: width < 500 });
  if (motion === "nojs") await page.send("Emulation.setScriptExecutionDisabled", { value: true });
  await page.send("Page.navigate", { url: `${BASE}${path.slice(1)}` });
  await sleep(2500);
  const r = await page.evaluate(POST_PROBE);
  r.overflowX = await page.evaluate(`(${OVERFLOW_FN})(${width})`);
  await page.close();
  const problems = [];
  if (r.h1s !== 1 || !r.titleVisible) problems.push(`title not rendered once and visible (h1 count ${r.h1s})`);
  if (r.bodyBlocks === 0) problems.push("post body rendered nothing");
  /* Cover and preview card. Every post has its own card URL, never the home
     page's. A post WITH a cover must show it loaded, with alt text and a
     credit, and its card must be a JPEG. A post WITHOUT a cover shows no
     credit, and its card must be byte for byte the home page's site card, as
     a 1200x630 PNG. Cards are fetched from this local build by pathname,
     never from the live domain. */
  if (r.cover) {
    if (!r.cover.loaded) problems.push("cover image did not load");
    if (!r.cover.alt.trim()) problems.push("cover image has no alt text");
    if (!r.credit || !/^The image for this post is .+\(\d{4}\)(, [^.]+)?\.$/.test(r.credit.trim())) problems.push(`cover credit missing or malformed: ${JSON.stringify(r.credit)}`);
  } else if (r.credit) {
    problems.push("post has a cover credit but no cover");
  }
  if (!r.ogImage || r.ogImage === homeOgImage) {
    problems.push(`og:image ${JSON.stringify(r.ogImage)} is not the post's own card`);
  } else {
    const card = await fetchCard(r.ogImage);
    problems.push(...card.problems);
    if (card.bytes && r.cover) {
      const isJpeg = card.type.startsWith("image/jpeg") && card.bytes.length > 3 && card.bytes[0] === 0xff && card.bytes[1] === 0xd8 && card.bytes[2] === 0xff;
      if (!isJpeg) problems.push(`post has a cover but its card /${card.where} is not a JPEG (${card.type})`);
    } else if (card.bytes) {
      problems.push(...pngCardProblems(card));
      if (!card.bytes.equals(homeCardBytes)) problems.push(`post has no cover but its card /${card.where} is not the site card`);
    }
  }
  /* The footer links home, to the feed, and to the Substack edition. The
     Substack link leaves the site, so it must be https on a substack.com host
     and open in a new tab without handing the new page a reference back. */
  const substack = r.footerLinks.find((l) => l.text === "Substack");
  if (!substack) {
    problems.push(`post footer has no Substack link (links: ${JSON.stringify(r.footerLinks.map((l) => l.text))})`);
  } else {
    let host = "";
    try {
      const u = new URL(substack.href);
      host = u.protocol === "https:" ? u.hostname : "";
    } catch {}
    if (!host.endsWith(".substack.com")) problems.push(`Substack link ${JSON.stringify(substack.href)} is not an https substack.com address`);
    if (substack.target !== "_blank" || !substack.rel.includes("noopener") || !substack.rel.includes("noreferrer")) {
      problems.push(`Substack link must open in a new tab with rel "noopener noreferrer" (target ${JSON.stringify(substack.target)}, rel ${JSON.stringify(substack.rel.join(" "))})`);
    }
  }
  /* Section headings carry ids so a section can be linked to, and an in-page
     link in a post must land on one of them. */
  const missingIds = r.headings.filter((id) => !id).length;
  if (missingIds) problems.push(`${missingIds} post heading(s) without an id`);
  const dupIds = r.headings.filter((id, i) => id && r.headings.indexOf(id) !== i);
  if (dupIds.length) problems.push(`post heading ids repeat: ${JSON.stringify(dupIds)}`);
  const deadAnchors = r.anchors.filter((id) => !r.headings.includes(id));
  if (deadAnchors.length) problems.push(`in-page links with no matching heading: ${JSON.stringify(deadAnchors)}`);
  if (r.overflowX.length) problems.push(`content past the right edge: ${JSON.stringify(r.overflowX)}`);
  const unexpected = page.consoleLines.filter((line) => !EXPECTED_CONSOLE.some((ok) => line.startsWith(ok)));
  if (unexpected.length) problems.push(`unexpected console output: ${JSON.stringify(unexpected.slice(0, 3))}`);
  console.log(`  ${problems.length ? "FAIL" : "ok  "} ${label}: ${r.bodyBlocks} body block(s)`);
  for (const p of problems) console.log(`         ${p}`);
  return problems.length === 0;
}

/* Post pages are found from the built sitemap, so the sitemap itself has to be
   proven readable first: a failed request or an empty body would otherwise look
   exactly like "no posts yet" and skip every post case while still printing
   PASS. Paths are matched by pathname, not by the full URL, so a domain change
   cannot silently stop the match either. The sitemap always lists the home
   page, so zero <loc> entries means it is broken, not empty. */
const sitemapRes = await fetch(`${BASE}sitemap.xml`).catch((e) => fail(`sitemap request failed: ${e.message}`));
if (!sitemapRes.ok) fail(`sitemap.xml returned HTTP ${sitemapRes.status}`);
const sitemapLocs = [...(await sitemapRes.text()).matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]);
if (sitemapLocs.length === 0) fail("sitemap.xml has no <loc> entries; it always lists the home page");
const postPaths = sitemapLocs
  .map((loc) => {
    try {
      return new URL(loc).pathname;
    } catch {
      fail(`sitemap.xml has an entry that is not a URL: ${loc}`);
    }
  })
  .filter((p) => /^\/posts\/[a-z0-9-]+$/.test(p));
const homeHtml = await (await fetch(BASE)).text();
const homeOgImage = homeHtml.match(/<meta property="og:image" content="([^"]+)"/)?.[1] ?? null;
if (!homeOgImage) fail("home page has no og:image");
/* The home page's social icons must include the Substack publication, as an
   external link that leaves on https for substack.com and opens in a new tab
   without handing the new page a reference back. Read from the server HTML,
   which is what no-JS visitors and crawlers get. */
{
  const tag = homeHtml.match(/<a\b[^>]*aria-label="Substack"[^>]*>/)?.[0];
  if (!tag) fail("home page has no Substack icon link");
  const attr = (name) => tag.match(new RegExp(`\\b${name}="([^"]*)"`))?.[1] ?? null;
  let host = "";
  try {
    const u = new URL(attr("href") ?? "");
    host = u.protocol === "https:" ? u.hostname : "";
  } catch {}
  if (!host.endsWith(".substack.com")) fail(`home Substack icon links to ${JSON.stringify(attr("href"))}, not an https substack.com address`);
  const rel = (attr("rel") ?? "").split(" ");
  if (attr("target") !== "_blank" || !rel.includes("noopener") || !rel.includes("noreferrer")) {
    fail(`home Substack icon must open in a new tab with rel "noopener noreferrer" (target ${JSON.stringify(attr("target"))}, rel ${JSON.stringify(attr("rel"))})`);
  }
  console.log("  ok   home: Substack icon links out safely");
}
const homeCard = await fetchCard(homeOgImage);
if (homeCard.problems.length) fail(homeCard.problems[0]);
const homeCardProblems = pngCardProblems(homeCard);
if (homeCardProblems.length) fail(`home ${homeCardProblems[0]}`);
const homeCardBytes = homeCard.bytes;
let postCases = 0;
if (postPaths.length === 0) {
  console.log("  --   post pages: none in the sitemap, so no post case ran");
} else {
  /* Each post is its own layout (with or without a cover, its own prose and
     headings), so every post gets the same cases. Post pages carry the weather
     too, so the pixel check runs on each as well. */
  for (const path of postPaths) {
    for (const c of [{ motion: "nojs", width: 320 }, { motion: "js", width: 1440 }]) {
      allOk = (await runPostCase(devtoolsPort, path, c)) && allOk;
      postCases++;
    }
    allOk = (await runBackdropCase(devtoolsPort, { path, season: "autumn", width: 1440, motion: "no-preference", runs: true })) && allOk;
    backdropCases++;
  }
}

cleanup();
if (!allOk) {
  console.error("check-render: FAIL");
  process.exit(1);
}
console.log(`check-render: PASS (${CASES.length} home cases, ${backdropCases} backdrop cases, ${postCases} post cases)`);
process.exit(0);
