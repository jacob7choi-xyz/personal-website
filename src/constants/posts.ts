/* Writing. Each post's details live here; its body is
   src/content/posts/<slug>.mdx. Listing is driven by this array, so a post is
   published by adding an entry, and a body file with no entry is never built.
   `npm run validate:content` fails if the two disagree in either direction.

   `slug` becomes both the URL (/writing/<slug>) and part of a file path at
   build time, so it is restricted to lowercase letters, digits and single
   hyphens (SLUG_PATTERN, also enforced by validate-content). */

export type Post = {
  slug: string;
  title: string;
  /** Publication date, YYYY-MM-DD. */
  date: string;
  /** One or two sentences, used for the link preview and the feed. */
  summary: string;
};

export const SLUG_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

export const posts: readonly Post[] = [];

/** Newest first. Dates are ISO, so a string comparison orders them. */
export const postsByDate: readonly Post[] = [...posts].sort((a, b) => (a.date < b.date ? 1 : -1));

export function findPost(slug: string): Post | undefined {
  return posts.find((p) => p.slug === slug);
}

/** "4 December 2026", from a YYYY-MM-DD string, without time zone drift. */
export function formatPostDate(date: string): string {
  const [y, m, d] = date.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d)).toLocaleDateString("en-GB", {
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  });
}
