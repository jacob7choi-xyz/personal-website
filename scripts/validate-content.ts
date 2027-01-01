/**
 * Validates the REAL site content ahead of time.
 *
 * Why this exists: annotated prose is validated by `defineAnnotatedProse`, which
 * is ordinary runtime JavaScript. `tsc` never executes it, so "the build validates
 * all authored content" is only true for as long as the build happens to evaluate
 * the module that defines it. That is a dependency on route architecture and on
 * which modules end up in the graph, not a guarantee.
 *
 * This script removes that dependency: it imports the actual content modules
 * directly, forcing every `defineAnnotatedProse` call to run. If any real
 * annotation is invalid, this fails, regardless of whether a component renders it
 * or how the route is rendered.
 *
 * It deliberately does NOT re-test the compiler; `src/lib/annotated-text.test.ts`
 * covers that. This answers a different question: is the copy currently in the
 * repository valid?
 *
 *   npm run validate:content
 *
 * Run by `tsx`, so it resolves the project's own path aliases and imports the very
 * same module specifier the application does. That matters: validating a
 * differently-resolved copy of the content would prove the wrong thing.
 */

import {
  achievementGroups,
  awards,
  certifications,
  currentExperience,
  pastExperience,
  projects,
} from "@/constants/experience";
import { personalInfo, socialLinks } from "@/constants/socials";
import { COVER_PATH_PATTERN, posts, SLUG_PATTERN } from "@/constants/posts";
import { postBodies } from "@/content/posts";
import { duplicateHeadingIds } from "@/lib/heading-id";
import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { parseHttpsUrl } from "@/lib/annotated-text";

let failed = false;

