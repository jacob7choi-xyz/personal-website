import type { MetadataRoute } from "next";
import { posts } from "@/constants";

/**
 * Generates /sitemap.xml at build time.
 *
 * The home page, plus one entry per post (/writing/<slug>). The numbered
 * sections are anchors within the home page, not routes, and listing fragments
 * would misrepresent the structure. Posts use their publication date as
 * lastModified, which is accurate for a post nobody has edited since. Do not
 * add /opengraph-image here: it is a metadata asset for link scrapers, not a
 * page a person should land on.
 */
export default function sitemap(): MetadataRoute.Sitemap {
  return [
    {
      url: "https://www.jacobjchoi.com/",
      // BUILD time, not content-change time, and the difference is real: a
      // dependency bump redeploys and moves this without a word of copy changing.
      // Accepted because crawlers treat lastModified as a hint rather than a
      // guarantee, and the alternatives are worse (a hand-maintained constant
      // goes stale silently; omitting it discards the signal when copy DOES
      // change). Deriving it from git history would be the accurate fix if this
      // ever grows past one page.
      //
      // This is NOT the footer-year hazard. That bug was a value rendered to a
      // visitor that became WRONG as time passed. "This deployment was built at
      // T" stays true forever; it only becomes less current.
      lastModified: new Date(),
      changeFrequency: "monthly",
      priority: 1,
    },
    ...posts.map((p) => ({
      url: `https://www.jacobjchoi.com/writing/${p.slug}`,
      lastModified: new Date(`${p.date}T12:00:00Z`),
      changeFrequency: "yearly" as const,
      priority: 0.7,
    })),
  ];
}
