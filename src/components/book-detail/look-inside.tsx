"use client";

import { ChevronLeft, ChevronRight } from "lucide-react";
import Image from "next/image";
import { useCallback, useEffect, useRef, useState } from "react";

import { Dialog, DialogBody, DialogClose } from "@/components/ui/dialog";
import type { LookInsideTile } from "@/lib/book-detail";

import { HEADING, MAIN_BUTTON, SECTION } from "./look";

/**
 * How wide a tile is drawn, for the browser's choice of file. Every tile of the row is as
 * tall as the others, 240 px on a phone and 340 px from `sm`, except a wide picture on a
 * phone: that one is as wide as the screen allows less a piece of the next tile, so the row
 * shows that it goes on.
 */
export function tileSizes(width: number, height: number): string {
  const ratio = width / height;
  const wide = ratio > 1.15;
  return `(min-width: 640px) ${Math.round(340 * ratio)}px, ${wide ? "min(calc(100vw - 88px), 440px)" : `${Math.round(240 * ratio)}px`}`;
}

/**
 * Look inside: what is in the book, large enough to read, before anyone buys it. First the
 * book's own A+ pictures, then real pages (made from the same PDF the buyer gets), then the
 * back cover and the passages. The row shows the first of them; the button or any tile opens
 * a viewer that steps through all.
 *
 * It never shows another book's picture, repeats one, or fills up a book that has little:
 * `lookInsideTiles` builds the list from files that exist under this book's slug.
 */
export function LookInside({
  title,
  note,
  strip,
  all,
}: {
  title: string;
  /** One line about what the pages are ("The first four pages of Chapter One."). */
  note: string | null;
  /** What the row shows. */
  strip: LookInsideTile[];
  /** Everything the viewer steps through (a superset of `strip`, in the same order). */
  all: LookInsideTile[];
}) {
  const [open, setOpen] = useState(false);
  const [index, setIndex] = useState(0);

  // Focus goes back to whatever opened the viewer: `Dialog` remembers the active element itself.
  const openAt = useCallback(
    (id: string) => {
      setIndex(Math.max(0, all.findIndex((t) => t.id === id)));
      setOpen(true);
    },
    [all],
  );

  if (strip.length === 0) return null;

  return (
    <section id="preview" aria-labelledby="look-inside-heading" className={`${SECTION} bg-ground-deep/45 !pr-0`}>
      <div className="flex flex-wrap items-end justify-between gap-x-12 gap-y-5 pr-[var(--gutter)]">
        <div>
          <h2 id="look-inside-heading" className={HEADING}>
            Look inside
          </h2>
          <p className="mt-3 max-w-[60ch] text-pretty text-[1.125rem] leading-[1.5]">{note ?? `What is between the covers of ${title}.`}</p>
        </div>
        <button type="button" onClick={() => openAt(all[0]!.id)} className={`${MAIN_BUTTON} cursor-pointer`}>
          Read preview
        </button>
      </div>

      {/* Every tile keeps the shape of its picture, so nothing is cropped. The row scrolls inside itself; the page never does. */}
      <ul aria-label={`Pictures from ${title}`} className="mt-7 flex snap-x snap-proximity items-start gap-4 overflow-x-auto scroll-pl-1 py-1 pl-1 pr-[var(--gutter)] [scrollbar-width:thin] sm:gap-5">
        {strip.map((t) => {
          const wide = t.width / t.height > 1.15;
          return (
            <li key={t.id} className="shrink-0 snap-start">
              <button
                type="button"
                onClick={() => openAt(t.id)}
                aria-label={`Open: ${t.alt}`}
                className={`group block cursor-pointer text-left ${wide ? "w-[min(calc(100vw_-_88px),440px)] sm:w-auto" : ""}`}
              >
                <span
                  className={`relative block overflow-hidden bg-[#f8f4ea] shadow-[6px_8px_20px_-8px_rgb(4_24_28/0.6)] transition-shadow duration-300 group-hover:shadow-[8px_14px_30px_-8px_rgb(4_24_28/0.75)] sm:h-[340px] sm:w-auto ${wide ? "w-full" : "h-[240px]"}`}
                  style={{ aspectRatio: `${t.width} / ${t.height}` }}
                >
                  <Image src={t.src} alt="" fill sizes={tileSizes(t.width, t.height)} className={`object-cover ${t.kind === "page" ? "mix-blend-multiply" : ""}`} />
                </span>
              </button>
              {t.caption && <p className="mt-2 text-ink-mid">{t.caption}</p>}
            </li>
          );
        })}
      </ul>

      <Viewer title={title} tiles={all} index={index} setIndex={setIndex} open={open} onOpenChange={setOpen} />
    </section>
  );
}

