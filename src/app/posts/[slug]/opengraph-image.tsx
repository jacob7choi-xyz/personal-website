import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { notFound } from "next/navigation";
import { COVER_PATH_PATTERN, findPost, type Post } from "@/constants/posts";
import SiteCard, { alt as siteAlt } from "../../opengraph-image";

/**
 * Each post's link-preview card, exactly one per listed post.
 *
 * A post with a cover serves its pre-cropped 1200x630 JPEG (public/images,
 * hash-locked in scripts/asset-provenance.json) as is. A post without a cover
 * serves the site card, drawn by the same code as the home page's.
 *
 * Every post needs an image from this file: once a segment has a generated
 * opengraph-image, an empty image list for a page leaves it with no og:image
 * rather than falling back to the root card (Next's metadata resolution keeps
 * an empty list as empty).
 *
 * The image id carries a fingerprint of what the card shows. Next adds its own
 * cache-busting query, but that hash covers only this source file, so without
 * the fingerprint a new cover or a redrawn site card would keep the old URL
 * and link previews could keep showing the old picture.
 *
 * Any slug not listed in posts.ts gets no image and a 404. Files are read only
 * from paths in posts.ts that match COVER_PATH_PATTERN, so a request can never
 * choose which file is read.
 */
const size = { width: 1200, height: 630 };
const SITE_CARD_SOURCE = join(process.cwd(), "src", "app", "opengraph-image.tsx");

function fingerprint(file: string): string {
  return createHash("sha256").update(readFileSync(file)).digest("hex").slice(0, 12);
}

function cardFile(post: Post): string | null {
  const card = post.cover?.card;
  if (card === undefined) return null;
  if (!COVER_PATH_PATTERN.test(card)) throw new Error(`post "${post.slug}": card path "${card}" is not allowed`);
  return join(process.cwd(), "public", card);
}

function cardMetadata(post: Post) {
  const file = cardFile(post);
  return file && post.cover
    ? { id: `cover-${fingerprint(file)}`, alt: post.cover.alt, size, contentType: "image/jpeg" }
    : { id: `site-${fingerprint(SITE_CARD_SOURCE)}`, alt: siteAlt, size, contentType: "image/png" };
}

export function generateImageMetadata({ params }: { params: { slug: string } }) {
  const post = findPost(params.slug);
  return post ? [cardMetadata(post)] : [];
}

export default async function Image({
  params,
  id,
}: {
  params: Promise<{ slug: string }>;
  id: Promise<string | number>;
}) {
  const post = findPost((await params).slug);
  if (!post || String(await id) !== cardMetadata(post).id) notFound();
  const file = cardFile(post);
  if (!file) return SiteCard();
  return new Response(new Uint8Array(readFileSync(file)), { headers: { "Content-Type": "image/jpeg" } });
}
