import Link from "next/link";

import { DEFERRED_IMAGE_PLACEHOLDER, ImageDeferrer } from "@/components/media/image-deferrer";
import { bookCoverSrc } from "@/lib/asset-map";

import { MarqueeMotion } from "./marquee-motion";

/**
 * A shelf that keeps moving.
 *
 * WHY IT IS CSS AND NOT JAVASCRIPT.
 * One `@keyframes` translating one element. No timer per card, no scroll
 * listener, no React state, no re-render — the compositor moves a single
 * transformed layer and the main thread never hears about it. This is a
 * Server Component: the whole section ships as static HTML and hydrates
 * nothing.
 *
 * HOW THE LOOP HIDES ITS SEAM.
 * The track holds the catalogue twice, end to end, and animates from
 * `translateX(-50%)` to `translateX(0)`. At the moment it snaps back, the
 * pixels under the viewport are identical to the pixels that were there a
 * frame earlier, because the second copy is the first copy. There is no jump
 * and no gap to see.
 *
 * WHY IT RUNS LEFT → RIGHT.
 * Asked for, and it is the right choice: a shelf drifting rightwards reads as
 * browsing along a bookcase. Rightward motion means starting at -50% and
 * ending at 0, which is why the animation runs in that direction rather than
 * the more usual 0 → -50%.
 *
 * SPEED. Roughly 34 px/s on desktop — slow enough to read a spine without
 * chasing it, which is the difference between a library and a stock ticker.
 * The duration is derived from the number of books so adding a title does not
 * silently speed the shelf up.
 */
export interface MarqueeBook {
  slug: string;
  title: string;
  authors: string[];
}

/**
 * The card advance at the widest breakpoint (card + gap), used only to give
 * the server a sensible starting duration. The real pace is calibrated in the
 * browser from the measured lane width, because the card size is
 * breakpoint-dependent and one fixed duration would mean a different speed at
 * every width. See `<MarqueeMotion>`.
 */
const CARD_ADVANCE = 216 + 26;
const PIXELS_PER_SECOND = 34;

export interface ShelfCategory {
  slug: string;
  name: string;
}

