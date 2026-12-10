import { readFileSync } from "node:fs";
import path from "node:path";
import type { Metadata, ResolvingMetadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { findPost, formatPostDate, posts, SITE_URL, SLUG_PATTERN } from "@/constants";
import { postBodies } from "@/content/posts";

/* One post, prerendered at build. Server component with no animation on
   purpose: every reveal on the home page needs its no-JS, reduced-motion and
   print fallbacks (see layout.tsx), and a post page has nothing to reveal.

   Only slugs listed in posts.ts are built, and any other /posts/<x> is a
   404 (dynamicParams = false), so a request can never choose which file is
   read. The pattern check below is a second guard on the same rule. */

export const dynamicParams = false;

export function generateStaticParams() {
  return posts.map((p) => ({ slug: p.slug }));
}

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
export async function generateMetadata(
  { params }: { params: Promise<{ slug: string }> },
  parent: ResolvingMetadata
): Promise<Metadata> {
  const post = load((await params).slug);
  /* A page that sets its own openGraph loses the site card from
     src/app/opengraph-image.tsx (no og:image at all; seen on next 16.4.6 on
     2026-12-05 and on 16.5.0 on 2026-12-09). Writing "/opengraph-image" by hand
     brought it back but without the cache-busting hash Next adds to file-based
     images. The resolved parent metadata already holds the hashed URL, so reuse
     it. check-render asserts a post's og:image equals the home page's. */
  const siteImages = (await parent).openGraph?.images ?? [];
  const url = `${SITE_URL}/posts/${post.slug}`;
  return {
    title: `${post.title}, Jacob J. Choi`,
    description: post.summary,
    alternates: { canonical: `/posts/${post.slug}` },
    openGraph: {
      title: post.title,
      description: post.summary,
      url,
      siteName: "Jacob J. Choi",
      type: "article",
      publishedTime: post.date,
      images: siteImages,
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
    <main className="mx-auto max-w-3xl px-6 md:px-8 pt-12 md:pt-16 pb-16 md:pb-24">
      <article>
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
        <a href="/posts/feed.xml" className="ink-link">
          RSS
        </a>
      </footer>
    </main>
  );
}
