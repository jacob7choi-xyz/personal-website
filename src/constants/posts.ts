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
  /** Optional cover artwork: shown under the date and credited at the end of
      the post, with a pre-cropped 1200x630 version as its link preview card.
      Both files live in public/images and must be recorded in
      scripts/asset-provenance.json; width and height are the cover file's own
      pixel size. validate-content checks all of that. */
  cover?: PostCover;
};

type PostCover = {
  /** Site path of the cover, /images/<name>.jpg */
  src: string;
  width: number;
  height: number;
  alt: string;
  artist: string;
  title: string;
  year: string;
  /** Where the work is held, named after the year in the credit. */
  collection?: string;
  /** Site path of the 1200x630 link preview crop, /images/<name>.jpg */
  card: string;
};

export const SLUG_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

/** A cover or card path: one lowercase file directly under public/images. It
    is joined onto a filesystem path at build time, so it admits no separators
    or dots beyond the extension. */
export const COVER_PATH_PATTERN = /^\/images\/[a-z0-9-]+\.jpg$/;

export const posts: readonly Post[] = [
  {
    slug: "hyper-optimizing",
    title: "Hyper-Optimizing",
    date: "2027-01-01",
    summary: "A challenge to myself to use AI with intention, without letting it make me worse.",
    cover: {
      src: "/images/bruegel-land-of-cockaigne-1567.jpg",
      width: 1300,
      height: 873,
      alt: "Pieter Bruegel the Elder's painting The Land of Cockaigne: three men lie on the ground beneath a tree ringed by a table of food.",
      artist: "Pieter Bruegel the Elder",
      title: "The Land of Cockaigne",
      year: "1567",
      collection: "Alte Pinakothek, Munich",
      card: "/images/bruegel-land-of-cockaigne-1567-card.jpg",
    },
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
