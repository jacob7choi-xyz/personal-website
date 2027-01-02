"use client";

import { LazyMotion, domAnimation, m, useReducedMotion } from "framer-motion";
import Image from "next/image";
import Link from "next/link";
import { Fragment, useEffect, useState } from "react";
import { FaGithub, FaLinkedinIn, FaXTwitter, FaInstagram, FaYoutube } from "react-icons/fa6";
/* Font Awesome 6 has no Substack mark; Simple Icons ships the official one. */
import { SiSubstack } from "react-icons/si";

import SignatureMark from "@/components/Global/SignatureMark";
import { assertNever, type Accent, type Segment } from "@/lib/annotated-text";
import { SWEEP, SWEEP_STOPS } from "@/lib/sweep";
import {
  currentExperience,
  pastExperience,
  achievementGroups,
  projects,
  certifications,
  awards,
  socialLinks,
  personalInfo,
  postsByDate,
  formatPostDate,
  type SocialName,
} from "@/constants";

/* Exhaustive over SocialName, so an unsupported network cannot compile rather
   than rendering as an invisible link. */
const SOCIALS: Record<SocialName, { icon: React.ReactNode; color: string }> = {
  GitHub: { icon: <FaGithub />, color: "var(--icon-mono)" },
  LinkedIn: { icon: <FaLinkedinIn />, color: "#3B9CE0" },
  X: { icon: <FaXTwitter />, color: "var(--icon-mono)" },
  Instagram: { icon: <FaInstagram />, color: "#E4405F" },
  YouTube: { icon: <FaYoutube />, color: "#FF3D3D" },
  Substack: { icon: <SiSubstack />, color: "#FF6719" },
};

const ROMAN = ["I", "II", "III", "IV", "V", "VI", "VII"];

/* Posts appears only once there is a post, so it never renders a heading over
   nothing. Sections after it take their numeral from this offset, keeping the
   numbering continuous either way. */
const HAS_POSTS = postsByDate.length > 0;
const AFTER_POSTS = HAS_POSTS ? 1 : 0;

const rule = "1px solid var(--rule-soft)";

/* Structural layout scale. The typographic roles (.lead, .body-copy,
   .item-title, .meta, .eyebrow, .pill) live in globals.css; these are the
   layout pieces that need responsive utilities, which @layer component
   classes cannot carry. One value each, so rows and paragraphs cannot drift
   apart again. */
const PROSE = "max-w-2xl"; // one measure for every paragraph
const ROW_Y = "py-5"; // vertical padding of every list row
const ROW = `flex flex-col sm:flex-row sm:items-baseline sm:justify-between gap-x-6 gap-y-1 ${ROW_Y}`;

/* Reduced motion means "arrive at the end state with no movement", never "do
   not animate". The server cannot know the visitor's preference, so it always
   renders `initial` (opacity 0) into the HTML. Disabling the animation outright
   (`initial={false}`, no `animate`) left nothing to move those elements off
   opacity 0, and visitors with reduced motion saw a blank page from 2026-05-30
   until this was caught. Keep `initial` unconditional so server and client
   agree, keep the visible end state unconditional, and only swap the timing. */
const INSTANT = { duration: 0 } as const;

/* ------------------------------------------------------------------ */
/* The waveform that bridges the two voices. Deterministic (no random, */
/* no Date) so server and client render identically, drawn once on     */
/* load like a single bow stroke, then still.                          */
/* ------------------------------------------------------------------ */
const WAVE_PATH = (() => {
  const W = 1000;
  const mid = 35;
  const N = 64;
  const pts: [number, number][] = [];
  for (let i = 0; i <= N; i++) {
    const t = i / N;
    const x = t * W;
    const env = Math.sin(Math.PI * t); // fades to flat at both ends
    const a =
      Math.sin(t * 21) * 0.55 +
      Math.sin(t * 8.5 + 1.3) * 0.32 +
      Math.sin(t * 38 + 0.7) * 0.14;
    const y = mid - a * env * (mid - 5);
    pts.push([x, y]);
  }
  let d = `M ${pts[0][0].toFixed(1)} ${pts[0][1].toFixed(1)}`;
  for (let i = 1; i < pts.length; i++) {
    const [x0, y0] = pts[i - 1];
    const [x1, y1] = pts[i];
    const xc = ((x0 + x1) / 2).toFixed(1);
    const yc = ((y0 + y1) / 2).toFixed(1);
    d += ` Q ${x0.toFixed(1)} ${y0.toFixed(1)} ${xc} ${yc}`;
  }
  return d;
})();