export function BookMarquee({ books, categories = [] }: { books: MarqueeBook[]; categories?: ShelfCategory[] }) {
  /**
   * A book with no cover in the asset manifest is left off the shelf rather
   * than rendered as a hole. `bookCoverSrc` also returns null for art whose
   * aspect ratio is wrong for a cover, which is the manifest catching a bad
   * file — exactly the case where showing it would look worse than not.
   */
  const shelf = books
    .map((b) => ({
      ...b,
      // The manifest still decides whether a cover exists at all; the shelf
      // just points at the small build of it.
      cover: bookCoverSrc(b.slug)?.replace("/images/books/", "/images/books/thumb/") ?? null,
    }))
    .filter((b): b is MarqueeBook & { cover: string } => Boolean(b.cover));

  // Below three there is nothing to loop; the shelf would just sit there.
  if (shelf.length < 3) return null;

  const seconds = Math.round((shelf.length * CARD_ADVANCE) / PIXELS_PER_SECOND);
  // The duplicate is aria-hidden so a screen reader hears the catalogue once,
  // not twice. Sighted users see one continuous shelf either way.
  const lane = [
    { copy: shelf, hidden: false },
    { copy: shelf, hidden: true },
  ];

  return (
    <section data-scroller className="relative overflow-hidden py-[clamp(2.5rem,5vw,5rem)]" aria-labelledby="shelf-heading">
      <ImageDeferrer />
      <div className="flex flex-wrap items-end justify-between gap-x-10 gap-y-3 px-[var(--gutter)]">
        <h2 id="shelf-heading" className="font-serif text-[clamp(1.8rem,3vw,3rem)] font-[560] leading-[1.1] tracking-[-0.018em] text-balance">
          {`${books.length} books on one long shelf`}
        </h2>
        <Link href="/books" className="py-1 font-bold underline decoration-1 underline-offset-[0.22em] hover:decoration-2">
          See them all
        </Link>
      </div>

      {/* The wrapper is `<MarqueeMotion>`: it owns the speed, and nothing
          else. Hover slows the track by changing `playbackRate`, which the
          spec guarantees preserves position — see that file for what the old
          CSS-duration approach did instead. */}
      <MarqueeMotion>
        <div
          /* No gap BETWEEN the lanes — each lane carries its own trailing
             gap instead. `translateX(-50%)` is half the track, so a gap
             between the lanes makes the travel half a gap short of one lane
             and the loop drifts by that much every cycle. Measured: 9px. */
          className="marquee-track flex w-max"
          style={{ ["--marquee-duration" as string]: `${seconds}s` }}
        >
          {lane.map((l, li) => (
            <ul
              key={li}
              aria-hidden={l.hidden || undefined}
              className="flex shrink-0 list-none"
            >
              {l.copy.map((b) => (
                <li key={`${li}-${b.slug}`} className="w-[166px] shrink-0 sm:w-[190px] lg:w-[210px] xl:w-[242px]">
                  {/*
                    FEWER BOOKS, BIGGER BOOKS. The first shelf put 12+ covers on a desktop screen at 132px each: a
                    contact sheet, not a bookshelf. Now about 7.7 are visible at 1854px, 6.0 at 1280, 4.0 at 768 and
                    2.3 at 390.

                    THE BOARD THEY STAND ON is each card's own lower edge. The space between two books is padding
                    inside the card, not a gap between cards, so the edges meet and the board runs on without a break,
                    across the seam of the loop too.
                  */}
                  <Link
                    href={`/books/${b.slug}`}
                    tabIndex={l.hidden ? -1 : undefined}
                    className="group/card block focus-visible:outline-none"
                  >
                    <span className="block border-b-[3px] border-ink/25 pe-4 pt-2 sm:pe-5 xl:pe-[26px]">
                      <span className="relative block aspect-[2/3] origin-bottom overflow-hidden rounded-[2px] bg-surface-low shadow-[5px_0_9px_-5px_rgb(0_0_0/0.55)] transition-transform duration-300 group-hover/card:-translate-y-1.5 group-focus-visible/card:outline-[3px] group-focus-visible/card:-outline-offset-[3px] group-focus-visible/card:outline-glow motion-reduce:transition-none motion-reduce:group-hover/card:translate-y-0">
                        {/*
                          A plain <img> against a pre-built 264px thumbnail,
                          deliberately — not next/image.

                          `next/image` emits a fifteen-entry srcset up to 3840w
                          for every cover and falls back to `src=…&w=3840`. Fifty
                          four of those on one page is fifty four optimiser
                          round-trips for pictures rendered 132px wide, and it
                          locked the renderer up hard enough that screenshots
                          timed out. These are fixed-size thumbnails of local
                          files: one static 2x asset each, 15 KB, is the whole
                          job.

                          THE FILE IS ASKED FOR WHEN THE CARD IS ABOUT TO BE SEEN, not
                          when the browser decides it is "near": `src` is a 1x1
                          placeholder and `data-src` the real address, swapped in by
                          `<ImageDeferrer>` (mounted once, at the top of this section). On a slow link
                          Chrome widens `loading="lazy"` to a few thousand pixels, so
                          these twelve (~550 kB) were requested 1.7 s in, while the
                          hero photograph — the page's largest paint — was still
                          arriving; `fetchpriority="low"` alone changed nothing over
                          HTTP/1.1. See `image-deferrer.tsx` for the measurement.
                        */}
                        {/* eslint-disable-next-line @next/next/no-img-element -- see above: fixed-size local thumbnail, next/image is the regression here */}
                        <img
                          src={DEFERRED_IMAGE_PLACEHOLDER}
                          data-src={b.cover}
                          alt={l.hidden ? "" : `${b.title} — cover`}
                          width={432}
                          height={648}
                          fetchPriority="low"
                          decoding="async"
                          className="h-full w-full object-cover"
                        />
                        {/* No JavaScript, no <ImageDeferrer>: the real file, drawn over the placeholder. */}
                        <noscript>
                          {/* eslint-disable-next-line @next/next/no-img-element -- as above */}
                          <img src={b.cover} alt="" width={432} height={648} className="absolute inset-0 h-full w-full object-cover" />
                        </noscript>
                      </span>
                    </span>
                    <span className="mt-3 line-clamp-2 pe-4 text-[1.0625rem] leading-snug text-fg-mid group-hover/card:text-ink group-hover/card:underline group-hover/card:decoration-1 group-hover/card:underline-offset-[0.2em]">
                      {b.title}
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          ))}
        </div>

        {/* The shelf runs out of the frame rather than stopping at an edge. */}
        <div
          aria-hidden
          className="pointer-events-none absolute inset-y-0 left-0 w-16 sm:w-28"
          style={{ background: "linear-gradient(90deg, rgb(var(--vp-ground)) 0%, rgb(var(--vp-ground)/0) 100%)" }}
        />
        <div
          aria-hidden
          className="pointer-events-none absolute inset-y-0 right-0 w-16 sm:w-28"
          style={{ background: "linear-gradient(270deg, rgb(var(--vp-ground)) 0%, rgb(var(--vp-ground)/0) 100%)" }}
        />
      </MarqueeMotion>

      {categories.length > 0 && (
        <nav aria-label="Books by category" className="mt-8 px-[var(--gutter)] sm:mt-10">
          <ul className="flex flex-wrap gap-x-7 gap-y-1">
            {categories.map((c) => (
              <li key={c.slug}>
                <Link href={`/categories/${c.slug}`} className="inline-block py-1 underline decoration-1 underline-offset-[0.22em] hover:decoration-2">
                  {c.name}
                </Link>
              </li>
            ))}
          </ul>
        </nav>
      )}
    </section>
  );
}
