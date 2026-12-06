import { readFileSync } from "node:fs";
import path from "node:path";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { findPost, formatPostDate, posts, SLUG_PATTERN } from "@/constants";
import { postBodies } from "@/content/posts";

/* One post, prerendered at build. Server component with no animation on
   purpose: every reveal on the home page needs its no-JS, reduced-motion and
   print fallbacks (see layout.tsx), and a post page has nothing to reveal.

   Only slugs listed in posts.ts are built, and any other /writing/<x> is a
   404 (dynamicParams = false), so a request can never choose which file is
   read. The pattern check below is a second guard on the same rule. */

export const dynamicParams = false;

export function generateStaticParams() {
  return posts.map((p) => ({ slug: p.slug }));
}

const SITE = "https://www.jacobjchoi.com";
const WORDS_PER_MINUTE = 230;

function load(slug: string) {
  const post = findPost(slug);
  if (!post || !SLUG_PATTERN.test(post.slug)) notFound();
  return post;
}

/* Reading time from the source text. Reads the file the body import below
   compiles, from a path built only from a validated, listed slug. */
function readingMinutes(slug: string): number {
  const source = readFileSync(path.join(process.cwd(), "src", "content", "posts", `${slug}.mdx`), "utf8");
  const words = source.split(/\s+/).filter(Boolean).length;
  return Math.max(1, Math.round(words / WORDS_PER_MINUTE));
}

/* Without this a post would inherit the home page's canonical ("/") and
   og:url from layout.tsx and tell search engines and link previews that it is
   the home page. */
export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const post = load((await params).slug);
  const url = `${SITE}/writing/${post.slug}`;
  return {
    title: `${post.title}, Jacob J. Choi`,
    description: post.summary,
    alternates: { canonical: `/writing/${post.slug}` },
    openGraph: {
      title: post.title,
      description: post.summary,
      url,
      siteName: "Jacob J. Choi",
      type: "article",
      publishedTime: post.date,
      /* A route's own openGraph replaces the layout's rather than merging with
         it, so the site card from src/app/opengraph-image.tsx is not inherited
         and a shared post link showed no image (built HTML, 2026-12-05). Point
         at the same card explicitly; a per-post card can replace it later. */
      images: [{ url: "/opengraph-image", width: 1200, height: 630, alt: "Jacob J. Choi, AI Engineer x Musician" }],
    },
  };
}

export default async function PostPage({ params }: { params: Promise<{ slug: string }> }) {
  const post = load((await params).slug);
  const loadBody = postBodies[post.slug];
  if (!loadBody) throw new Error(`post "${post.slug}" has no body in src/content/posts/index.ts`);
  const { default: Body } = await loadBody();
  const minutes = readingMinutes(post.slug);

  return (
    <main className="mx-auto max-w-3xl px-6 md:px-8 py-16 md:py-24">
      <Link href="/" className="mono meta ink-link" style={{ color: "var(--text-tertiary)" }}>
        Jacob J. Choi
      </Link>

      <article className="mt-10">
        <h1 className="serif text-3xl md:text-4xl leading-tight" style={{ color: "var(--text-primary)" }}>
          {post.title}
        </h1>
        <p className="mono meta mt-3" style={{ color: "var(--text-tertiary)" }}>
          <time dateTime={post.date}>{formatPostDate(post.date)}</time> · {minutes} min read
        </p>
        <div className="post-body mt-6">
          <Body />
        </div>
      </article>

      <footer
        className="mt-16 pt-8 flex flex-wrap gap-x-6 gap-y-2 mono meta"
        style={{ borderTop: "1px solid var(--rule)", color: "var(--text-tertiary)" }}
      >
        <Link href="/" className="ink-link">
          Home
        </Link>
        <a href="/writing/feed.xml" className="ink-link">
          RSS
        </a>
      </footer>
    </main>
  );
}
