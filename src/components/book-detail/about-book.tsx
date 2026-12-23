import Image from "next/image";
import Link from "next/link";

import type { Highlight } from "@/lib/book-detail";

import { HEADING, LINK, SECTION, SMALL_HEADING, TEXT } from "./look";

/**
 * The description in its own paragraphs, the same in a few words, whom it is for, and who
 * wrote it.
 *
 * Every line is the catalogue's. The few words are things the description itself says (`bookHighlights`, with a test that holds them to it); whom it is for is the
 * catalogue's sentence. An author with a biography on file gets it; one without gets a name
 * and the books they wrote, never a biography made up for the page, and a portrait only
 * where there is a file of one.
 */

export interface AuthorProfile {
  slug: string;
  name: string;
  bio: string | null;
  portraitSrc: string | null;
  /** What the catalogue shows about an author without a biography: the books. */
  line: string | null;
}

export function AboutBook({ paragraphs, highlights, reader, facts }: { paragraphs: readonly string[]; highlights: readonly Highlight[]; reader: string | null; facts: readonly string[] }) {
  if (paragraphs.length === 0) return null;
  const aside = highlights.length > 0 || Boolean(reader) || facts.length > 0;
  return (
    <section id="about-the-book" aria-labelledby="about-book-heading" className={`${SECTION} ${aside ? "grid gap-x-[clamp(2rem,6vw,7rem)] gap-y-10 lg:grid-cols-[minmax(0,1fr)_minmax(0,0.6fr)]" : ""}`}>
      <div>
        <h2 id="about-book-heading" className={HEADING}>
          About the book
        </h2>
        <div className={`${TEXT} mt-5 grid gap-[0.9em]`}>
          {paragraphs.map((p, i) => (
            <p key={i}>{p}</p>
          ))}
        </div>
      </div>
      {aside && (
        <div className="grid content-start gap-10 lg:pt-2">
          {highlights.length > 0 && (
            <div>
              <h3 className={SMALL_HEADING}>In short</h3>
              <ul className="mt-4">
                {highlights.map((h) => (
                  <li key={h.label} className="border-t border-ink/25 py-2.5 leading-[1.45] last:border-b">
                    {h.label}
                  </li>
                ))}
              </ul>
            </div>
          )}
          {reader && (
            <div>
              <h3 className={SMALL_HEADING}>Who it is for</h3>
              <p className="mt-3 max-w-[52ch] text-[1.125rem] leading-[1.55]">{reader}</p>
            </div>
          )}
          {facts.length > 0 && <p className="max-w-[52ch] leading-[1.55] text-ink-mid">{facts.join(", ")}</p>}
        </div>
      )}
    </section>
  );
}

export function AboutAuthors({ authors }: { authors: readonly AuthorProfile[] }) {
  if (authors.length === 0) return null;
  return (
    <section id="about-the-author" aria-labelledby="author-heading" className={`${SECTION} bg-ground-deep/45`}>
      <h2 id="author-heading" className={HEADING}>
        {authors.length > 1 ? "The authors" : "The author"}
      </h2>
      <ul className="mt-6 grid gap-8">
        {authors.map((a) => (
          <li key={a.slug} className={a.portraitSrc ? "grid gap-x-8 gap-y-4 sm:grid-cols-[8.5rem_minmax(0,1fr)]" : ""}>
            {a.portraitSrc && (
              <span className="relative block aspect-[4/5] w-[8.5rem] overflow-hidden rounded-[3px_3px_22px_3px]">
                <Image src={a.portraitSrc} alt={`Portrait of ${a.name}`} fill sizes="136px" className="object-cover object-top" />
              </span>
            )}
            <div>
              <h3 className={SMALL_HEADING}>{a.name}</h3>
              {a.bio ? <p className={`${TEXT} mt-2 line-clamp-[12]`}>{a.bio.replace(/\s*\n+\s*/g, " ")}</p> : a.line ? <p className={`${TEXT} mt-2`}>{a.line}</p> : null}
              <p className="mt-3">
                <Link href={`/authors/${a.slug}`} className={`inline-flex min-h-11 items-center font-bold ${LINK}`}>
                  More about {a.name}
                </Link>
              </p>
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}
