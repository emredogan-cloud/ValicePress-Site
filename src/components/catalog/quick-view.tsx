"use client";

import { ChevronLeft, ChevronRight } from "lucide-react";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";

import { Dialog, DialogBody, DialogClose, DialogFooter } from "@/components/ui/dialog";
import { type EventProps, trackEvent } from "@/lib/analytics";
import type { BookLook } from "@/lib/book-look";
import { byline } from "@/lib/byline";
import { editionLabel } from "@/lib/format-badges";
import { formatCatalogPrice } from "@/lib/format";

import type { CatalogItem } from "./catalog-item";
import type { BookEdition } from "@/components/book-card";

/**
 * The quick look at a book: its covers and pages, its editions, and its price, which is
 * shown here for the first time. The shelves carry none.
 *
 * Every number on it is read from the book's own `book_formats` rows: the editions, the
 * price on each, the address on Amazon. There is no price written in this file, and there
 * must never be one.
 *
 * The pictures are the book's own, in a fixed order: front, back, up to two passages set
 * in type, and its inside pages when fewer than four of those exist (`@/lib/book-media`).
 *
 * The panel has three parts that never overlap, because an earlier one clipped its way out
 * on a phone: a header with the title and Close, which does not scroll; a body, the one
 * scroller (two of them side by side from `md`); a footer with the price and the way to
 * buy, always in sight.
 *
 * It takes the light of the page: stone by day on /books, night in the 3D library.
 */

export interface QuickViewProps {
  book: CatalogItem | null;
  /** Its pictures and its one line, where the page did not carry them. Until they are here the cover stands alone. */
  look?: BookLook;
  onClose: () => void;
  /**
   * `"amazon"`: open on the book's first Amazon edition, so the first way to buy
   * on the panel is "Buy on Amazon" — the spiral library's purchase path. A book
   * with no Amazon edition opens on its own edition, as always, and says it is
   * not on Amazon. Unset (the shelves of /books): the first edition in display order.
   */
  prefer?: "amazon";
  /** Where the panel was opened from, carried on its analytics events. */
  source?: "library";
}

/** Display order: what we sell ourselves first, then print by weight. */
const FORMAT_ORDER: Record<BookEdition["format"], number> = {
  ebook: 0,
  paperback: 1,
  hardcover: 2,
  large_print: 3,
};

function isBuyable(e: BookEdition): boolean {
  return e.availability === "available";
}

/**
 * What stands where a price would, for an edition with none recorded.
 *
 * A Kindle edition of a book this site also sells directly carries no price
 * of its own (see `withKindleEditions` in the catalog queries): the only price
 * on that row was ours. "Not priced yet" would be false — Amazon prices it —
 * so the panel says where the price is instead of inventing one.
 */
function unpricedLabel(e: BookEdition): string {
  return e.fulfillment === "amazon" ? "Price on Amazon" : "Not priced yet";
}

const BUTTON = "inline-flex min-h-12 items-center justify-center rounded-[3px_3px_14px_3px] px-6 text-[1.0625rem] font-bold transition-colors";
const MAIN = `${BUTTON} bg-ink text-on-ink hover:bg-ink-mid`;
const STEP =
  "absolute top-1/2 flex h-11 w-11 -translate-y-1/2 cursor-pointer items-center justify-center rounded-[3px_3px_12px_3px] bg-ground/85 text-ink transition-opacity hover:bg-ink hover:text-on-ink disabled:pointer-events-none disabled:opacity-0";

export function QuickView({ book, look, onClose, prefer, source }: QuickViewProps) {
  return (
    <Dialog
      open={book !== null}
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
      labelledBy={book ? `quick-view-${book.slug}` : undefined}
      size="xl"
      panelClassName="chrome !rounded-[4px_4px_0_0] sm:!rounded-[4px_4px_26px_4px] !border-0 !bg-ground font-text text-[1.0625rem] leading-normal text-ink"
    >
      {book ? <QuickViewContent book={book} look={look} prefer={prefer} source={source} /> : null}
    </Dialog>
  );
}

/** An edition a reader can be sent to Amazon for: Amazon's, on sale, with its own page. */
function onAmazon(e: BookEdition): boolean {
  return e.fulfillment === "amazon" && Boolean(e.amazonUrl);
}