try {
  /* Deliberately treated as `unknown` and re-checked at runtime. A validator that
     trusts the types it is validating proves nothing: the point is to catch a block
     someone forgot to wrap in defineAnnotatedProse(), which is exactly the case
     where the static type would be a lie. */
  const blocks = Object.entries(personalInfo.bio) as [string, unknown][];
  if (blocks.length === 0) throw new Error("personalInfo.bio has no annotated blocks");

  for (const [name, value] of blocks) {
    if (value === null || typeof value !== "object") {
      throw new Error(`bio.${name} is not an object`);
    }
    const block = value as { text?: unknown; segments?: unknown };
    if (typeof block.text !== "string" || !Array.isArray(block.segments)) {
      throw new Error(`bio.${name} is not compiled prose; wrap it in defineAnnotatedProse()`);
    }
    const segments = block.segments as { kind?: unknown; text?: unknown }[];
    if (segments.some((s) => typeof s?.text !== "string" || typeof s?.kind !== "string")) {
      throw new Error(`bio.${name} contains a malformed segment`);
    }
    const rebuilt = segments.map((s) => s.text as string).join("");
    if (rebuilt !== block.text) {
      throw new Error(`bio.${name}: segments do not reconstruct the prose`);
    }
    const links = segments.filter((s) => s.kind === "link").length;
    const accents = segments.filter((s) => s.kind === "accent").length;
    console.log(
      `  ok  bio.${name}: ${segments.length} segment(s), ${links} link(s), ${accents} accent(s), prose intact`
    );
  }

  /* Every other link in the content. The HttpsUrl type only proves an "https://"
     prefix, so "https://" alone or "https://exa mple.com" compiled. Same rule as
     the bio links: must parse, must be https, no credentials. */
  const lists = { currentExperience, pastExperience, achievementGroups, projects, certifications, awards, socialLinks };
  const LINK_KEYS = new Set(["link", "issuerLink", "mentorLink", "url"]);
  let checked = 0;
  const walk = (value: unknown, path: string): void => {
    if (Array.isArray(value)) return value.forEach((v, i) => walk(v, `${path}[${i}]`));
    if (value === null || typeof value !== "object") return;
    for (const [key, v] of Object.entries(value)) {
      if (LINK_KEYS.has(key)) {
        if (typeof v !== "string") throw new Error(`${path}.${key} is not a string`);
        parseHttpsUrl(v, `${path}.${key}`);
        checked++;
      } else {
        walk(v, `${path}.${key}`);
      }
    }
  };
  for (const [name, list] of Object.entries(lists)) {
    // An empty list renders as a heading over nothing, with no error.
    if (list.length === 0) throw new Error(`${name} is empty`);
    walk(list, name);
  }
  console.log(`  ok  ${checked} content link(s) parse as https with no credentials`);

  // tech is split on ", " into pills; a stray or doubled comma renders an empty pill.
  for (const p of projects) {
    if (p.tech.split(", ").some((t) => t.trim() === "")) {
      throw new Error(`projects "${p.title}": tech "${p.tech}" yields an empty pill`);
    }
  }
  console.log(`  ok  ${projects.length} project tech list(s) split cleanly`);

  /* Posts. The slug becomes a URL and part of a file path at build time, so it
     is held to SLUG_PATTERN; the list and the body files must match in both
     directions (a listed post with no body fails the build, and a body with no
     entry would silently never be published). An empty list is allowed: the
     Posts section simply does not render. */
  const seen = new Set<string>();
  for (const p of posts) {
    if (!SLUG_PATTERN.test(p.slug)) throw new Error(`post slug "${p.slug}" does not match ${SLUG_PATTERN}`);
    if (seen.has(p.slug)) throw new Error(`post slug "${p.slug}" is listed twice`);
    seen.add(p.slug);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(p.date)) throw new Error(`post "${p.slug}": date "${p.date}" is not YYYY-MM-DD`);
    const [y, m, d] = p.date.split("-").map(Number);
    const parsed = new Date(Date.UTC(y, m - 1, d));
    if (parsed.getUTCFullYear() !== y || parsed.getUTCMonth() !== m - 1 || parsed.getUTCDate() !== d) {
      throw new Error(`post "${p.slug}": date "${p.date}" is not a real date`);
    }
    if (p.title.trim() === "" || p.summary.trim() === "") throw new Error(`post "${p.slug}" has an empty title or summary`);
  }
  const dir = path.join(process.cwd(), "src", "content", "posts");
  const files = readdirSync(dir).filter((f) => f.endsWith(".mdx")).map((f) => f.slice(0, -".mdx".length));
  for (const slug of seen) if (!files.includes(slug)) throw new Error(`post "${slug}" is listed but src/content/posts/${slug}.mdx does not exist`);
  for (const f of files) if (!seen.has(f)) throw new Error(`src/content/posts/${f}.mdx exists but is not listed in posts.ts`);
  const bodies = Object.keys(postBodies);
  for (const slug of seen) if (!bodies.includes(slug)) throw new Error(`post "${slug}" has no entry in src/content/posts/index.ts`);
  for (const b of bodies) if (!seen.has(b)) throw new Error(`src/content/posts/index.ts imports "${b}", which is not listed in posts.ts`);
  /* Each heading becomes a section id (src/lib/heading-id.ts); two headings in
     one post that map to the same id would make one of them unlinkable. */
  for (const slug of seen) {
    const dupes = duplicateHeadingIds(readFileSync(path.join(dir, `${slug}.mdx`), "utf8"));
    if (dupes.length) throw new Error(`post "${slug}" has headings that share an id: ${dupes.join(", ")}`);
  }
  console.log(`  ok  ${posts.length} post(s): slugs, dates, body files and body imports agree`);

  /* Post covers. Both files are served from public/, so a wrong path is a
     broken image on the live page or a broken link preview; the declared cover
     size drives next/image's aspect ratio, so a wrong number distorts the
     layout with no error; and the card must be exactly the 1200x630 the
     preview metadata declares. Third-party artwork must also be in the
     provenance lock, the same as the fonts. */
  const provenance = JSON.parse(readFileSync(path.join(process.cwd(), "scripts", "asset-provenance.json"), "utf8")) as {
    assets: { file: string }[];
  };
  const locked = new Set(provenance.assets.map((a) => a.file));
  const readImage = (slug: string, role: string, src: string) => {
    if (!COVER_PATH_PATTERN.test(src)) throw new Error(`post "${slug}": ${role} "${src}" must be /images/<lowercase-name>.jpg`);
    const rel = `public${src}`;
    let buf: Buffer;
    try {
      buf = readFileSync(path.join(process.cwd(), rel));
    } catch {
      throw new Error(`post "${slug}": ${role} ${rel} does not exist`);
    }
    if (!locked.has(rel)) throw new Error(`post "${slug}": ${role} ${rel} is not recorded in scripts/asset-provenance.json`);
    return { rel, size: jpegSize(buf, rel) };
  };
  let covers = 0;
  for (const p of posts) {
    const c = p.cover;
    if (!c) continue;
    for (const key of ["alt", "artist", "title", "year"] as const) {
      if (c[key].trim() === "") throw new Error(`post "${p.slug}": cover ${key} is empty`);
    }
    if (c.collection !== undefined && c.collection.trim() === "") throw new Error(`post "${p.slug}": cover collection is empty`);
    const cover = readImage(p.slug, "cover", c.src);
    if (cover.size.width !== c.width || cover.size.height !== c.height) {
      throw new Error(`post "${p.slug}": cover is declared ${c.width}x${c.height} but ${cover.rel} is ${cover.size.width}x${cover.size.height}`);
    }
    if (c.card === c.src) throw new Error(`post "${p.slug}": cover card must be its own 1200x630 crop, not the cover file`);
    const card = readImage(p.slug, "card", c.card);
    if (card.size.width !== 1200 || card.size.height !== 630) {
      throw new Error(`post "${p.slug}": card ${card.rel} is ${card.size.width}x${card.size.height}, not 1200x630`);
    }
    covers++;
  }
  console.log(`  ok  ${covers} post cover(s): cover and card present, locked, sizes match`);

  /* Colour contrast. Every text colour must stay at or above 4.5:1 (WCAG AA
     for small text) against the background it sits on, in the default theme
     and in the prefers-contrast: more theme. Read from globals.css itself, so
     a change to any token is checked; a token this cannot find fails. */
  const css = readFileSync(path.join(process.cwd(), "src", "app", "globals.css"), "utf8");
  const themes: [string, string][] = [["default", css.slice(css.indexOf(":root {"))]];
  const moreAt = css.indexOf("@media (prefers-contrast: more)");
  if (moreAt === -1) throw new Error("globals.css has no prefers-contrast: more block");
  themes.push(["prefers-contrast: more", css.slice(moreAt)]);
  const tokenIn = (block: string, name: string) => block.slice(0, block.indexOf("}")).match(new RegExp(`--${name}:\\s*(#[0-9a-fA-F]{6})\\b`))?.[1];
  const defaults = themes[0][1];
  const TEXT_TOKENS = ["text-primary", "text-secondary", "text-tertiary", "violet", "cyan"];
  for (const [name, block] of themes) {
    const rootBlock = block.slice(block.indexOf(":root {"));
    const color = (token: string) => tokenIn(rootBlock, token) ?? tokenIn(defaults, token);
    const bg = color("bg");
    if (!bg) throw new Error(`globals.css (${name}): no --bg hex colour found`);
    for (const token of TEXT_TOKENS) {
      const fg = color(token);
      if (!fg) throw new Error(`globals.css (${name}): no --${token} hex colour found`);
      const ratio = contrastRatio(fg, bg);
      if (ratio < 4.5) throw new Error(`globals.css (${name}): --${token} ${fg} is ${ratio.toFixed(2)}:1 on --bg ${bg}, below 4.5:1`);
    }
  }
  console.log(`  ok  text colours are at least 4.5:1 on the background in ${themes.length} themes`);
} catch (e) {
  failed = true;
  console.error("validate-content: FAIL");
  console.error(`  ${e instanceof Error ? e.message : String(e)}`);
}

