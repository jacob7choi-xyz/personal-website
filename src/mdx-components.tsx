import type { MDXComponents } from "mdx/types";

/* How post bodies render. Required by @next/mdx in the App Router; it maps
   markdown elements to the site's typographic roles (globals.css) so a post
   reads like the rest of the page.

   Links are the one element that needs a rule rather than a style. Post bodies
   are authored by hand and checked by nothing else, so a link here must be
   https, a path on this site or an in-page anchor; anything else (http:,
   javascript:, data:, a typo with no scheme) throws, which fails the build
   because every post is prerendered. External links open in a new tab with the
   same rel as every other external link on the site. */

function PostLink({ href, children }: { href?: string; children?: React.ReactNode }) {
  if (!href) throw new Error("post link has no href");
  if (href.startsWith("/") || href.startsWith("#")) {
    return (
      <a className="ink-link" href={href}>
        {children}
      </a>
    );
  }
  let url: URL;
  try {
    url = new URL(href);
  } catch {
    throw new Error(`post link "${href}" is not a valid URL`);
  }
  if (url.protocol !== "https:" || url.username || url.password) {
    throw new Error(`post link "${href}" must be https with no credentials`);
  }
  return (
    <a className="ink-link" href={href} target="_blank" rel="noopener noreferrer">
      {children}
    </a>
  );
}

const components: MDXComponents = {
  /* The post page renders the title as the page's only h1, from posts.ts. A
     second h1 from the body would break the heading outline, so start sections
     at ##. */
  h1: () => {
    throw new Error("post bodies start at ## headings; the title comes from posts.ts");
  },
  h2: ({ children }) => <h2 className="serif post-h2">{children}</h2>,
  h3: ({ children }) => <h3 className="serif item-title post-h3">{children}</h3>,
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
