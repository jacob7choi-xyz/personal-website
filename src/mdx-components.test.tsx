/**
 * Tests for how post bodies render (mdx-components.tsx): the link rule and
 * heading ids.
 *
 * A link in a post is checked by nothing else, and with zero posts published
 * the build never renders one, so a passing build says nothing about this rule.
 * It is exercised directly here instead, through the same component map
 * @next/mdx uses.
 *
 * Same approach as annotated-text.test.ts: no framework, run by tsx so the
 * path aliases resolve the way the application resolves them.
 *
 *   npm run test:post-links
 */

import type { ComponentType, ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
/* @next/mdx requires the export to be named useMDXComponents, but it is not a
   hook: it returns a constant map and uses no React state. Imported under a
   plain name so it can be called outside a component. */
import { useMDXComponents as getMDXComponents } from "./mdx-components";
import { duplicateHeadingIds, headingIdsInMdx } from "@/lib/heading-id";

const components = getMDXComponents();
const A = components.a as ComponentType<{ href?: string; children?: ReactNode }>;
const H1 = components.h1 as ComponentType<{ children?: ReactNode }>;
const H2 = components.h2 as ComponentType<{ children?: ReactNode }>;
const H3 = components.h3 as ComponentType<{ children?: ReactNode }>;

let failed = 0;

function expectRejected(what: string, href: string | undefined) {
  try {
    const markup = renderToStaticMarkup(<A href={href}>t</A>);
    failed++;
    console.log(`  FAIL ${what}: accepted ${JSON.stringify(href)} and rendered ${markup}`);
  } catch (e) {
    console.log(`  ok   ${what}: rejected (${(e as Error).message})`);
  }
}

function expectRendered(what: string, href: string, expected: string) {
  let markup: string;
  try {
    markup = renderToStaticMarkup(<A href={href}>t</A>);
  } catch (e) {
    failed++;
    console.log(`  FAIL ${what}: threw on ${JSON.stringify(href)} (${(e as Error).message})`);
    return;
  }
  if (markup !== expected) {
    failed++;
    console.log(`  FAIL ${what}`);
    console.log(`       expected: ${expected}`);
    console.log(`       got:      ${markup}`);
    return;
  }
  console.log(`  ok   ${what}`);
}

console.log("post links: paths that start with / but leave the site");
/* Browsers and the WHATWG URL parser treat "\" as "/" in https URLs and strip
   tabs and newlines, so all three resolve to another host. */
expectRejected("protocol-relative", "//evil.example/x");
expectRejected("backslash after the slash", "/\\evil.example/x");
expectRejected("tab between the slashes", "/\t/evil.example");
expectRejected("newline between the slashes", "/\n/evil.example");

console.log("post links: anything that is not https");
expectRejected("http", "http://example.com");
expectRejected("javascript", "javascript:alert(1)");
expectRejected("data", "data:text/html,x");
expectRejected("mailto", "mailto:someone@example.com");
expectRejected("credentials in an https URL", "https://u:p@example.com");
expectRejected("missing scheme", "www.example.com");
expectRejected("relative path without a leading slash", "posts/x");
expectRejected("empty href", "");
expectRejected("no href", undefined);

console.log("post links: the error names the post link, not the bio compiler");
/* The https rule is shared with the bio (parseHttpsUrl), whose errors start
   "Annotated text:". A build failing on a post should say it was a post link. */
function expectPostLinkError(what: string, href: string) {
  try {
    renderToStaticMarkup(<A href={href}>t</A>);
    failed++;
    console.log(`  FAIL ${what}: accepted ${JSON.stringify(href)}`);
  } catch (e) {
    const message = (e as Error).message;
    if (!message.startsWith(`post link ${JSON.stringify(href)}`) || message.includes("Annotated text")) {
      failed++;
      console.log(`  FAIL ${what}: message does not name the post link: ${message}`);
      return;
    }
    console.log(`  ok   ${what}`);
  }
}
expectPostLinkError("http", "http://example.com");
expectPostLinkError("credentials", "https://u:p@example.com");
expectPostLinkError("missing scheme", "www.example.com");

console.log("post links: allowed forms");
expectRendered("in-page anchor", "#a-section", '<a class="ink-link" href="#a-section">t</a>');
expectRendered("path on this site", "/posts/x", '<a class="ink-link" href="/posts/x">t</a>');
expectRendered("home page anchor", "/#about", '<a class="ink-link" href="/#about">t</a>');
expectRendered("query and fragment kept", "/x?y=1#z", '<a class="ink-link" href="/x?y=1#z">t</a>');
expectRendered("path rendered in resolved form", "/a/../b", '<a class="ink-link" href="/b">t</a>');
expectRendered(
  "https opens in a new tab with the site's rel",
  "https://example.com/a?b=1",
  '<a class="ink-link" href="https://example.com/a?b=1" target="_blank" rel="noopener noreferrer">t</a>'
);

console.log("headings");
try {
  renderToStaticMarkup(<H1>t</H1>);
  failed++;
  console.log("  FAIL an h1 in a post body rendered; the page title is the only h1");
} catch {
  console.log("  ok   an h1 in a post body throws");
}

console.log("heading ids");
/* Post headings get an id from their text so a section can be linked to
   (/posts/x#a-section-heading). */
function expectHeadingId(what: string, markup: string, expectedId: string) {
  const id = markup.match(/ id="([^"]*)"/)?.[1];
  if (id === expectedId) console.log(`  ok   ${what}`);
  else {
    failed++;
    console.log(`  FAIL ${what}: expected id ${JSON.stringify(expectedId)}, got ${JSON.stringify(id)} in ${markup}`);
  }
}
expectHeadingId("h2 from plain text", renderToStaticMarkup(<H2>A section heading</H2>), "a-section-heading");
expectHeadingId(
  "h3 with inline code",
  renderToStaticMarkup(
    <H3>
      Using <code>npm ci</code> safely
    </H3>
  ),
  "using-npm-ci-safely"
);
expectHeadingId("punctuation dropped, not turned into hyphens", renderToStaticMarkup(<H2>What I&apos;d do next?</H2>), "what-id-do-next");
expectHeadingId("accents folded to ASCII", renderToStaticMarkup(<H2>Café notes</H2>), "cafe-notes");
try {
  renderToStaticMarkup(<H2>!!!</H2>);
  failed++;
  console.log("  FAIL a heading with no letters or digits rendered; it would get an empty id");
} catch {
  console.log("  ok   a heading with no letters or digits throws");
}

