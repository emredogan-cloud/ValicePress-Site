/**
 * What a book opens at on its own page: its cover, the real pages we may show, laid out as
 * they lie in the printed book, and its back.
 *
 * For Server Components: it reads the list of cut pictures and the sample pages. The book
 * itself (`book-detail/open/open-book.tsx`) gets plain data.
 */
import type { Cuts } from "@/components/studio/cut-picture";
import cutBooks from "@/content/book-cuts.json";
import { bookBackSrc } from "@/lib/asset-map";
import { getPreview } from "@/lib/previews";

/** One printed page. */
export interface BookLeaf {
  /** The number printed on it. */
  page: number;
  /** Cut for the size it is drawn at. */
  small: string;
  /** The sample page itself, for a large or a fine screen. */
  full: string;
}

/** Two pages that face each other; null where the sample has no picture. */
export type BookSpread = readonly [left: BookLeaf | null, right: BookLeaf | null];

export interface OpenBookData {
  cover: Cuts | null;
  /** The width of a page to its height. */
  ratio: number;
  /** How much of the block of leaves is seen beside a page, to the width of the page. */
  edge: number;
  spreads: BookSpread[];
  back: string | null;
  pageCount: number | null;
  /** What the sample pages are, in a line. */
  note: string | null;
}

interface CutBook {
  cover: Cuts;
  tall?: number;
  /** Page number → the cut's address without `-480.avif`. */
  leaves?: Record<string, string>;
}
const CUTS = cutBooks as unknown as Record<string, CutBook>;

/** The width `scripts/books/build-wall-media.mjs` cuts a page to. */
const LEAF_WIDTH = 480;
/** A leaf of cream book paper is 0.127 mm; a third of the block's depth is seen from the front. */
const EDGE_PER_PAGE = 0.0635 * 0.34;

/** Printed pages as they lie in the book: an even number on the left, the odd one after it on the right. */
export function spreadsOf(leaves: readonly BookLeaf[]): BookSpread[] {
  const spreads: [BookLeaf | null, BookLeaf | null][] = [];
  for (const leaf of [...leaves].sort((a, b) => a.page - b.page)) {
    const last = spreads[spreads.length - 1];
    if (leaf.page % 2 === 0) spreads.push([leaf, null]);
    else if (last?.[0]?.page === leaf.page - 1) last[1] = leaf;
    else spreads.push([null, leaf]);
  }
  return spreads;
}

export function openBook(book: { slug: string; pageCount: number | null }): OpenBookData {
  const cut = CUTS[book.slug];
  const cover = cut?.cover ?? null;
  const ratio = cover ? cover.widths[cover.widths.length - 1]! / cover.height : 2 / 3;
  const wide = (cut?.tall ?? 229) * ratio;
  const sample = getPreview(book.slug);
  const leaves = (sample?.pages ?? []).flatMap(({ page, src }) => {
    const small = cut?.leaves?.[page];
    return small ? [{ page, small: `${small}-${LEAF_WIDTH}.avif`, full: src }] : [];
  });
  return {
    cover,
    ratio: Math.round(ratio * 10_000) / 10_000,
    edge: Math.round(Math.max(0.012, ((book.pageCount ?? 200) * EDGE_PER_PAGE) / wide) * 10_000) / 10_000,
    spreads: spreadsOf(leaves),
    back: bookBackSrc(book.slug),
    pageCount: book.pageCount,
    note: sample?.note ?? null,
  };
}
