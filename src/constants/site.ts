/* The site's own address, with no trailing slash. Every URL the code builds for
   this site starts here: metadataBase, og:url and canonical links, the sitemap,
   robots.txt, the RSS feed, and the check that keeps post links on the site.

   Two copies are deliberately NOT derived from it, because they are copy rather
   than code: the domain printed on the link-preview card
   (src/app/opengraph-image.tsx) and README.md. A domain change updates this
   constant and those two. */

export const SITE_URL = "https://www.jacobjchoi.com";
