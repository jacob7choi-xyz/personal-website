# Dependency advisory dispositions

Machine-enforced by `scripts/audit-check.mjs` against `.github/audit-allowlist.json`.
This file carries the reasoning; the allowlist carries the decisions the gate reads.

**Evidence date: 2026-12-05.** No accepted risk exceptions; the gate reports
zero advisories. When an exception is needed, every entry must carry an expiry,
because a risk acceptance without one becomes a permanent blind spot. On expiry
the gate fails until that entry is re-reviewed. That is intentional.

## How to read this

Three separate questions, deliberately not collapsed:

1. **Does the vulnerability exist in our tree?** Yes for everything listed here.
2. **Are its exploit preconditions satisfied by this application?** No, for every
   entry, under the assumptions below.
3. **Is the risk eliminated?** No. It is accepted, dated, and expiring.

Note that `npm audit --omit=dev` reports the **production dependency graph**,
which is not the same as code that runs when a visitor makes a request. `postcss`
is the clearest example: it is in the production graph but is a build-time
processor here. Dispositions below use execution phase, not npm's dev flag.

## Assumptions this disposition rests on

If any of these stops being true, **re-review immediately** rather than waiting
for expiry:

- No user-supplied content of any kind. No uploads, no CMS, no auth, no forms,
  and nothing that runs per request. All content is developer-authored:
  constants, plus posts written as MDX in `src/content/posts/` and compiled to
  React at build time (since 2026-12-05). The one route handler,
  `/writing/feed.xml`, is `force-static`: Next generates it once at build and
  serves it as a static file, and it reads no request data.
- No user-supplied or third-party CSS. Only first-party CSS, processed at build.
- `next.config.mjs` declares no `remotePatterns`, so `next/image` cannot be
  pointed at a remote or attacker-chosen image.
- Exactly one image asset, owned by this repository.
- Build inputs are trusted: the repository itself and the lockfile.
- No attacker-controlled glob patterns in lint or build configuration.

## Current dispositions

None, as of 2026-12-05. `.github/audit-allowlist.json` has an empty
`exceptions` array and `node scripts/audit-check.mjs` reports zero advisories.

An exception is used only when the dependency graph genuinely cannot select a
patched version. Check every parent's declared range before writing one, which
is the lesson recorded under 2026-09-11 below.

`npm audit fix --force` has in the past proposed `eslint-config-next` 14.2.35,
a major DOWNGRADE of the linter. Do not take it.

### Why not force the versions with `overrides`

Considered and rejected for now. Pinning a transitive dependency out from under a
framework makes us the owner of a compatibility contract we cannot test as
thoroughly as the framework does. Security-first does not mean driving a scanner
count to zero at any cost. If an advisory here becomes request-time reachable, an
override becomes justified and must then be verified by build and by rendering,
not merely by a green audit.

### Resolved since this document was written

**2026-12-05: twelve advisories cleared by in-range updates; the minimatch
exception removed.** By this date the gate reported 12 distinct advisories, one
critical, and `next build` on 16.4.3 stopped itself with a `SecurityFatalError`
from Next's own upgrade check (`next/dist/lib/upgrade/nudge.js`), so no deploy
could succeed. None needed an exception:

- Next.js, seven moderate (GHSA-7qx7-33qx-rqx2, -f3mh-rxg3-f5g2,
  -mfr8-8qww-v76h, -pc58-hwjq-p385, -rhh4-g77r-r9qj, -vc7v-qv4w-wrv8,
  -vvgp-ww4w-46vf), all patched in 16.4.5; `next` and `eslint-config-next`
  moved together to 16.4.6. Preconditions checked against the code on this
  date: no `use cache`, `unstable_cache` or Cache Components; no edge runtime,
  middleware/proxy, Server Actions or cookie handling; no `remotePatterns`, no
  `dangerouslyAllowSVG` and no SVG under `public/`; hosted on Vercel, not
  self-hosted. So no identified exploit path under these assumptions; patched
  regardless.
- `cross-spawn` GHSA-ghv9-86vm-4v8m (critical), GHSA-m6qr-m48x-3xhh and
  GHSA-w3gc-668g-rf8f (high), all Windows-only command or argument injection.
  Its only path is `eslint`, whose `^7.0.6` admits the patched 7.1.x; 7.0.6 ->
  7.1.2. Lint time only, but critical is never exceptable, and it was fixable in
  range.