function QuickViewContent({
  book,
  look,
  prefer,
  source,
}: {
  book: CatalogItem;
  look?: BookLook;
  prefer?: "amazon";
  source?: "library";
}) {
  const editions = (book.editions ?? [])
    .filter(isBuyable)
    .slice()
    .sort((a, b) => FORMAT_ORDER[a.format] - FORMAT_ORDER[b.format]);
  const hasAmazon = editions.some(onAmazon);

  // The edition the panel opens on when asked for Amazon — fixed for this
  // instance, which is one open of one book.
  const [opening] = useState<BookEdition | null>(() =>
    prefer === "amazon" ? (editions.find(onAmazon) ?? null) : null,
  );
  const [selected, setSelected] = useState<number>(() => (opening ? editions.indexOf(opening) : 0));
  const [previewIndex, setPreviewIndex] = useState(0);
  const touchStart = useRef<{ x: number; y: number } | null>(null);

  const current = editions[selected] ?? editions[0] ?? null;
  const tag: EventProps = source ? { source } : {};

  // NOTE ON RESETTING BETWEEN BOOKS: there is no effect here that zeroes
  // `selected` and `previewIndex` when the book changes, because the shell
  // mounts this component under `key={book.slug}`. React throws the old
  // instance away and the new one starts at its initial state — which is the
  // same outcome without a cascading render, and without a window in which
  // the panel shows one book's title beside another book's chosen edition.

  // The two commercial events the redesign exists to measure: the modal
  // opened, and a price became visible for the first time in the journey.
  // Fired once per mounted instance — the instance is the open. Opened on an
  // Amazon edition, the price on screen is that edition's.
  useEffect(() => {
    const from: EventProps = source ? { source } : {};
    trackEvent("quick_view_open", { slug: book.slug, ...from });
    const first = opening ?? (book.editions ?? []).filter(isBuyable)[0];
    if (first?.priceCents && first.priceCents > 0) {
      trackEvent("price_revealed", {
        slug: book.slug,
        format: first.format,
        price_cents: first.priceCents,
        ...from,
      });
    }
  }, [book, opening, source]);

  const panels =
    book.panels ?? look?.panels ?? (book.coverSrc ? [{ kind: "front" as const, src: book.coverSrc, alt: `Front cover of ${book.title}`, caption: "Front cover" }] : []);
  const promise = look?.promise;
  const hasPanels = panels.length > 0;
  const safeIndex = Math.min(previewIndex, Math.max(panels.length - 1, 0));
  const heading = `quick-view-${book.slug}`;

  const selectEdition = (i: number) => {
    setSelected(i);
    const e = editions[i];
    if (!e) return;
    trackEvent("format_selected", { slug: book.slug, format: e.format, ...tag });
    if (e.priceCents && e.priceCents > 0) {
      trackEvent("price_revealed", {
        slug: book.slug,
        format: e.format,
        price_cents: e.priceCents,
        ...tag,
      });
    }
  };

  const step = (delta: number) =>
    setPreviewIndex((i) => Math.max(0, Math.min(panels.length - 1, i + delta)));

  /**
   * Swipe between pages on a phone. Only a gesture that is clearly HORIZONTAL
   * counts: a thumb scrolling the dialog moves a little sideways too, and the
   * old handler turned that into a page flip.
   */
  const onTouchStart = (e: React.TouchEvent) => {
    const t = e.touches[0];
    touchStart.current = t ? { x: t.clientX, y: t.clientY } : null;
  };
  const onTouchEnd = (e: React.TouchEvent) => {
    const start = touchStart.current;
    touchStart.current = null;
    const t = e.changedTouches[0];
    if (!start || !t || panels.length < 2) return;
    const dx = t.clientX - start.x;
    const dy = t.clientY - start.y;
    if (Math.abs(dx) < 40 || Math.abs(dx) < Math.abs(dy) * 1.5) return;
    step(dx < 0 ? 1 : -1);
  };

  return (
    <>
      <div className="flex flex-none items-start gap-3 py-3 pl-5 pr-2 sm:py-5 sm:pl-8 sm:pr-4">
        <div className="min-w-0 flex-1">
          <h2 id={heading} className="line-clamp-2 pb-[0.14em] font-serif text-[1.5rem] font-semibold leading-[1.12] tracking-[-0.012em] text-balance sm:text-[2.1rem]">
            {book.title}
          </h2>
          <p className="mt-0.5 truncate text-ink-mid">{byline(book)}</p>
        </div>
        <DialogClose aria-label="Close quick view" className="!rounded-[3px_3px_12px_3px] !text-ink hover:!bg-ink hover:!text-on-ink" />
      </div>

      <DialogBody className="md:grid md:grid-cols-[minmax(0,1fr)_minmax(0,1.05fr)] md:grid-rows-[minmax(0,1fr)] md:overflow-hidden">
        <section
          aria-label="Preview"
          className="bg-ground-deep px-5 pb-4 pt-5 sm:px-8 sm:pb-6 sm:pt-7 md:flex md:min-h-0 md:flex-col"
          onTouchStart={onTouchStart}
          onTouchEnd={onTouchEnd}
        >
          {hasPanels ? (
            <>
              {/* Beside the editions the picture takes the room that is left, so its row of views is never cut off. */}
              <div className="relative flex justify-center md:min-h-0 md:flex-1 md:items-center">
                {/* eslint-disable-next-line @next/next/no-img-element -- one file from /public at the size it is shown */}
                <img
                  src={panels[safeIndex].src}
                  alt={panels[safeIndex].alt}
                  className="block h-auto max-h-[min(38dvh,380px)] w-auto max-w-full object-contain shadow-[10px_8px_24px_-6px_rgb(4_24_28/0.55)] sm:max-h-[min(54dvh,500px)] md:max-h-full"
                  decoding="async"
                />
                {panels.length > 1 && (
                  <>
                    <button type="button" onClick={() => step(-1)} disabled={safeIndex === 0} aria-label="Previous view" className={`${STEP} left-0`}>
                      <ChevronLeft aria-hidden className="h-5 w-5" />
                    </button>
                    <button type="button" onClick={() => step(1)} disabled={safeIndex === panels.length - 1} aria-label="Next view" className={`${STEP} right-0`}>
                      <ChevronRight aria-hidden className="h-5 w-5" />
                    </button>
                  </>
                )}
              </div>
              {panels.length > 1 && (
                <div className="mt-5 flex flex-none items-center gap-2.5" role="group" aria-label="Views of the book">
                  {panels.map((panel, i) => (
                    <button
                      key={panel.src}
                      type="button"
                      onClick={() => setPreviewIndex(i)}
                      aria-label={`Show ${panel.caption.toLowerCase()}`}
                      aria-current={i === safeIndex || undefined}
                      className={`relative h-16 w-11 cursor-pointer overflow-hidden outline-offset-2 ${
                        i === safeIndex ? "shadow-[0_0_0_3px_rgb(var(--vp-glow))]" : "shadow-[0_0_0_1px_rgb(var(--vp-ink)/0.35)] hover:shadow-[0_0_0_2px_rgb(var(--vp-ink))]"
                      }`}
                    >
                      {/* eslint-disable-next-line @next/next/no-img-element -- as above */}
                      <img src={panel.src} alt="" aria-hidden className="h-full w-full object-cover object-top" decoding="async" />
                    </button>
                  ))}
                  <span className="ml-auto tabular-nums text-ink-mid" aria-live="polite">
                    {safeIndex + 1} / {panels.length}
                  </span>
                </div>
              )}
              <p className="mt-3 flex-none text-ink-mid" aria-live="polite">
                {panels[safeIndex].caption}
              </p>
            </>
          ) : (
            // No cover and no preview exist for this title. Say so; a stock image
            // would be a claim about a book's look that nothing backs.
            <p className="py-6 text-center text-ink-mid">No preview available yet.</p>
          )}
        </section>

        <section aria-label="Editions" className="px-5 pb-6 pt-5 sm:px-8 sm:pt-7 md:min-h-0 md:overflow-y-auto">
          {promise && <p className="text-[1.1875rem] leading-[1.45] text-pretty">{promise}</p>}
          {book.subtitle && <p className={`text-ink-mid text-pretty ${promise ? "mt-3" : ""}`}>{book.subtitle}</p>}
          {book.pageCount ? <p className="mt-3 text-ink-mid">{book.pageCount} pages</p> : null}

          {editions.length > 0 ? (
            <>
              <h3 className="mt-6 font-bold">Choose an edition</h3>
              <div className="mt-2 grid" role="group" aria-label="Editions">
                {editions.map((e, i) => {
                  const active = i === selected;
                  return (
                    <button
                      key={`${e.format}-${e.fulfillment}`}
                      type="button"
                      onClick={() => selectEdition(i)}
                      aria-pressed={active}
                      className={`flex min-h-12 cursor-pointer items-center gap-3 border-b border-ink/20 px-1 py-2 text-left transition-colors first:border-t hover:bg-ink/[0.07] ${active ? "font-bold" : ""}`}
                    >
                      <span
                        aria-hidden
                        className={`h-4 w-4 flex-none rounded-full ${active ? "shadow-[inset_0_0_0_5px_rgb(var(--vp-glow))]" : "shadow-[inset_0_0_0_1.5px_rgb(var(--vp-ink)/0.6)]"}`}
                      />
                      <span className="flex-1">{editionLabel(e, Boolean(book.hasEpub))}</span>
                      <span className="tabular-nums">
                        {e.priceCents && e.priceCents > 0 ? formatCatalogPrice(e.priceCents, e.currency) : e.fulfillment === "amazon" ? "on Amazon" : ""}
                      </span>
                    </button>
                  );
                })}
              </div>

              {/* Asked for Amazon, a book that is not there says so, rather
                  than leave the reader looking for a button that cannot exist. */}
              {prefer === "amazon" && !hasAmazon && (
                <p className="mt-4 text-ink-mid">Not sold on Amazon{book.buyableHere ? ". It is sold here, as a digital edition without DRM." : "."}</p>
              )}

              {current?.fulfillment === "direct" && !book.buyableHere && (
                <p className="mt-4 text-ink-mid">This edition isn’t on sale through this site at the moment. The book’s page lists every place it can be bought.</p>
              )}
            </>
          ) : (
            <p className="mt-5 text-ink-mid">No edition of this book is on sale right now.</p>
          )}
        </section>
      </DialogBody>

      <DialogFooter className="border-t border-ink/20 bg-ground">
        <div className="flex flex-col gap-3 px-5 pb-4 pt-3 sm:flex-row sm:items-center sm:justify-between sm:px-8 sm:py-4">
          {current ? (
            <p className="flex flex-wrap items-baseline gap-x-3 leading-tight text-ink-mid">
              <span className="font-serif text-[1.75rem] font-semibold tabular-nums text-ink">
                {current.priceCents && current.priceCents > 0 ? formatCatalogPrice(current.priceCents, current.currency) : unpricedLabel(current)}
              </span>
              <span>
                {current.fulfillment === "direct"
                  ? "to download here, without DRM"
                  : current.format === "ebook"
                    ? // Nothing is shipped: the same wording the editions table uses for this row.
                      "Kindle edition, sold by Amazon"
                    : "sold and shipped by Amazon"}
              </span>
            </p>
          ) : (
            <span />
          )}

          <div className="flex flex-col gap-2.5 sm:flex-row">
            {current?.fulfillment === "amazon" && current.amazonUrl ? (
              <a
                href={current.amazonUrl}
                target="_blank"
                rel="noopener noreferrer"
                onClick={() => trackEvent("amazon_click", { slug: book.slug, format: current.format, ...tag })}
                className={MAIN}
              >
                Buy on Amazon
                <span className="sr-only">
                  {`: ${book.title}, ${editionLabel(current, Boolean(book.hasEpub))} edition (opens amazon.com in a new tab)`}
                </span>
              </a>
            ) : null}

            {/* A direct edition has a way to buy only when it is wired to a live checkout
                (`provider_price_id`). A button that cannot take money is worse than none. */}
            {current?.fulfillment === "direct" && book.buyableHere ? (
              <Link href={`/books/${book.slug}`} onClick={() => trackEvent("direct_checkout_click", { slug: book.slug, ...tag })} className={MAIN}>
                Buy the digital edition
              </Link>
            ) : null}

            <Link
              href={`/books/${book.slug}`}
              className={`${BUTTON} shadow-[inset_0_0_0_2px_rgb(var(--vp-ink)/0.55)] hover:bg-ink/10 hover:shadow-[inset_0_0_0_2px_rgb(var(--vp-ink))]`}
            >
              Full details
            </Link>
          </div>
        </div>
      </DialogFooter>
    </>
  );
}
