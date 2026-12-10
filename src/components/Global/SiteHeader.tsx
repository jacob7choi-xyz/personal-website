"use client";

import Link from "next/link";
import { useEffect, useRef } from "react";

/* The site bar: name on the left, links to the home page sections on the
   right. Rendered by layout.tsx, so post pages carry it too, which is why every
   link is "/#id" rather than "#id": from a post it loads the home page at that
   section, on the home page it only scrolls.

   Below md the links sit behind a native <details> "Menu". It opens and closes
   with JavaScript off, and React never sets its `open` attribute, so the server
   HTML and the first client render are identical. The effect and handlers only
   close it: after a link click (a same-page hash link would leave it open over
   the section it scrolled to), on Escape, on a click outside it, and when
   keyboard focus moves to something outside it (Tab past the last link would
   otherwise leave the panel open over the page).

   The name is a link, not a heading: each page has exactly one h1 (the hero
   name on the home page, the title on a post), and check-render asserts that
   for posts. */

type NavLink = { href: string; label: string };

const LINKS: readonly NavLink[] = [
  { href: "/#about", label: "About" },
  { href: "/#work", label: "Work" },
  { href: "/#posts", label: "Posts" },
  { href: "/#contact", label: "Contact" },
];

export default function SiteHeader({ showPosts }: { showPosts: boolean }) {
  const menu = useRef<HTMLDetailsElement>(null);
  /* Posts has no target until a post exists: the home section renders only
     then, so the link is left out rather than pointing at nothing. */
  const links = showPosts ? LINKS : LINKS.filter((l) => l.href !== "/#posts");

  useEffect(() => {
    const closeOnOutside = (e: PointerEvent) => {
      const el = menu.current;
      if (el?.open && e.target instanceof Node && !el.contains(e.target)) el.open = false;
    };
    document.addEventListener("pointerdown", closeOnOutside);
    return () => document.removeEventListener("pointerdown", closeOnOutside);
  }, []);

  const close = () => {
    if (menu.current) menu.current.open = false;
  };

  return (
    <header className="site-header mx-auto max-w-5xl px-6 md:px-8 pt-6 md:pt-8 flex items-center justify-between gap-6">
      <Link href="/" className="site-name focus-ring">
        Jacob J. Choi
      </Link>

      <nav aria-label="Site" className="site-nav hidden md:block">
        <ul className="flex gap-7">
          {links.map((l) => (
            <li key={l.href}>
              <a href={l.href} className="mono meta nav-link focus-ring">
                {l.label}
              </a>
            </li>
          ))}
        </ul>
      </nav>

      <details
        ref={menu}
        className="site-menu md:hidden"
        onBlur={(e) => {
          /* React's onBlur is focusout, so it bubbles from the links. A null
             relatedTarget means focus left the page (another window or tab), not
             moved within it, so the menu is left as it was. */
          const next = e.relatedTarget;
          if (menu.current?.open && next instanceof Node && !menu.current.contains(next)) close();
        }}
        onKeyDown={(e) => {
          if (e.key === "Escape" && menu.current?.open) {
            close();
            menu.current.querySelector("summary")?.focus();
          }
        }}
      >
        <summary className="mono meta nav-link focus-ring">Menu</summary>
        <nav aria-label="Site" className="site-menu-panel">
          <ul>
            {links.map((l) => (
              <li key={l.href}>
                <a href={l.href} className="mono meta nav-link focus-ring" onClick={close}>
                  {l.label}
                </a>
              </li>
            ))}
          </ul>
        </nav>
      </details>
    </header>
  );
}