/* The design layer owns how an accent identifier is painted. The compiler only
   knows which identifiers are legal, so no arbitrary CSS value can reach here. */
const ACCENT_STYLES: Record<Accent, string> = {
  cyan: "var(--cyan)",
  violetSoft: "var(--violet-soft)",
};

/**
 * Dumb renderer. Segments arrive already validated from `defineAnnotatedProse` at
 * the content boundary, so this component performs no policy work.
 *
 * There is no HTML string anywhere in this path, so escaping is React's job rather
 * than ours, and `href` is a prop instead of text interpolated into an attribute.
 * Index keys are fine here: the sequence is derived from immutable prose and is
 * never reordered or edited in place.
 */
function AnnotatedText({ segments }: { segments: readonly Segment[] }) {
  return (
    <>
      {segments.map((seg, i) => {
        /* Exhaustive on purpose. Adding a Segment variant without handling it here
           is a compile error, instead of silently falling through to plain text and
           quietly dropping the formatting. That silent-degradation shape is exactly
           what this refactor existed to remove. */
        switch (seg.kind) {
          case "link":
            return (
              <a
                key={i}
                className="ink-link"
                href={seg.href}
                target="_blank"
                rel="noopener noreferrer"
              >
                {seg.text}
              </a>
            );
          case "accent":
            return (
              <span key={i} style={{ color: ACCENT_STYLES[seg.accent] }}>
                {seg.text}
              </span>
            );
          case "text":
            /* Fragment, not <span>: plain prose was previously a bare text node, so
               wrapping it would add DOM that never existed and quietly change what
               selectors like `p > span` match. No CSS depends on that today, but
               "no visual change" should mean the DOM is equivalent, not merely that
               it looks the same. */
            return <Fragment key={i}>{seg.text}</Fragment>;
          default:
            return assertNever(seg);
        }
      })}
    </>
  );
}

function Waveform() {
  const reduce = useReducedMotion();
  return (
    <svg
      viewBox="0 0 1000 70"
      preserveAspectRatio="none"
      className="w-full h-10 md:h-14"
      aria-hidden="true"
    >
      <defs>
        <linearGradient id="voice" x1="0" y1="0" x2="1" y2="0">
          {SWEEP_STOPS.map((s) => (
            <stop key={s.offset} offset={s.offset} stopColor={s.color} />
          ))}
        </linearGradient>
      </defs>
      <m.path
        d={WAVE_PATH}
        fill="none"
        stroke="url(#voice)"
        strokeWidth="1.5"
        strokeLinecap="round"
        initial={{ pathLength: 0, opacity: 0 }}
        animate={{ pathLength: 1, opacity: 1 }}
        transition={reduce ? INSTANT : { duration: 1.8, ease: "easeInOut", delay: 0.4 }}
      />
    </svg>
  );
}

function Reveal({
  children,
  delay = 0,
}: {
  children: React.ReactNode;
  delay?: number;
}) {
  const reduce = useReducedMotion();
  return (
    <m.div
      initial={{ opacity: 0, y: 16 }}
      animate={reduce ? { opacity: 1, y: 0 } : undefined}
      whileInView={reduce ? undefined : { opacity: 1, y: 0 }}
      viewport={{ once: true, margin: "-60px" }}
      transition={reduce ? INSTANT : { duration: 0.5, ease: [0.22, 0.61, 0.36, 1], delay }}
    >
      {children}
    </m.div>
  );
}

