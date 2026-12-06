import { postsByDate } from "@/constants";

/* /writing/feed.xml, an RSS 2.0 feed of the posts. force-static makes Next
   generate it once at build time and serve it as a static file; it reads only
   posts.ts and never the request.

   Every text field is escaped, because a title or summary is free text and an
   unescaped "&" or "<" would make the whole feed invalid XML.

   The domain is written out here, which makes this the sixth place it is
   hardcoded, after layout.tsx, sitemap.ts, robots.ts, opengraph-image.tsx
   and README.md. A domain change has to update all six. */

export const dynamic = "force-static";

const SITE = "https://www.jacobjchoi.com";

function escapeXml(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

/* RFC 822 date at noon UTC, so the day cannot shift in any reader's time zone. */
function rfc822(date: string): string {
  const [y, m, d] = date.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d, 12)).toUTCString();
}

export function GET() {
  const items = postsByDate
    .map((p) => {
      const url = `${SITE}/writing/${p.slug}`;
      return [
        "    <item>",
        `      <title>${escapeXml(p.title)}</title>`,
        `      <link>${url}</link>`,
        `      <guid isPermaLink="true">${url}</guid>`,
        `      <pubDate>${rfc822(p.date)}</pubDate>`,
        `      <description>${escapeXml(p.summary)}</description>`,
        "    </item>",
      ].join("\n");
    })
    .join("\n");

  const latest = postsByDate[0];
  const xml = [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom">',
    "  <channel>",
    "    <title>Jacob J. Choi, Writing</title>",
    `    <link>${SITE}/</link>`,
    `    <atom:link href="${SITE}/writing/feed.xml" rel="self" type="application/rss+xml"/>`,
    "    <description>Writing by Jacob J. Choi.</description>",
    "    <language>en</language>",
    latest ? `    <lastBuildDate>${rfc822(latest.date)}</lastBuildDate>` : "",
    items,
    "  </channel>",
    "</rss>",
  ]
    .filter(Boolean)
    .join("\n");

  return new Response(xml, {
    headers: { "Content-Type": "application/rss+xml; charset=utf-8" },
  });
}
