"use client";

import { ChevronLeft, ChevronRight } from "lucide-react";
import Image, { type ImageLoaderProps } from "next/image";
import { type KeyboardEvent, type MouseEvent, useCallback, useEffect, useRef, useState } from "react";

import { COVER_COPIES } from "@/lib/cover-copies";
import staticImageLoader from "@/lib/static-image-loader";

import { type OpenVia, clickVia, offerLine } from "./library-list";
import type { LibraryShelf } from "./library-shelves";

/**
 * The library in 2D: every shelf a strip of covers that scrolls sideways.
 *
 * It is what a phone opens on (`openingView`): on a phone the tower is a long
 * wait for a small picture, and a row of covers under the thumb is the quicker
 * way to a book. It is also the library for any screen without the 3D view — a
 * browser without WebGL 2, a reader saving data, a scene that failed, or a
 * reader who chose it.
 *
 * A STRIP IS A LIST. Each shelf is a section with its heading (the shelf's name
 * and how many books it holds) and a list of real links to the books' pages, in
 * the server's HTML. The strip scrolls sideways with the finger, the trackpad or
 * the keyboard, snapping each cover to its start edge; the next cover always
 * peeks in at the right, so it reads as a row that goes on. Tab walks the
 * covers in order and the browser scrolls each one into view; ← and → step
 * along the row too. On a screen with a mouse, two buttons page the strip.
 *
 * A plain press opens Quick View; ⌘/Ctrl/Shift-click and middle-click open the
 * book's page, as everywhere else in the library.
 */

/** A cover's width: two and a bit in a phone's row, a fixed 168 px from a small tablet up. */
const ITEM = "w-[38vw] max-w-[10.5rem] sm:w-[10.5rem]";

/** The widest pre-built copy of a cover: the 432 px thumb. */
const WIDEST_COPY = COVER_COPIES[COVER_COPIES.length - 1][0];

/**
 * A strip's cover is never wider than 168 CSS px, so the 432 px thumb serves
 * any screen up to 2.5× and very nearly a 3× phone (137–163 px × 3). Left to
 * itself, a 3× phone's srcset asks for the 640 px candidate, which the site's
 * loader can only answer with the 1000 px original — 400–500 kB a cover:
 * measured on a throttled low-end Android (Slow 4G), the 2D library spent
 * about 55 s on those files, and the 3D view pressed meanwhile waited behind
 * them. Capped here, a strip draws the thumb at most.
 */
export function stripCoverLoader({ src, width, quality }: ImageLoaderProps): string {
  return staticImageLoader({ src, width: Math.min(width, WIDEST_COPY), quality });
}

function intercept(e: MouseEvent<HTMLAnchorElement>, key: string, onOpen: (key: string, via: OpenVia) => void) {
  if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
  e.preventDefault();
  onOpen(key, clickVia(e));
}

/** ← and → move along the strip, to the previous or next cover's link. */
function arrows(e: KeyboardEvent<HTMLAnchorElement>) {
  if (e.key !== "ArrowRight" && e.key !== "ArrowLeft") return;
  const li = e.currentTarget.closest("li");
  const next = e.key === "ArrowRight" ? li?.nextElementSibling : li?.previousElementSibling;
  const link = next?.querySelector("a");
  if (!link) return;
  e.preventDefault();
  link.focus();
}