function Marker({ num, label }: { num: string; label: string }) {
  return (
    <div className="flex items-center gap-4 mb-2">
      <span className="serif italic text-2xl" style={{ color: "var(--violet)" }}>
        {num}
      </span>
      <h2 className="mono eyebrow">{label}</h2>
      <span className="h-px flex-1" style={{ background: "var(--rule)" }} />
    </div>
  );
}

/* `id` is a target of the site bar's links (src/components/Global/SiteHeader.tsx);
   check-render fails if a bar link points at an id that is not on the page. */
function Section({
  num,
  label,
  id,
  children,
}: {
  num: string;
  label: string;
  id?: string;
  children: React.ReactNode;
}) {
  return (
    <section id={id} aria-label={label} className="mt-14 md:mt-16 scroll-mt-8">
      <Reveal>
        <Marker num={num} label={label} />
      </Reveal>
      <Reveal delay={0.05}>{children}</Reveal>
    </section>
  );
}

function ExternalOrText({ link, children }: { link?: string; children: React.ReactNode }) {
  if (!link) return <>{children}</>;
  return (
    <a className="meta-link" href={link} target="_blank" rel="noopener noreferrer">
      {children}
    </a>
  );
}

/* A title followed by the link arrow. The last word and the arrow share a
   nowrap span so a title that wraps keeps the arrow beside its last word:
   without it the arrow sat alone on its own line for three titles at 320 and
   360px (measured 2026-10-17). Used by linked list titles and project rows. */
function TitleWithArrow({ title }: { title: string }) {
  const cut = title.lastIndexOf(" ") + 1;
  return (
    <>
      {title.slice(0, cut)}
      <span className="whitespace-nowrap">
        {title.slice(cut)}
        <span className="title-arrow" aria-hidden="true" />
      </span>
    </>
  );
}

/* A list title that may link out. Linked titles carry the arrow instead of an
   underline. */
function TitleLink({ link, title }: { link?: string; title: string }) {
  if (!link) return <>{title}</>;
  return (
    <a className="title-link" href={link} target="_blank" rel="noopener noreferrer">
      <TitleWithArrow title={title} />
    </a>
  );
}

/* LazyMotion + `m` ships only the domAnimation feature set (animations,
   variants, gestures including whileInView), not the full `motion` bundle
   (drag, pan, layout animation), none of which this page uses. `strict` makes a
   stray `motion.*` component throw instead of quietly pulling the full bundle
   back in. */
export default function HomeContent({ initialYear }: { initialYear: number }) {
  return (
    <LazyMotion features={domAnimation} strict>
      <Page initialYear={initialYear} />
    </LazyMotion>
  );
}

