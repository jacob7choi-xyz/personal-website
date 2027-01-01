import type { ComponentType } from "react";

/* The compiled body of each post, by slug. Explicit imports rather than a
   template import (`import(\`./${slug}.mdx\`)`): only files named here can be
   loaded, and an empty list still builds, where a template import with no
   matching file fails the build.

   Server-only: imported by src/app/posts/[slug]/page.tsx, never by the
   client home page, so MDX output never reaches the home page bundle.

   To publish a post: add src/content/posts/<slug>.mdx, add its entry to
   src/constants/posts.ts, and add one line here. `npm run validate:content`
   fails if the three disagree. */

type PostBody = () => Promise<{ default: ComponentType }>;

export const postBodies: Readonly<Record<string, PostBody>> = {
  "hyper-optimizing": () => import("./hyper-optimizing.mdx"),
};