- `minimatch` GHSA-g3hv-75wg-m249 (the exception accepted 2026-11-08) and
  GHSA-c859-jr93-m5j4 (new), patched in 11.0.1 and 11.0.8. eslint 10.16.0,
  `@eslint/config-array` 0.23.7 and `@typescript-eslint/typescript-estree`
  8.74.0 now declare `^11`, so eslint moved to 10.16.0 and `typescript-eslint` to
  8.74.0 (within `eslint-config-next`'s `^8.56.0`). `npm ls minimatch` then
  shows only 11.0.10 and 3.1.5, which is outside both affected ranges. The
  exception was deleted. Because minimatch decides which files lint reads, the
  linted file list was compared before and after (23 files, identical), the
  enabled rule count (62 before and after), and one planted violation each in
  `src/` and `scripts/` was caught. minimatch 11.0.10 brings one new package,
  `@isaacs/nonrecursive-glob-match` 1.1.0: published by minimatch's author
  (`isaacs`), BlueOak-1.0.0 like minimatch, no dependencies, no install
  scripts, first published 2026-10-26; its npm record lists no repository URL.
  `npm audit signatures` verified all 367 installed packages; its shipped code
  uses no child processes, network, filesystem or eval (grep of `dist/`). The
  2026-11-08 exception had been accepted because no patched 10.x was selectable
  and minimatch defaults `optimizationLevel` to 1 with no caller raising it.

Advisory identities went from 12 to zero, with none new.

**2026-10-29: GHSA-mrhx-c7xc-m3w5 (`zod`) cleared by an in-range update, and
the `braces` exception removed after GitHub withdrew its advisory.** Both
showed up as a failing gate on every branch (main's weekly scheduled run on
2026-10-26, then the Dependabot PRs on 2026-10-29), from changes to GitHub's
advisory database on 2026-10-23 rather than from any change here.

- `zod` (high, memory exhaustion while validating oversized array input,
  affected below 4.6.6). Its only path is lint tooling: `eslint-config-next` ->
  `eslint-plugin-react-hooks` 7.1.1, which declares `zod` `^3.25.0 || ^4.0.0`,
  so the patched 4.6.7 was selectable without an override. `npm update zod`
  changed exactly one lockfile entry, 4.4.3 -> 4.6.7. Exploit precondition:
  attacker-supplied input reaching a zod array schema; here zod only validates
  developer-authored lint configuration, so no identified exploit path.
  Upgraded rather than excepted, because a selectable patch existed.
- `braces` GHSA-vfj7-8cjw-p6xm was withdrawn on 2026-10-23 ("not a practically
  exploitable vulnerability", GitHub `/advisories/GHSA-vfj7-8cjw-p6xm`). braces
  3.0.3 is still installed through `@next/eslint-plugin-next` -> `fast-glob`
  3.3.1 -> `micromatch`; only the advisory changed. Its exception (accepted
  2026-10-07, renewed 2026-10-17 to expire 2026-12-07) was deleted because the
  gate fails on an unused entry, which would otherwise be dormant suppression
  authority.

Advisory identities went from two reported (one approved, one new) to zero,
with none new.

**2026-10-16: GHSA-rj75-hqrm-r3gf (`postcss-selector-parser`) cleared by the
Tailwind 4 migration.** Its only paths were `tailwindcss` 3 and that package's
`postcss-nested`, and no 3.x release could select the fixed 7.1.6. Tailwind 4
depends on neither, and `npm ls postcss-selector-parser` is empty afterwards, so
the package is gone from the tree rather than patched in it. Its exception was
deleted in the same change, because the gate fails on an unused entry. Advisory
identities went from two to one with none new: no advisory for `tailwindcss` or
`@tailwindcss/postcss` in GitHub's global database or on the
`tailwindlabs/tailwindcss` repository on that date. The migration adds native
build-time binaries (`@tailwindcss/oxide`, `lightningcss`) through per-platform
optional dependencies, with no install scripts in any of the new packages.

**2026-10-15: three Next.js advisories the gate could not yet see.** Next.js
16.4.1 (released 2026-10-14) fixes GHSA-673q-mjm6-r5xr (critical, RCE in
`use cache` functions returning typed arrays), GHSA-2464-fhr4-w9xw (critical,
RCE in the Image Optimization API with SVG files on glibc Linux) and
GHSA-p3m5-59mp-jv5r (high, CPU denial of service through Server Actions). All
three list `next` up to 16.4.0 as affected, so the deployed 16.3.8 was in range.

On the day of the upgrade all three returned 404 from GitHub's global advisory
database, which is what `npm audit` reads, so the gate reported PASS while the
installed version was affected. They were found by reading the release notes
and the advisories on the vercel/next.js repository. This is the trust boundary
stated below made concrete: the gate is only as current as the registry, and a
vendor can publish a fix days before the database ingests it.

Exploit preconditions, checked against the code: no `use cache` or Cache
Components; no Server Actions (`use server`); no SVG in `public/`, no
`remotePatterns` and no `dangerouslyAllowSVG`, and the live optimizer answers
an SVG request with 400. So no identified exploit path under these
assumptions. Patched immediately regardless, because two are critical and the
advisory text recommends upgrading even without matching code.

**2026-10-07: a critical `next/og` RCE and eleven others cleared by upgrade.**
The weekly scheduled scan on `main` failed on 2026-10-05, and by 2026-10-07 the
gate reported 14 distinct advisories, including GHSA-vcvr-r3jv-pc5j: RCE in the
Node `ImageResponse` from `next/og` (CVSS 4.0 9.5, fixed in 16.3.6). Seven more
Next.js advisories published 2026-10-07 are fixed in 16.3.8, so 16.3.8 was taken
as the smallest version clearing all eight.

Reachability was established before patching rather than assumed, because this
site does use `ImageResponse`. The advisory requires attacker-controlled values in
SVG content, attributes or styles. `src/app/opengraph-image.tsx` reads no params,
search params or request data, is prerendered as static content, and production
served it from cache with a body byte-identical with and without an injected
query string. So: no identified exploit path. It was patched anyway, because
`critical` is never exceptable and the gate blocked every merge.

`next` and `eslint-config-next` moved together to 16.3.8. Four more closed by
in-range updates, each admitted by its parent's declared range: `sharp` 0.35.5
(GHSA-wq5f-xc86-pv6w), `source-map-js` 1.2.2 (GHSA-68fv-2mgg-jv7q), and
`brace-expansion` 1.1.21 and 5.0.12 (three advisories). Advisory identities went
from 14 to 2 with none new. The two survivors are the current dispositions above.

**2026-09-11: every remaining disposition cleared by upgrade.** Two critical
Next.js advisories were published on 2026-09-08: GHSA-2xp9-vwfh-vxw4,
unauthenticated RCE in the Image Optimization API when AVIF files are used, and
GHSA-p293-qw3h-jr36, unauthenticated RCE on Windows-hosted servers at CVSS 9.0.
Only the first is reachable on this deployment, since Vercel is Linux and the
site does serve an optimised image. Neither was exceptable in any case: the
policy refuses to approve `critical` at any severity ceiling, so the only route
was the patch. Moving `next` 16.2.12 to 16.3.4 closed both and pulled newer
`postcss` and `sharp` along with it, which retired all four exceptions this file
previously listed.

Three findings survived that upgrade and were then closed by in-range updates
rather than by exception, because each parent's declared range already admitted
the patched version:

| Advisory | Package | Was | Now | Admitted by |
|---|---|---|---|---|
| GHSA-2v37-7h3g-55p8 | nanoid | 3.3.16 | 3.3.19 | `postcss` declares `^3.3.16` |
| GHSA-2883-xcg3-v3hh | js-yaml | 4.3.1 | 4.3.2 | `@eslint/eslintrc` declares `^4.3.0` |
| GHSA-w9m9-85wc-3x92 | postcss-selector-parser | 6.1.2 | 6.1.4 | `tailwindcss` declares `^6.1.2` |

The general lesson is worth recording, because an earlier revision of this file
reasoned its way to a written exception for advisories in exactly this shape:
**check the parent's declared range before drafting a disposition.** All three
were already satisfiable by `npm update`, needing no `overrides` and no risk
acceptance. An exception is the right instrument only when the graph genuinely
cannot select a patched version. That was true of the old `postcss` and `sharp`
entries when they were written, and it is precisely what stopped being true here.

**GHSA-mh99-v99m-4gvg (`brace-expansion`)** was accepted as dev-and-CI-only. On
2026-07-31 a lockfile refresh, carried in an unrelated `framer-motion` update,
pulled `brace-expansion` to **5.0.8**, the patched version, and npm stopped
reporting it. Its exception was removed the same day.

Worth recording how that surfaced: nobody noticed by reading the diff. The gate
failed with `E_UNUSED`, because an exception that no longer matches a reported
advisory is dormant suppression authority: if a future dependency change
reintroduced the advisory, the stale entry would have suppressed it silently with
no human re-review. The friction was the point.

### The ESLint 8 chain, resolved

This file used to explain why the ESLint 8 toolchain findings stayed open:
clearing them meant a real migration to ESLint 9 and flat config, not a version
bump. That migration shipped on 2026-07-31 in `3ccbcdd`, and the last survivor of
the chain, `js-yaml`, closed on 2026-09-11. The durable half of the argument
still stands and is why the note is kept: dev dependencies remain in the threat
model, because they execute during install, lint, build and CI. Their correct
priority is lower, never zero.

## Controls

| Control | Where | What it catches |
|---|---|---|
| Pre-merge gate | `push` and `pull_request` in `.github/workflows/ci.yml` | Stops a change from shipping while an unapproved advisory exists |
| Scheduled scan | weekly `schedule` in the same workflow | Environmental drift: an advisory published, or an exception expiring, on a day with no commits |
| Fail-closed evaluator | `scripts/audit-check.mjs` | Unreachable registry, malformed output, schema drift **including an advisory object whose shape it does not recognise**, unknown advisory, expired or exceeded exception, unused exception, any critical |
| Counter cross-check | same script, `crossCheck()` | Parser drift hiding findings npm is itself reporting: `metadata.critical > 0` fails unconditionally, and any contradiction between npm's counters and the parsed advisory list is indeterminate. **Not an independent oracle:** both views come from the same audit document, produced by the same npm process from the same registry data |
| Graph completeness | same script, `assertViaGraphResolves()` | `via` is a graph, not a list. Every reported vulnerable package must resolve to an advisory object, so an unexplained component cannot hide behind existing references and consistent counters |
| Fixture-mode coupling | `parseArgs()` | `--now` and a custom `--allowlist` are rejected without `--input`, so a live audit can never be evaluated under fictional policy time or a substituted policy |
| Evaluator tests | `scripts/audit-check.test.mjs` | The ways the gate itself could wrongly pass: malformed and truncated documents, unsupported report versions, unrecognised advisory shapes, counter contradictions, meta-vulnerability graph failures, allowlist integrity, expiry boundaries, and argument misuse. Each case asserts a specific failure code, and legitimate inputs are covered too so the suite also proves the gate is not over-strict. CI prints the current count; it is deliberately not written down here |

### Policy semantics worth knowing before editing the allowlist

- **`expires` is EXCLUSIVE**, evaluated at 00:00 UTC. An exception applies while
  `now < expires`, so the listed date is the first day it no longer suppresses.
  Proven by fixtures 1ms either side of the boundary, not just asserted.
- **`expires` must be a real calendar date.** A regex plus a NaN check is not
  enough: JavaScript silently normalises impossible days in this format, verified
  as `2026-02-31 -> 2026-03-03`, `2026-02-29 -> 2026-03-01` (2026 is not a leap
  year) and `2026-04-31 -> 2026-05-01`. A reviewer could therefore write one
  expiry and the policy would quietly use another. The value is round-tripped
  back to a string, so no security rule here depends on a date parser correcting
  human input.
- **Every failure carries a stable machine code** (`E_UNAPPROVED`, `E_EXPIRED`,
  `E_UNUSED`, `E_CRITICAL`, `E_ALLOWLIST_DUPLICATE`, `E_AUDIT_ADVISORY_SHAPE`,
  `E_ORACLE_MISMATCH`, and so on). Fixtures assert the code, so a test cannot pass
  because the wrong control fired.
- **An unused exception is FATAL, not hygiene.** Every entry must match a
  currently reported advisory. An unused but unexpired entry is dormant
  suppression authority: if a dependency change reintroduced the advisory it would
  be suppressed again with no human re-review. When an advisory disappears,
  delete its entry. Expect CI to go red until you do; that friction is the point.
- **An exception is IDENTIFIED by advisory + package.** One policy record per
  GHSA/package, which is why duplicates are rejected: a lookup over duplicates
  would make the policy order-dependent. Maximum approved severity and exclusive
  expiry are **constraints on** that record, not part of its identity. Do not
  treat "same GHSA and package, different expiry" as a legitimate second key.
- **`via` is a graph and must resolve, not merely reference.** Every reported
  package has to reach at least one advisory object. A cycle (`A -> B`, `B -> A`)
  with no advisory in that component previously passed, because every reference
  existed and the aggregate counters agreed, while the component was entirely
  unexplained. The rule was checked against the then-current dependency tree
  before adoption, confirming every reported package already resolved, so it was
  not introduced on the assumption that real output would satisfy it.
- **The npm audit report version is pinned.** Every assumption in the evaluator is
  written against version 2. A future version could keep these field names and
  change their semantics, and evaluating it under version 2 assumptions is exactly
  the silent misinterpretation this gate exists to prevent, so a version bump
  fails closed and forces the parser to be re-read.

**A note on this document:** it deliberately avoids recording counts, whether of
test cases, advisories, or dependency-graph edges. Those change with every
lockfile update without changing any security property, and a stale count in a
security document is worse than no count. State the invariant; let the tooling
report the number. (This file previously said "29 cases" while the suite had grown
past it, which is exactly the failure mode.)
- **An advisory object the parser cannot read is indeterminate, never clean.**
  Verified: the previous revision of this gate reported "0 distinct advisories,
  PASS" on a document where npm was reporting one high vulnerability, because it
  silently skipped an advisory object with an unfamiliar shape. That was a false
  green, and it is what the nested schema assertions and the counter oracle exist
  to prevent.

### Trust boundary: npm registry audit data is a trusted external input

The gate can prove the report it received is well-formed and that every finding is
either unapproved or covered by an unexpired exception. It cannot prove the report
is **true**. If the registry returned a syntactically valid but incomplete or
falsified advisory set, no amount of local parsing would detect it.

That is an inherent oracle assumption, named rather than solved. Building a second
independent scanner (OSV, GitHub Advisory API) to cross-check would be
disproportionate for a static portfolio. Dependabot provides some ecosystem
diversity but is not a synchronous second oracle for this gate.

Related runtime assumption: **npm itself is part of this control's contract.**
`.nvmrc` pins a Node major, and npm patches float within it, which is deliberate
(freezing npm to stabilise a JSON shape would trade a security-patching problem
for a parsing convenience). Schema drift is absorbed by failing closed on anything
unrecognised, so a new npm becomes a loud investigation, never a silent pass.

### Threat model limit: the gate is in-repo

Branch protection makes this check a precondition for `main`, which is strong
against accidental dependency drift, forgotten audits, expired waivers and routine
Dependabot changes. It is **not** an independent trust boundary against a change
that edits the gate itself: a pull request can modify `scripts/audit-check.mjs` or
`.github/audit-allowlist.json`, and the check then evaluates the modified policy.

For a single-maintainer repository where every change is self-reviewed, that is
accepted rather than solved. `.github/CODEOWNERS` marks the security-relevant paths
so review is required on them if collaborators ever appear. Building an external
policy service would be disproportionate here.

Scheduled workflows on public repositories can be disabled after 60 days without
activity, so **the pre-merge gate remains authoritative**. The schedule is
detection, not enforcement: a failing scheduled scan does not and must not
undeploy anything, it reports that the threat environment changed after the code
was accepted.

**The audit workflow stays read-only** (`permissions: contents: read`). Do not
add deployment credentials or a deploy hook to it for any reason. A scheduled
audit, a scheduled build, and a scheduled production deployment are three
different things with three different privilege requirements, and only the first
belongs here.

**The npm CLI is part of this control's contract.** CI takes its Node major from
`.nvmrc`, and patch releases of Node and the bundled npm float within that major,
which can change the audit JSON shape. That
is handled by asserting the schema and failing closed on anything unrecognised, so
version drift becomes a loud investigation rather than a silent "no
vulnerabilities found". Do not relax that assertion to reduce noise.

If the registry is unreachable the gate fails, by design: not being able to
determine safety is not the same as being safe. The escape hatch for a genuine
outage is a deliberate, attributable administrative bypass, never an environment
variable that silently disables the check.

## Re-review triggers

The gate is itself a trigger: a new advisory fails CI on the next push or the next
weekly scan, and each current exception fails it on expiry. These remain the
changes that should prompt a deliberate re-read of the assumptions above, rather
than waiting for a scanner to speak first:

- A dependency upgrade that changes which version of `next`, `postcss`, `sharp`
  or the lint toolchain is installed.
- Any change to `next.config.mjs`, especially adding `remotePatterns` or image
  configuration.
- Introducing user-supplied content, uploads, forms, request-time route
  handlers, Server Actions or auth.
- Introducing third-party or user-supplied CSS.
- Any advisory here being reported at a higher severity, or through a new
  dependency path.
- Any glob pattern or CSS selector starting to come from somewhere other than
  developer-authored files in this repository. The current exception rests on
  that.
