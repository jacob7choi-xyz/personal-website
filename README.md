# Jacob J. Choi, Personal Portfolio

> **"Melos contra mundum"**

[![Next.js](https://img.shields.io/badge/Next.js-16-black?style=for-the-badge&logo=next.js)](https://nextjs.org/)
[![TypeScript](https://img.shields.io/badge/TypeScript-5-blue?style=for-the-badge&logo=typescript)](https://www.typescriptlang.org/)
[![Framer Motion](https://img.shields.io/badge/Framer_Motion-14-pink?style=for-the-badge&logo=framer)](https://www.framer.com/motion/)
[![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS-4-38B2AC?style=for-the-badge&logo=tailwind-css)](https://tailwindcss.com/)

## Live

**[jacobjchoi.com](https://www.jacobjchoi.com/)**

---

## About

A single scrolling page with a small posts section, editorial and content first, built around one idea: AI engineer and musician as the same person. Building an AI tumor board system at The Jackson Laboratory. Admitted to Juilliard for viola.

Six numbered sections after the hero. No slideshow, no dashboard, no filler.

### Design

- **Warm near black background** (`#12110E`) with a faint iridescent vignette
- **Iridescent accent sweep**, coral to green to teal to blue (`#FF9E8A`, `#54E09C`, `#2FD2CE`, `#36ADEE`), used for the name, the waveform, and the signature
- **Two accent tokens** map to the two identities: green `#45DD9E` for the musician, teal `#36C5E6` for the engineer
- **Warm off white text** (`#ECE8E1`) on a warm gray body (`#9A958C`)
- **Two voices in the type**: Geist and Geist Mono, one family, for the name, body text, labels and metadata; Fraunces serif for the title line, the motto and item titles
- **An audio waveform** as the connective motif, a deterministic sum of sines drawn once on load
- **A self drawing cursive signature** as the footer copyright mark
- **Seasonal weather in the margins**, following the calendar in Maine: snow in winter, cherry blossom petals in spring, fireflies in summer, falling maple and oval leaves in autumn. Each season starts at midnight in Maine on the day of its equinox or solstice, from the US Naval Observatory's dates for 2027 to 2041; other years use March 20, June 21, September 22 and December 21, which can be a day off. Drawn on a canvas behind the page, only where the side margins are at least 120px wide. Each frame clears the weather from every top-level block of the page, so it stays out from behind text and images; check-render samples the canvas pixels behind them. Its drawing code is a separate chunk, fetched once the browser is idle. In `next dev`, `?season=winter|spring|summer|autumn` previews a season

Design tokens are CSS custom properties in `src/app/globals.css`. Tailwind handles layout, not color.

Typography is one class per role, also in `globals.css`: `.lead`, `.body-copy`, `.item-title`, `.meta`, `.eyebrow` and `.pill`, each combined with `.serif` or `.mono` for the family. Add or change a role rather than setting a one-off size at a call site.

### Page structure

| Section | Content |
|---------|---------|
| Hero | Headshot, name, AI Engineer x Musician, motto, waveform, lead paragraphs |
| I. Currently | Current role and degree |
| II. Projects | Projects with descriptions and tech tags |
| III. Past Life | Prior professional and research experience |
| IV. Honors & Credentials | Certifications and awards |
| V. Beyond Work | Entrepreneurship competitions and performance history |
| VI. Contact | Email and social links |

### Accessibility

- `prefers-reduced-motion`: every animation jumps straight to its final state, with no movement. Content never depends on an animation finishing, with JavaScript disabled too. Enforced in CI by `npm run check:render`, which renders the built site in headless Chrome under reduced motion, without JavaScript and with normal motion, and fails if any section is not fully visible
- `prefers-contrast: more` (the system "Increase contrast" setting) switches to brighter text tokens on a pure black background
- The seasonal weather stays off under reduced motion, increased contrast and forced colours, is not printed, and is hidden from assistive technology. It is kept out from behind text because the tertiary text colour has almost no contrast headroom: a snowflake at 1% opacity behind it would take it from 4.55:1 to 4.48:1
- Print styles strip backgrounds and force black text, including the gradient name
- Semantic landmarks, a real `h1` to `h3` hierarchy, `aria-label` on every section
- Visible focus rings on all interactive elements
- Icons and arrows are inline SVG, never glyph characters

---

## Tech Stack

| Category | Technology |
|----------|-----------|
| Framework | Next.js 16 (App Router) |
| Language | TypeScript 5 (strict mode) |
| Linting | ESLint 10 with flat config (`eslint.config.mjs`) |
| Styling | Tailwind CSS 4 with CSS custom properties |
| Animations | Framer Motion 14 |
| Icons | react-icons |
| Fonts | Geist, Geist Mono, Fraunces, self hosted via `next/font` |
| SEO | Generated `robots.txt`, `sitemap.xml`, and link preview card |
| Telemetry | Vercel Speed Insights |
| Deployment | Vercel |

---

## Quick Start

```bash
git clone https://github.com/jacob7choi-xyz/personal-website.git
cd personal-website
npm install
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

```bash
npm run build     # Production build
npm run start     # Serve production build
npm run verify    # Everything CI runs, chained fail-closed
```

`npm run verify` is the canonical local gate. It chains lint, type check, the
annotated-text compiler tests, the post-link rule tests, the post ordering tests, the seasonal backdrop tests, real-content validation, the asset provenance lock,
signature reproducibility, the advisory-gate self-tests, the build, the rendered
visibility check, and the live dependency advisory gate. The rendered check needs
a local Chrome or Chromium (or `CHROME_PATH`); without one it fails rather than
skipping. CI invokes these same npm scripts rather than
duplicating the commands, so the shared steps cannot drift apart. CI is not a
strict superset in the other direction either: it additionally runs
`node --check` over the policy engine, which `npm run verify` does not.

Stop the dev server before running a production build. Building while `next dev` is live corrupts the `.next` cache.

---

## Project Structure

```
.github/workflows/ci.yml        # The gate: lint, types, tests, provenance, build, rendered check, advisories
docs/AUDIT-2026-07.md           # Canonical audit record
docs/adr/                       # Architecture decision records
public/                         # Headshot; images/ holds post cover artwork
scripts/
├── generate-signature.cjs      # Offline generator for the signature paths
├── GreatVibes.ttf              # Font it reads
├── GreatVibes-OFL.txt          # Its licence, which must travel with the font
├── GreatVibes-PROVENANCE.md    # Where the font came from, pinned upstream and hashes
├── asset-provenance.json       # Recorded hashes for the committed third-party fonts, licences and post cover images
├── verify-provenance.mjs       # Asset lock: committed files must match the record
├── audit-check.mjs             # Fail-closed dependency advisory gate
├── audit-check.test.mjs        # Adversarial fixtures for that gate
├── check-render.mjs            # Headless Chrome: every section visible under reduced motion, without JS and in print; no wrapping at 320px; the name and title line fit on the first screen of a phone held sideways, and the page fills the strip beside its camera cutout with its content kept clear of it; no content past the right edge; site bar links land on ids that exist; the open phone menu stays on screen, closes on Escape and when Tab leaves it, and only one site nav is exposed at a time; post pages render, with a loaded and credited cover where one is set, and each post's link preview card is checked against its cover or the site card, and the footer's Substack link opens safely in a new tab; the seasonal backdrop picks the right season for the date, draws only in the margins (no lit pixel behind any text or image, read from the canvas), survives a long scroll, keeps its place when the window resizes, runs on every post page as well as the home page, ignores the development-only season preview, and stays off on narrow screens, under reduced motion, increased contrast and forced colours, without JavaScript and in print, and turns off when reduced motion is switched on with the page open
└── validate-content.ts         # Validates the real site copy: annotations, every link, non-empty lists, posts (slugs, dates, files, cover and card images)
src/
├── app/
│   ├── layout.tsx              # Root layout, metadata, canonical, no-JS and print fallbacks, Speed Insights
│   ├── page.tsx                # Server component: computes the build year, renders HomeContent
│   ├── HomeContent.tsx         # The page itself, all sections
│   ├── fonts.ts                # next/font declarations, self hosted at build time
│   ├── favicon.ico             # 16, 32 and 48px; Next serves it at /favicon.ico and links it
│   ├── opengraph-image.tsx     # Link preview card, generated at build time (colours hand copied from globals.css, except the sweep)
│   ├── robots.ts               # Generates /robots.txt
│   ├── sitemap.ts              # Generates /sitemap.xml (home page and every post)
│   ├── posts/
│   │   ├── [slug]/page.tsx     # One post, prerendered at build; only listed slugs exist
│   │   ├── [slug]/opengraph-image.tsx # Each post's link preview card: its cover crop, or the site card
│   │   └── feed.xml/route.ts   # RSS feed, generated once at build (force-static)
│   └── globals.css             # Design tokens, component classes, a11y and print
├── assets/
│   ├── Fraunces-Display600.ttf # Static instance for the preview card, committed with its OFL licence
│   ├── Fraunces-OFL.txt
│   ├── Geist-Medium.ttf        # Upstream static file for the name on the preview card, unmodified
│   └── Geist-OFL.txt
├── components/
│   └── Global/
│       ├── SeasonalBackdrop.tsx # Canvas behind every page; picks the season, loads the weather once idle
│       ├── SignatureMark.tsx   # Self drawing footer signature
│       └── SiteHeader.tsx      # Site bar: name, About/Work/Posts/Contact, a native <details> menu on phones
├── content/
│   └── posts/                  # Post bodies as MDX, plus index.ts naming each one
├── mdx-components.tsx          # How post bodies render; links must be https or on-site
├── mdx-components.test.tsx     # Direct tests for the post link rule
├── lib/
│   ├── annotated-text.ts       # Compiles bio prose plus annotations into typed segments
│   ├── annotated-text.test.ts  # Direct tests for that compiler
│   ├── heading-id.ts           # Section ids for post headings, shared by rendering and validation
│   ├── seasons.ts              # The season for a date in Maine, from the US Naval Observatory's equinox and solstice days
│   ├── seasons.test.ts         # Direct tests for the lookup: every boundary through 2041, midnight in Maine versus UTC
│   ├── weather.ts              # The four looks and the draw loop, kept to the margins
│   ├── weather.test.ts         # Direct tests for the margin geometry
│   └── sweep.ts                # The iridescent gradient stops, shared by every TS renderer
└── constants/
    ├── index.ts                # Barrel exports
    ├── socials.ts              # personalInfo, socialLinks, bio prose and its annotations
    ├── experience.ts           # currentExperience, pastExperience, achievementGroups, projects, certifications, awards
    ├── posts.ts                # Each post's slug, title, date and summary
    ├── posts.test.ts           # Direct tests for the post ordering
    ├── site.ts                 # SITE_URL, the one copy of the site address in code
    └── signature.ts            # Generated signature paths, do not hand edit
```

## Content

Site content lives in `src/constants/`. Edit those files to update the page. The
arrays carry explicit types checked with `satisfies`, so a malformed entry fails
the type check rather than rendering wrong.

The hero bio is prose with **annotations co-located beside it**: the coloured
phrases and inline links are declared next to the text they refer to, not hidden in
a component. Each annotated phrase must appear exactly once, ranges may not
overlap, links must be real `https` URLs, and accents come from a closed
vocabulary. Reword an annotated phrase without updating its annotation and the
build fails naming the phrase, instead of silently dropping the highlight.

## Posts

Posts live at `/posts/<slug>` and are listed in a Posts section on the home
page, which only appears once there is a post. Each post is three small pieces,
and `npm run validate:content` fails if they disagree:

1. `src/constants/posts.ts`: its slug, title, date (YYYY-MM-DD) and summary.
2. `src/content/posts/<slug>.mdx`: the body, starting at `##` headings (the
   title comes from `posts.ts`).
3. One line in `src/content/posts/index.ts` importing that file.

A post can also have cover artwork: a `cover` entry in `posts.ts` naming an
image in `public/images` and a pre-cropped 1200x630 version for its link
preview card, both recorded in `scripts/asset-provenance.json`. The cover shows
under the date and is credited at the end of the post. A post without one uses
the site card as its preview.

Bodies are compiled to React components at build time by `@next/mdx`, so no post
reaches the page as an HTML string. A link in a post must be `https`, a path on
this site or an in-page anchor; anything else fails the build, including a
path such as `//host` that starts with `/` but resolves to another site. Each `##` and `###` heading gets an id from its text, so a section can be
linked to, and two headings in one post that would share an id fail
validation. Each post gets its
own title, description, canonical URL and link preview, an entry in
`sitemap.xml`, and an item in the RSS feed at `/posts/feed.xml`. Its footer
links home, to the feed, and to the Substack edition.

## Signature

The footer copyright mark is a cursive signature that writes itself on scroll, the same two steps as the header on the GitHub profile: the outline is written left to right at a constant pen speed, then the colour fill sweeps in. `src/constants/signature.ts` is a generated artifact, the signature's 21 pieces (letter contours, connectors bridging the word gaps, the flourish) as SVG paths traced from the Great Vibes font, in writing order. The generator simplifies each piece with Ramer-Douglas-Peucker at a tolerance of 0.4 units and rounds to whole units; against the previous unsimplified path the largest measured difference was 1.31 units, about 0.14 CSS px at the footer's 32px height. The browser ships the path strings only, no font and no library at runtime. Each piece is its own path with `pathLength="1"` and an animated `stroke-dashoffset`; the fill is revealed by a mask. Both are CSS transitions, triggered by an `IntersectionObserver`.

Regenerate with `NODE_PATH=./node_modules node scripts/generate-signature.cjs`. Everything it needs is in the repository: `opentype.js` is a declared dev dependency and the Great Vibes font is committed alongside its OFL licence, so a fresh clone reproduces the committed paths byte for byte.

---

## Contact

**Jacob J. Choi**
- **Email**: [jacob77choi@gmail.com](mailto:jacob77choi@gmail.com)
- [LinkedIn](https://www.linkedin.com/in/jacobjchoi/) / [GitHub](https://github.com/jacob7choi-xyz) / [Website](https://www.jacobjchoi.com/)

---

## License

[MIT](LICENSE)
