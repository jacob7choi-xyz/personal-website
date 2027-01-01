import { readFileSync } from "node:fs";
import path from "node:path";
import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import { findPost, formatPostDate, posts, SITE_URL, SLUG_PATTERN, substackUrl } from "@/constants";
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
export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const post = load((await params).slug);
  /* No `images` here: every post's card comes from ./opengraph-image.tsx, and
     an explicit value would override that file (Next's opengraph-image docs,
     "Page metadata"). */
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
        {/* post-cover and post-credit carry no styles; scripts/check-render.mjs
            finds the cover and its credit by them. */}
        {post.cover && (
          <figure className="post-cover mt-8">
            <Image
              src={post.cover.src}
              alt={post.cover.alt}
              width={post.cover.width}
              height={post.cover.height}
              preload
              /* MUST match the rendered width. The cover fills the article
                 column: max-w-3xl (48rem) minus px-8 gutters from md up, and
                 the viewport minus px-6 gutters below it. Change those classes
                 on <main> and this has to change with them. */
              sizes="(min-width: 48rem) 44rem, calc(100vw - 3rem)"
              className="w-full h-auto"
            />
          </figure>
        )}
        <div className="post-body mt-6">
          <Body />
        </div>
        {post.cover && (
          <p className="post-credit body-copy mt-10" style={{ color: "var(--text-secondary)" }}>
            The image for this post is {post.cover.artist}, <em>{post.cover.title}</em> ({post.cover.year})
            {post.cover.collection ? `, ${post.cover.collection}` : ""}.
          </p>
        )}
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
        <a href={substackUrl} target="_blank" rel="noopener noreferrer" className="ink-link">
          Substack
        </a>
      </footer>
    </main>
  );
}