function Strip({
  shelf,
  headingId,
  onOpen,
}: {
  shelf: LibraryShelf;
  headingId: string;
  /** A book was chosen, by its copy's `key` (`LibraryBook.key`). */
  onOpen: (key: string, via: OpenVia) => void;
}) {
  const list = useRef<HTMLUListElement>(null);
  const [ends, setEnds] = useState({ start: true, end: false });

  // Whether there is more to either side: the page buttons are disabled at an end.
  const measure = useCallback(() => {
    const ul = list.current;
    if (!ul) return;
    const start = ul.scrollLeft <= 2;
    const end = ul.scrollLeft + ul.clientWidth >= ul.scrollWidth - 2;
    setEnds((e) => (e.start === start && e.end === end ? e : { start, end }));
  }, []);
  useEffect(() => {
    const ul = list.current;
    if (!ul) return;
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(ul);
    ul.addEventListener("scroll", measure, { passive: true });
    return () => {
      observer.disconnect();
      ul.removeEventListener("scroll", measure);
    };
  }, [measure]);

  const page = (direction: 1 | -1) => {
    const ul = list.current;
    if (!ul) return;
    const item = ul.querySelector("li");
    // A page is what is in view less one cover, so the cover at the edge stays in sight.
    const step = Math.max(item?.offsetWidth ?? 0, ul.clientWidth - (item?.offsetWidth ?? 0));
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    ul.scrollBy({ left: direction * step, behavior: reduced ? "auto" : "smooth" });
  };

  const count = shelf.books.length;
  const name = shelf.category.name;
  return (
    <section id={`shelf-${shelf.category.slug}`} aria-labelledby={headingId} className="scroll-mt-36 py-6 sm:py-8">
      <div className="flex items-end justify-between gap-4 px-[var(--gutter)]">
        <h2 id={headingId} className="flex flex-wrap items-baseline gap-x-3 font-serif text-[clamp(1.5rem,2.2vw,2.1rem)] font-semibold leading-tight tracking-[-0.01em]">
          {name}
          <span className="font-text text-[1.0625rem] font-normal tracking-normal text-fg-mid">
            {count} {count === 1 ? "book" : "books"}
          </span>
        </h2>
        {/* A finger swipes the strip; a mouse gets two buttons. Hidden from the reading order: the links are the content. */}
        <div className="hidden shrink-0 gap-2 pointer-fine:flex">
          {([-1, 1] as const).map((direction) => (
            <button
              key={direction}
              type="button"
              onClick={() => page(direction)}
              disabled={direction === -1 ? ends.start : ends.end}
              aria-label={direction === -1 ? `Earlier books on ${name}` : `Later books on ${name}`}
              className="flex h-11 w-11 items-center justify-center rounded-[2px_2px_12px_2px] shadow-[inset_0_0_0_2px_rgb(var(--vp-ink)/0.45)] transition-colors hover:bg-ink hover:text-on-ink disabled:pointer-events-none disabled:opacity-35"
            >
              {direction === -1 ? <ChevronLeft aria-hidden className="h-5 w-5" /> : <ChevronRight aria-hidden className="h-5 w-5" />}
            </button>
          ))}
        </div>
      </div>
      <ul
        ref={list}
        aria-labelledby={headingId}
        // `relative`: the strip is the containing block of its links' visually hidden text (`sr-only` is absolute), so
        // the strip clips it. Without it that text, at the far end of a long strip, widened the whole page on a phone.
        className="relative mt-4 flex snap-x snap-mandatory gap-4 overflow-x-auto overscroll-x-contain scroll-px-[var(--gutter)] px-[var(--gutter)] pb-4 [scrollbar-width:none] sm:gap-6 [&::-webkit-scrollbar]:hidden"
      >
        {shelf.books.map((b) => (
          <li key={b.key} className={`${ITEM} shrink-0 snap-start`}>
            <a
              href={`/books/${b.item.slug}`}
              data-opens-in-place=""
              onClick={(e) => intercept(e, b.key, onOpen)}
              onKeyDown={arrows}
              className="group block"
            >
              <span
                className="relative block overflow-hidden rounded-[2px_3px_3px_2px] bg-ground-deep shadow-[0_10px_22px_-8px_rgb(0_0_0/0.6)]"
                style={{ aspectRatio: `1 / ${b.aspect}` }}
              >
                {b.item.coverSrc ? (
                  <Image
                    src={b.item.coverSrc}
                    loader={stripCoverLoader}
                    alt=""
                    fill
                    sizes="(min-width: 640px) 168px, 38vw"
                    className="object-cover transition-transform duration-300 group-hover:scale-[1.03] motion-reduce:transition-none motion-reduce:group-hover:scale-100"
                  />
                ) : null}
              </span>
              <span className="mt-3 line-clamp-2 block font-bold leading-snug group-hover:underline group-hover:underline-offset-[0.2em]">{b.item.title}</span>
              <span className="block truncate text-fg-mid">
                {b.item.author}
                <span className="sr-only">. {offerLine(b)}.</span>
              </span>
            </a>
          </li>
        ))}
      </ul>
    </section>
  );
}

export function LibraryStrips({
  shelves,
  onOpen,
}: {
  shelves: readonly LibraryShelf[];
  /** A book was chosen, by its copy's `key` (`LibraryBook.key`). */
  onOpen: (key: string, via: OpenVia) => void;
}) {
  return (
    <div className="pb-[clamp(1.5rem,4vw,3.5rem)] pt-2" data-library-strips="">
      {shelves.map((shelf) => (
        <Strip key={shelf.category.slug} shelf={shelf} headingId={`shelf-${shelf.category.slug}-title`} onOpen={onOpen} />
      ))}
    </div>
  );
}
