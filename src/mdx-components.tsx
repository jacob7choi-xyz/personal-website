import type { MDXComponents } from "mdx/types";
import { SITE_URL } from "@/constants";
import { AnnotationError, parseHttpsUrl } from "@/lib/annotated-text";
import { headingId, textOf } from "@/lib/heading-id";

/* How post bodies render. Required by @next/mdx in the App Router; it maps
   markdown elements to the site's typographic roles (globals.css) so a post
   reads like the rest of the page.

   Links are the one element that needs a rule rather than a style. Post bodies
   are authored by hand and checked by nothing else, so a link here must be an
   in-page anchor (#...), a path on this site (/...), or an https URL; anything
   else (http:, javascript:, data:, a typo with no scheme) throws, which fails
   the build because every post is prerendered.

   A leading "/" is not enough to prove a path stays on this site: browsers
   resolve "//host", "/\host" and "/<tab>/host" to another host. So a path is
   resolved against SITE_URL, must keep the site's origin, and is rendered in
   its resolved form. https URLs go through parseHttpsUrl, the same rule the
   bio links use, and open in a new tab with the same rel as every other
   external link on the site. */

const SITE_ORIGIN = new URL(SITE_URL).origin;

function PostLink({ href, children }: { href?: string; children?: React.ReactNode }) {
  if (!href) throw new Error("post link has no href");
  if (href.startsWith("#")) {
    return (
      <a className="ink-link" href={href}>
        {children}
      </a>
    );
  }
  if (href.startsWith("/")) {
    const url = new URL(href, SITE_URL);
    if (url.origin !== SITE_ORIGIN) {
      throw new Error(`post link "${href}" starts with "/" but leaves the site (resolves to ${url.origin})`);
    }
    return (
      <a className="ink-link" href={url.pathname + url.search + url.hash}>
        {children}
      </a>
    );
  }
  let external: string;
  try {
    external = parseHttpsUrl(href, href);
  } catch (e) {
    /* Same rule as the bio, but the build error should name a post link. */
    if (e instanceof AnnotationError) {
      throw new Error(
        `post link "${href}" must be an https URL with no credentials, a path starting with "/", or an anchor starting with "#"`,
        { cause: e }
      );
    }
    throw e;
  }
  return (
    <a className="ink-link" href={external} target="_blank" rel="noopener noreferrer">
      {children}
    </a>
  );
}

/* Section headings carry an id made from their text (src/lib/heading-id.ts) so a
   section can be linked to. A heading with no letters or digits would get an
   empty id, so it fails the build; validate-content rejects two headings in one
   post that would get the same id. */
function sectionId(children: React.ReactNode): string {
  const id = headingId(textOf(children));
  if (!id) throw new Error(`post heading "${textOf(children)}" has no letters or digits to make an id from`);
  return id;
}

const components: MDXComponents = {
  /* The post page renders the title as the page's only h1, from posts.ts. A
     second h1 from the body would break the heading outline, so start sections
     at ##. */
  h1: () => {
    throw new Error("post bodies start at ## headings; the title comes from posts.ts");
  },
  h2: ({ children }) => (
    <h2 id={sectionId(children)} className="serif post-h2">
      {children}
    </h2>
  ),
  h3: ({ children }) => (
    <h3 id={sectionId(children)} className="serif item-title post-h3">
      {children}
    </h3>
  ),
  p: ({ children }) => <p className="post-p">{children}</p>,
  a: PostLink,
  ul: ({ children }) => <ul className="post-list list-disc">{children}</ul>,
  ol: ({ children }) => <ol className="post-list list-decimal">{children}</ol>,
  blockquote: ({ children }) => <blockquote className="post-quote">{children}</blockquote>,
  hr: () => <hr className="post-rule" />,
  code: ({ children }) => <code className="mono post-code">{children}</code>,
  pre: ({ children }) => <pre className="post-pre">{children}</pre>,
};

export function useMDXComponents(): MDXComponents {
  return components;
}