function Page({ initialYear }: { initialYear: number }) {
  /* The route is statically prerendered, so seed the client with the build year
     to keep hydration identical, then reconcile to the browser's year on mount.
     No-JS clients retain the build year until the next deployment, and a page
     left open does not update across the year boundary. Both are accepted.
     suppressHydrationWarning is not a substitute: React does not patch
     mismatched text (react.dev/reference/react-dom/client/hydrateRoot). */
  const [year, setYear] = useState(initialYear);
  /* Suppressed with a specific reason, not as a blanket exception.
     react-hooks/set-state-in-effect guards against CASCADING RENDERS. That cannot
     happen here: the effect sets the same primitive the state was seeded with, and
     React bails out of a re-render when the next state is Object.is-equal, so on
     every normal load this is a no-op. It re-renders only when the build year and
     the client year genuinely differ, which is exactly the case it exists to fix.
     There is also no compliant alternative: correcting a prerendered temporal
     value REQUIRES the server and the first client pass to emit identical markup
     and the change to happen afterwards, because React does not patch a mismatch. */
  // eslint-disable-next-line react-hooks/set-state-in-effect
  useEffect(() => setYear(new Date().getFullYear()), []);

  const reduce = useReducedMotion();

  return (
    <>
      <main className="mx-auto max-w-3xl px-6 md:px-8 pt-12 md:pt-16 short:pt-6">
        {/* ---------------------------------------------------------- Hero */}
        <header id="about" className="scroll-mt-8">
          <m.div
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={reduce ? INSTANT : { duration: 0.6, ease: [0.22, 0.61, 0.36, 1] }}
          >
            <div
              className="mb-8 short:mb-5 inline-block rounded-2xl p-[2px]"
              style={{
                background: `linear-gradient(140deg, ${SWEEP.coral}, ${SWEEP.green} 45%, ${SWEEP.blue})`,
                boxShadow: "0 10px 44px rgba(60, 180, 140, 0.28)",
              }}
            >
              <Image
                src="/Jacob_Choi_Headshot.JPG"
                alt="Jacob J. Choi"
                width={2305}
                height={1537}
                priority
                /* MUST match the rendered width below. `width`/`height` describe the
                   SOURCE and only fix the aspect ratio; they say nothing about display
                   size. Without `sizes`, Next cannot know this fills a 150-240px slot,
                   so it emitted a single-candidate srcset at w=3840 and every visitor
                   downloaded a 3840px image for it. Keep the two in step: change the
                   Tailwind widths and this has to change with them. 48rem is the
                   Tailwind `md` breakpoint, in the same unit it is defined in, and the
                   first condition is the `short` variant from globals.css. */
                sizes="(orientation: landscape) and (max-height: 31.25rem) 150px, (min-width: 48rem) 240px, 210px"
                className="rounded-[14px] block h-auto w-[210px] md:w-[240px] short:w-[150px]"
              />
            </div>

            {/* md:leading-none keeps the line-height the name has always had at md
                and up. Under Tailwind 3 the md font size reset it to 1; under 4 a
                leading utility carries across breakpoints, so it is stated.

                Below md the size is fluid so the name stays on one line. Set in
                Geist at this tracking it is 5.81 times as wide as its font size
                (measured), so a fixed 60px needs a 397px viewport and wrapped on a
                390px phone. The 3rem is the two px-6 gutters of <main>; dividing
                by 6 instead of 5.81 leaves about 3% to spare. Capped at the
                previous 3.75rem (text-6xl). On a short landscape screen it stays
                at that 3.75rem even past md, so it fits on the first screen. */}
            <h1
              className="name-gradient font-medium text-[length:min(3.75rem,calc((100vw_-_3rem)/6))] md:text-8xl leading-[0.95] md:leading-none short:text-[3.75rem] short:leading-[0.95]"
              style={{ letterSpacing: "-0.04em" }}
            >
              Jacob J. Choi
            </h1>

            <p className="serif text-xl md:text-2xl mt-5 short:mt-3">
              <span style={{ color: "var(--cyan)" }}>AI Engineer</span>
              <span className="mono text-base mx-3" style={{ color: "var(--text-tertiary)" }}>
                ×
              </span>
              <span style={{ color: "var(--violet)" }}>Musician</span>
            </p>

            <p
              className="serif italic text-lg mt-5 short:mt-3"
              style={{ color: "var(--text-secondary)" }}
            >
              {personalInfo.status}
            </p>
          </m.div>

          <m.div
            className="mt-2"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={reduce ? INSTANT : { duration: 0.8, delay: 0.3 }}
          >
            <Waveform />
          </m.div>

          <m.div
            className={`mt-10 ${PROSE} space-y-5`}
            initial={{ opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            transition={reduce ? INSTANT : { duration: 0.6, delay: 0.5, ease: [0.22, 0.61, 0.36, 1] }}
          >
            <p className="lead" style={{ color: "var(--text-primary)" }}>
              <AnnotatedText segments={personalInfo.bio.intro.segments} />
            </p>
            <p className="body-copy" style={{ color: "var(--text-secondary)" }}>
              <AnnotatedText segments={personalInfo.bio.focus.segments} />
            </p>
          </m.div>
        </header>

        {/* ----------------------------------------------------- Currently */}
        <Section num={ROMAN[0]} label="Currently" id="work">
          <ul>
            {currentExperience.map((e) => (
              <li
                key={e.id}
                className={ROW}
                style={{ borderBottom: rule }}
              >
                <span className="serif item-title sm:shrink-0">{e.title}</span>
                <span
                  className="mono meta sm:text-right"
                  style={{ color: "var(--text-secondary)" }}
                >
                  <ExternalOrText link={e.link}>{e.company}</ExternalOrText>
                </span>
              </li>
            ))}
          </ul>
        </Section>

        {/* ------------------------------------------------------ Projects */}
        <Section num={ROMAN[1]} label="Projects">
          <div>
            {projects.map((p) => (
              <a
                key={p.id}
                href={p.link}
                target="_blank"
                rel="noopener noreferrer"
                className={`project-row block ${ROW_Y} focus-ring`}
                style={{ borderBottom: rule }}
              >
                <h3 className="serif item-title">
                  <TitleWithArrow title={p.title} />
                </h3>
                <p
                  className={`body-copy mt-1.5 ${PROSE}`}
                  style={{ color: "var(--text-secondary)" }}
                >
                  {p.description}
                </p>
                <div className="flex flex-wrap gap-2 mt-3">
                  {p.tech.split(", ").map((t) => (
                    <span key={t} className="mono pill">
                      {t}
                    </span>
                  ))}
                </div>
              </a>
            ))}
          </div>
        </Section>

        {/* --------------------------------------------------------- Posts */}
        {HAS_POSTS && (
          <Section num={ROMAN[2]} label="Posts" id="posts">
            <ul>
              {postsByDate.map((p) => (
                <li key={p.slug} style={{ borderBottom: rule }}>
                  <Link href={`/posts/${p.slug}`} className={`${ROW} title-link focus-ring`}>
                    <span className="serif item-title">{p.title}</span>
                    <time
                      dateTime={p.date}
                      className="mono meta sm:shrink-0 sm:text-right"
                      style={{ color: "var(--text-secondary)" }}
                    >
                      {formatPostDate(p.date)}
                    </time>
                  </Link>
                </li>
              ))}
            </ul>
          </Section>
        )}

        {/* ----------------------------------------------------- Past Life */}
        <Section num={ROMAN[2 + AFTER_POSTS]} label="Past Life">
          <ul>
            {pastExperience.map((e) => (
              <li
                key={e.id}
                className={ROW}
                style={{ borderBottom: rule }}
              >
                <span className="sm:shrink-0">
                  <span className="serif item-title">
                    <TitleLink link={e.link} title={e.title} />
                  </span>
                  {e.mentorText && (
                    <span
                      className="block mono meta mt-0.5"
                      style={{ color: "var(--text-tertiary)" }}
                    >
                      <ExternalOrText link={e.mentorLink}>{e.mentorText}</ExternalOrText>
                    </span>
                  )}
                </span>
                <span
                  className="mono meta sm:text-right"
                  style={{ color: "var(--text-secondary)" }}
                >
                  {e.company}
                </span>
              </li>
            ))}
          </ul>
        </Section>

        {/* ------------------------------------------ Honors & Credentials */}
        <Section num={ROMAN[3 + AFTER_POSTS]} label="Honors & Credentials">
          <ul>
            {certifications.map((c) => (
              <li
                key={c.id}
                className={ROW}
                style={{ borderBottom: rule }}
              >
                <span className="serif item-title sm:shrink-0">
                  <TitleLink link={c.link} title={c.title} />
                </span>
                <span
                  className="mono meta sm:text-right"
                  style={{ color: "var(--text-secondary)" }}
                >
                  {c.issuer} · {c.year}
                </span>
              </li>
            ))}
            {awards.map((a) => (
              <li
                key={`award-${a.id}`}
                className={ROW}
                style={{ borderBottom: rule }}
              >
                <span className="serif item-title sm:shrink-0">
                  <TitleLink link={a.link} title={a.title} />
                </span>
                <span
                  className="mono meta sm:text-right"
                  style={{ color: "var(--text-secondary)" }}
                >
                  <ExternalOrText link={a.issuerLink}>{a.issuer}</ExternalOrText> · {a.year}
                </span>
              </li>
            ))}
          </ul>
        </Section>

        {/* --------------------------------------------------- Beyond Work */}
        {/* Named by domain, not by prestige, for two reasons. It has to describe
            BOTH groups in achievementGroups (entrepreneurship competitions as well
            as performance), and it has to stay distinguishable from section IV,
            "Honors & Credentials". Synonyms of "honors" such as "Achievements"
            fail the second test. */}
        <Section num={ROMAN[4 + AFTER_POSTS]} label="Beyond Work">
          <div>
            {achievementGroups.map((group) => (
              <div key={group.id} className={ROW_Y} style={{ borderBottom: rule }}>
                <h3 className="serif item-title mb-2">{group.title}</h3>
                <ul className="flex flex-wrap items-center gap-x-2 gap-y-1.5 mono meta">
                  {group.items.map((it, idx) => (
                    <li key={idx} className="flex items-center gap-2">
                      <span style={{ color: "var(--text-secondary)" }}>
                        <ExternalOrText link={it.link}>{it.text}</ExternalOrText>
                      </span>
                      {idx < group.items.length - 1 && (
                        <span style={{ color: "var(--text-tertiary)" }}>·</span>
                      )}
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </Section>

        {/* ------------------------------------------------------- Contact */}
        <Section num={ROMAN[5 + AFTER_POSTS]} label="Contact" id="contact">
          {/* pt-5 matches the ROW_Y top padding every other section opens with,
              so the gap under each section heading is the same 28px everywhere. */}
          <p
            className={`body-copy ${PROSE} pt-5`}
            style={{ color: "var(--text-secondary)" }}
          >
            {personalInfo.contactBlurb}
          </p>
          <a
            href={`mailto:${personalInfo.email}`}
            className="name-gradient inline-block font-medium tracking-[-0.02em] text-2xl md:text-3xl mt-4 focus-ring"
          >
            {personalInfo.email}
          </a>
          <div className="flex items-center gap-6 mt-8 text-2xl">
            {socialLinks.map((s) => (
              <a
                key={s.name}
                href={s.url}
                target="_blank"
                rel="noopener noreferrer"
                aria-label={s.name}
                className="social-ico focus-ring"
                style={{ color: SOCIALS[s.name].color }}
              >
                {SOCIALS[s.name].icon}
              </a>
            ))}
          </div>
        </Section>
      </main>

      {/* -------------------------------------------------------- Footer */}
      {/* Outside <main> and on the site bar's width (max-w-5xl, same gutters as
          src/components/Global/SiteHeader.tsx), so the page is framed top and
          bottom by the same edges while the sections keep the reading column. */}
      <footer
        className="mx-auto max-w-5xl px-6 md:px-8 mt-12 pb-16 md:pb-24 mono meta"
        style={{ color: "var(--text-tertiary)" }}
      >
        <div
          className="pt-8 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
          style={{ borderTop: "1px solid var(--rule)" }}
        >
          <span className="flex items-center gap-2.5">
            © {year}
            <SignatureMark className="h-8 w-auto" />
          </span>
          <span>Built with Next.js &amp; Framer Motion</span>
        </div>
      </footer>
    </>
  );
}