if (failed) process.exit(1);
console.log("validate-content: PASS (real site copy is valid)");

/** Pixel size from a JPEG's start-of-frame marker. Throws rather than guessing
    on anything it cannot read, so a truncated or mislabelled file fails. */
function jpegSize(buf: Buffer, name: string): { width: number; height: number } {
  if (buf.length < 4 || buf[0] !== 0xff || buf[1] !== 0xd8) throw new Error(`${name} is not a JPEG`);
  let i = 2;
  while (i + 1 < buf.length) {
    if (buf[i] !== 0xff) throw new Error(`${name}: malformed JPEG marker at byte ${i}`);
    const marker = buf[i + 1];
    if (marker === 0xff) {
      i += 1; // fill byte before a marker
      continue;
    }
    if (marker === 0xd9 || marker === 0xda) break; // end of image, or start of scan with no frame yet
    if (marker === 0x01 || (marker >= 0xd0 && marker <= 0xd7)) {
      i += 2; // markers with no length field
      continue;
    }
    if (i + 4 > buf.length) break;
    const length = buf.readUInt16BE(i + 2);
    if (length < 2) throw new Error(`${name}: malformed JPEG segment length at byte ${i}`);
    /* SOF0..SOF15 carry the size; C4 (Huffman), C8 (reserved) and CC (arithmetic) do not. */
    if (marker >= 0xc0 && marker <= 0xcf && marker !== 0xc4 && marker !== 0xc8 && marker !== 0xcc) {
      if (i + 9 > buf.length) break;
      return { height: buf.readUInt16BE(i + 5), width: buf.readUInt16BE(i + 7) };
    }
    i += 2 + length;
  }
  throw new Error(`${name}: no JPEG frame header found`);
}

/** WCAG 2 contrast ratio between two #rrggbb colours. */
function contrastRatio(a: string, b: string): number {
  const luminance = (hex: string) => {
    const [r, g, bl] = [1, 3, 5].map((i) => {
      const c = parseInt(hex.slice(i, i + 2), 16) / 255;
      return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
    });
    return 0.2126 * r + 0.7152 * g + 0.0722 * bl;
  };
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}