console.log("heading ids in MDX source (used by validate-content)");
const source = [
  "Intro paragraph.",
  "",
  "## A section heading",
  "",
  "### Using `npm ci` safely",
  "",
  "## [Linked](https://example.com) title",
  "",
  "```",
  "## not a heading, inside a code fence",
  "```",
  "",
  "# a level-one line is not counted (h1 throws at render)",
].join("\n");
const ids = headingIdsInMdx(source);
const expectedIds = ["a-section-heading", "using-npm-ci-safely", "linked-title"];
if (JSON.stringify(ids) === JSON.stringify(expectedIds)) console.log("  ok   ## and ### headings found, code fences skipped, inline markup stripped");
else {
  failed++;
  console.log(`  FAIL expected ${JSON.stringify(expectedIds)}, got ${JSON.stringify(ids)}`);
}
const dupes = duplicateHeadingIds("## Notes\n\ntext\n\n### notes!\n\n## Other");
if (JSON.stringify(dupes) === JSON.stringify(["notes"])) console.log("  ok   two headings with the same id are reported");
else {
  failed++;
  console.log(`  FAIL expected ["notes"], got ${JSON.stringify(dupes)}`);
}
if (duplicateHeadingIds(source).length === 0) console.log("  ok   distinct headings report no duplicates");
else {
  failed++;
  console.log("  FAIL distinct headings reported as duplicates");
}

if (failed) {
  console.log(`\npost-link tests: ${failed} FAILED`);
  process.exit(1);
}
console.log("\npost-link tests: all passed");
