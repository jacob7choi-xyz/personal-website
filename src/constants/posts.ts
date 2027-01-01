/* Posts. Each post's details live here; its body is
   src/content/posts/<slug>.mdx. Listing is driven by this array, so a post is
   published by adding an entry, and a body file with no entry is never built.
   `npm run validate:content` fails if the two disagree in either direction.

   `slug` becomes both the URL (/posts/<slug>) and part of a file path at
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

export const posts: readonly Post[] = [
  {
    slug: "hyper-optimizing",
    title: "Hyper-Optimizing",
    date: "2026-12-31",
    summary: "A challenge to myself to use AI with intention, without letting it make me worse.",
  },
];

/** Newest first. Dates are ISO, so a string comparison orders them. Equal
    dates compare as 0, so sort (which is stable) keeps same-day posts in the
    order they are listed above. */
export function compareByDateDesc(a: Post, b: Post): number {
  if (a.date === b.date) return 0;
  return a.date < b.date ? 1 : -1;
}

export const postsByDate: readonly Post[] = [...posts].sort(compareByDateDesc);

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
