import type { Metadata, Viewport } from "next";
import { SpeedInsights } from "@vercel/speed-insights/next";
import SeasonalBackdrop from "@/components/Global/SeasonalBackdrop";
import SiteHeader from "@/components/Global/SiteHeader";
import { posts, SITE_URL } from "@/constants";
import { fraunces, geist, geistMono } from "./fonts";
import "./globals.css";

export const metadata: Metadata = {
  // Stated explicitly rather than inferred. Without it Next derives the base for
  // relative metadata URLs from the deployment environment, which resolved
  // og:image to the apex while og:url was declared with www. Both hosts serve the
  // image, so nothing was broken, but the pair disagreed and the value depended on
  // environment variables instead of on this file.
  metadataBase: new URL(SITE_URL),
  title: "Jacob J. Choi, AI Engineer x Musician",
  description:
    "AI engineer at The Jackson Laboratory, building an AI tumor board system that cuts case prep from over 60 minutes to under 5. Admitted to Juilliard for viola.",
  // The site answers on both the apex and www. A canonical names one of them as
  // the indexable address so the two are not treated as competing duplicates.
  alternates: { canonical: "/" },
  openGraph: {
    title: "Jacob J. Choi, AI Engineer x Musician",
    description:
      "Building an AI tumor board system at The Jackson Laboratory that cuts oncologists' case prep from over 60 minutes to under 5. Admitted to Juilliard for viola.",
    url: `${SITE_URL}/`,
    siteName: "Jacob J. Choi",
    type: "website",
  },
};

// viewport-fit=cover lets the page background fill the strip beside the camera
// cutout on a phone held sideways, which the browser otherwise paints itself
// (a light band on an iPhone in Chrome). Content is kept clear of the cutout by
// the safe-area padding on body in globals.css. Width and initial scale keep
// Next's defaults.
export const viewport: Viewport = {
  viewportFit: "cover",
};

// The animated end state, forced. One string for both uses below so the two
// stay identical. The selectors match the server-rendered starting styles,
// which were observed to stay in the DOM unchanged until an element is
// revealed (live page, 2026-10-17).
const END_STATE = `[style*="opacity:0"]{opacity:1!important;transform:none!important}path[stroke="url(#voice)"]{opacity:1!important;stroke-dasharray:none!important}path[stroke="url(#sigGrad)"]{stroke-dashoffset:0!important}rect[fill="url(#sigFeather)"]{transform:none!important}`;

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    // The font classes define --font-geist / --font-geist-mono / --font-fraunces
    // for the whole document. They belong on <html> rather than <body> because
    // globals.css sets a family on body itself, which would not see a variable
    // declared on that same element in every case.
    <html lang="en" className={`${geist.variable} ${geistMono.variable} ${fraunces.variable}`}>
      <head>
        {/* Without JavaScript nothing animates, so the opacity-0 starting state
            the server renders for every animated block would never clear. This
            shows the end state instead: animated wrappers, the waveform, and
            the footer signature's outline and fill. Inert whenever scripts run. */}
        <noscript>
          <style>{END_STATE}</style>
        </noscript>
        {/* Printing has the same problem with JavaScript on: blocks reveal on
            scroll, so anything not yet scrolled into view stays hidden. In
            Chrome's print to PDF of an unscrolled page (2026-10-17) every
            section after the hero and the signature came out blank. */}
        <style media="print">{END_STATE}</style>
      </head>
      <body>
        <SeasonalBackdrop />
        <SiteHeader showPosts={posts.length > 0} />
        {children}
        <SpeedInsights />
      </body>
    </html>
  );
}
