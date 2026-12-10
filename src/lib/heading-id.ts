import { isValidElement, type ReactNode } from "react";

/* Ids for post headings, so a section can be linked to (/posts/x#some-heading).

   One function makes the id, and both sides use it: mdx-components.tsx when it
   renders a heading, and scripts/validate-content.ts when it checks a post's
   MDX source for two headings that would get the same id. Duplicates are a
   build error rather than being numbered (-2, -3), so an id never depends on
   how many similar headings come before it.

   The id is ASCII: accents are folded (Cafe), punctuation is dropped without
   leaving a hyphen (what I'd do -> what-id-do), and runs of spaces or hyphens
   become one hyphen. */

export function headingId(text: string): string {
  return text
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9\s-]/g, "")
    .trim()
    .replace(/[\s-]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

/** The visible text of rendered heading children (strings, numbers and nested elements such as <code>). */
export function textOf(node: ReactNode): string {
  if (node === null || node === undefined || typeof node === "boolean") return "";
  if (typeof node === "string" || typeof node === "number") return String(node);
  if (Array.isArray(node)) return node.map(textOf).join("");
  if (isValidElement<{ children?: ReactNode }>(node)) return textOf(node.props.children);
  return "";
}

/* The text a reader sees for an MDX heading line: inline code, emphasis and
   link markup removed, link text kept. Covers the markdown used in headings
   here; it is a source-level approximation of what the renderer produces. */
function visibleHeadingText(markdown: string): string {
  return markdown
    .replace(/!?\[([^\]]*)\]\([^)]*\)/g, "$1")
    .replace(/`([^`]*)`/g, "$1")
    .replace(/[*_~]/g, "");
}

/** Ids of the ## and ### headings in an MDX source, in order, skipping fenced code. */
export function headingIdsInMdx(source: string): string[] {
  const ids: string[] = [];
  let inFence = false;
  for (const line of source.split("\n")) {
    if (/^\s*(```|~~~)/.test(line)) {
      inFence = !inFence;
      continue;
    }
    if (inFence) continue;
    const m = line.match(/^(#{2,3})\s+(.*?)\s*#*\s*$/);
    if (m) ids.push(headingId(visibleHeadingText(m[2])));
  }
  return ids;
}

/** Ids that more than one heading in the source would get. */
export function duplicateHeadingIds(source: string): string[] {
  const seen = new Set<string>();
  const dupes = new Set<string>();
  for (const id of headingIdsInMdx(source)) {
    if (seen.has(id)) dupes.add(id);
    seen.add(id);
  }
  return [...dupes];
}