const STEP =
  "absolute top-1/2 flex h-12 w-12 -translate-y-1/2 cursor-pointer items-center justify-center rounded-[3px_3px_12px_3px] bg-ground/90 text-ink transition-opacity hover:bg-ink hover:text-on-ink disabled:pointer-events-none disabled:opacity-0";

function Viewer({
  title,
  tiles,
  index,
  setIndex,
  open,
  onOpenChange,
}: {
  title: string;
  tiles: LookInsideTile[];
  index: number;
  setIndex: (i: number) => void;
  open: boolean;
  onOpenChange: (o: boolean) => void;
}) {
  const last = tiles.length - 1;
  const step = useCallback((d: number) => setIndex(Math.max(0, Math.min(last, index + d))), [index, last, setIndex]);
  const touch = useRef<{ x: number; y: number } | null>(null);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "ArrowRight") step(1);
      else if (e.key === "ArrowLeft") step(-1);
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [open, step]);

  const tile = tiles[Math.min(index, last)];
  if (!tile) return null;

  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
      labelledBy="look-inside-viewer-title"
      size="xl"
      panelClassName="chrome !rounded-[4px_4px_0_0] sm:!rounded-[4px_4px_26px_4px] !border-0 !bg-ground font-text text-[1.0625rem] leading-normal text-ink"
    >
      <div className="flex flex-none items-start gap-3 py-3 pl-5 pr-2 sm:pl-8 sm:pr-4">
        <div className="min-w-0 flex-1">
          <h2 id="look-inside-viewer-title" className="truncate pb-[0.1em] font-serif text-[1.375rem] font-semibold leading-[1.15] tracking-[-0.01em] sm:text-[1.75rem]">
            Look inside {title}
          </h2>
          <p className="tabular-nums text-ink-mid" aria-live="polite">
            {Math.min(index, last) + 1} / {tiles.length}
            {tile.caption ? `, ${tile.caption.charAt(0).toLowerCase()}${tile.caption.slice(1)}` : ""}
          </p>
        </div>
        <DialogClose aria-label="Close preview" className="!rounded-[3px_3px_12px_3px] !text-ink hover:!bg-ink hover:!text-on-ink" />
      </div>

      <DialogBody className="bg-ground-deep p-3 sm:p-6">
        <div
          className="relative mx-auto flex max-w-full items-center justify-center"
          onTouchStart={(e) => {
            const t = e.touches[0];
            touch.current = t ? { x: t.clientX, y: t.clientY } : null;
          }}
          onTouchEnd={(e) => {
            const start = touch.current;
            touch.current = null;
            const t = e.changedTouches[0];
            if (!start || !t) return;
            const dx = t.clientX - start.x;
            // a deliberate sideways swipe only: a vertical scroll must not turn the page
            if (Math.abs(dx) > 50 && Math.abs(dx) > 2 * Math.abs(t.clientY - start.y)) step(dx < 0 ? 1 : -1);
          }}
        >
          {/* eslint-disable-next-line @next/next/no-img-element -- already a right-sized WebP from /public, in a viewer that must open at once */}
          <img
            key={tile.id}
            src={tile.src}
            alt={tile.alt}
            width={tile.width}
            height={tile.height}
            decoding="async"
            className={`block h-auto max-h-[calc(100dvh-230px)] w-auto max-w-full object-contain shadow-[8px_10px_28px_-8px_rgb(4_24_28/0.6)] ${tile.kind === "page" ? "sepia-[0.09]" : ""}`}
          />
          {tiles.length > 1 && (
            <>
              <button type="button" onClick={() => step(-1)} disabled={index === 0} aria-label="Previous picture" className={`${STEP} left-0`}>
                <ChevronLeft aria-hidden className="h-6 w-6" />
              </button>
              <button type="button" onClick={() => step(1)} disabled={index === last} aria-label="Next picture" className={`${STEP} right-0`}>
                <ChevronRight aria-hidden className="h-6 w-6" />
              </button>
            </>
          )}
        </div>

        {tiles.length > 1 && (
          <div className="mt-4 flex gap-2.5 overflow-x-auto p-1" role="group" aria-label="All pictures">
            {tiles.map((t, i) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setIndex(i)}
                aria-label={`Show picture ${i + 1}: ${t.caption || t.kind}`}
                aria-current={i === index ? "true" : undefined}
                className={`relative h-16 shrink-0 cursor-pointer overflow-hidden ${i === index ? "shadow-[0_0_0_3px_rgb(var(--vp-glow))]" : "shadow-[0_0_0_1px_rgb(var(--vp-ink)/0.35)] hover:shadow-[0_0_0_2px_rgb(var(--vp-ink))]"}`}
                style={{ aspectRatio: `${t.width} / ${t.height}` }}
              >
                <Image src={t.src} alt="" fill sizes="120px" className="object-cover" />
              </button>
            ))}
          </div>
        )}
      </DialogBody>
    </Dialog>
  );
}
