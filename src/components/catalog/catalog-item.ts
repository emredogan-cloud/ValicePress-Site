/**
 * The shape the catalogue's surfaces render.
 *
 * This module used to double as a *fallback catalog*: it shipped eleven
 * hard-coded bestsellers (The Midnight Library, Atomic Habits, Dune, 1984,
 * Sapiens…) that rendered whenever the database returned no published
 * books. That fallback is gone, deliberately and permanently.
 *
 * The reason is not tidiness. Those titles are real books that Valice Press
 * does not publish and has no right to sell. Rendering them in a storefront
 * — with prices, covers, ratings and an add-to-cart button — is not a
 * placeholder, it is a shop window full of merchandise that does not exist.
 * A visitor cannot tell "demo data" from inventory, and neither can a
 * crawler. An empty catalog is a smaller problem than a false one.
 *
 * So: real books come from `listPublishedBooks()`, and when there are none,
 * the catalog says so. See `<CatalogEmptyState>`.
 */

import type { BookEdition } from "@/components/book-card";
import { bookCoverSrc } from "@/lib/asset-map";
import { type PreviewPanel, previewPanels } from "@/lib/book-media";
import { type FormatKey, formatKeys } from "@/lib/format-badges";

/**
 * One book as the catalog surfaces render it.
 *
 * Richer than the raw `BookCardData` DB row because the catalog UI needs
 * presentation dimensions (facet category, formats, cover treatment) that
 * the query layer does not expose. `mapRealBooksToShell()` in
 * `app/books/page.tsx` performs the DB row → this shape mapping.
 */
export interface CatalogItem {
  id: string;
  slug: string;
  title: string;
  author: string;
  priceCents: number;
  /**
   * Does this store hold a file it can give away? Carried through from
   * `books.master_file_key`; each card's gift box reads it. Separate from
   * price since the Paddle compliance gate of 2026-09-12 — see `<GiftBox>`.
   */
  deliverableFree?: boolean;
  /** 0 when the title has no reviews yet. Never invent a rating. */
  rating: number;
  /** Primary category name, as stored on the book (first by name). */
  category: string;
  /**
   * The editions this book exists in, from `book_formats`. The card's badges
   * and Quick View's format buttons both read this; neither may assume.
   */
  editions: ReadonlyArray<BookEdition>;
  /** `books.epub_file_key is not null`. */
  hasEpub: boolean;
  /** The work's page count, or null. */
  pageCount: number | null;
  /** Is it wired to a checkout here, right now (`provider_price_id`)? */
  buyableHere: boolean;
  /**
   * The gallery Quick View shows, in order: front cover, back cover, up to two
   * typeset passages and — only when fewer than four of those exist — the book's
   * own interior pages. Assembled in `@/lib/book-media`; only files that exist.
   */
  panels: readonly PreviewPanel[];
  /** One-line subtitle, for Quick View's summary. */
  subtitle: string | null;
  /** The catalogue's own sentence about the book (`wordsOf`), where the page read it. */
  promise?: string | null;
  /**
   * Format facets, DERIVED from `editions` — never assumed.
   *
   * This field used to be the literal array `["PDF"]` for every book in the
   * catalogue, written by `toCatalogItems` without looking at the book. The
   * filter built on it therefore offered one option that matched everything,
   * which is a filter that filters nothing.
   */
  formats: ReadonlyArray<FormatKey>;
  badge?: { label: string; tone: "bestseller" | "popular" | "new" };
  cover: { gradient: string; accent: string; darkText?: boolean };
  /**
   * Server-resolved real cover (`/images/books/{slug}.webp`) or null. Set by
   * the page; the gradient/typographic cover renders when null.
   */
  coverSrc?: string | null;
}

/** Cover palette — cycles so adjacent cards differ when no real cover exists. */
const COVER_PALETTE: CatalogItem["cover"][] = [
  { gradient: "linear-gradient(160deg, #1a3326 0%, #0a1f14 100%)", accent: "#33f0aa" },
  { gradient: "linear-gradient(160deg, #1a2c4f 0%, #050a1e 100%)", accent: "#7ab6ff" },
  { gradient: "linear-gradient(160deg, #c98341 0%, #4b1f0a 100%)", accent: "#ffce63" },
  { gradient: "linear-gradient(160deg, #b41c1c 0%, #4a0808 100%)", accent: "#f4d4a8" },
  { gradient: "linear-gradient(160deg, #2c1f1a 0%, #14110a 100%)", accent: "#d1a86a" },
];

/** A live catalog row as the queries return it. */
export interface CatalogRow {
  id: string;
  slug: string;
  title: string;
  subtitle?: string | null;
  priceCents: number;
  /** `books.master_file_key is not null` — see `CatalogItem.deliverableFree`. */
  deliverableFree?: boolean;
  buyableHere?: boolean;
  hasEpub?: boolean;
  pageCount?: number | null;
  editions?: ReadonlyArray<BookEdition>;
  currency: string;
  authors: ReadonlyArray<{ name: string }>;
  primaryCategory?: string | null;
  coverSrc?: string | null;
}

/**
 * Translate live catalog rows into the shape the catalog UI consumes.
 *
 * `rating: 0` means "no reviews yet" and is rendered as absent, not as a
 * zero-star score — a new title must never look badly reviewed because
 * nobody has reviewed it.
 */
export function toCatalogItems(rows: readonly CatalogRow[]): CatalogItem[] {
  return rows.map((row, i) => {
    const editions = row.editions ?? [];
    const hasEpub = Boolean(row.hasEpub);
    return {
    id: row.id,
    slug: row.slug,
    title: row.title,
    subtitle: row.subtitle ?? null,
    author: row.authors[0]?.name ?? "—",
    priceCents: row.priceCents,
    deliverableFree: row.deliverableFree,
    buyableHere: Boolean(row.buyableHere),
    rating: 0,
    category: row.primaryCategory ?? "",
    editions,
    hasEpub,
    pageCount: row.pageCount ?? null,
    panels: previewPanels({ slug: row.slug, title: row.title }),
    // Derived from the book's own format rows. The old value here was the
    // literal ["PDF"] for every title in the catalogue.
    formats: formatKeys({ editions, hasEpub }),
    cover: COVER_PALETTE[i % COVER_PALETTE.length],
    // The real cover, from the committed asset manifest. Resolved here — not
    // per page — so the cart, the library and the catalog cannot disagree.
    coverSrc: row.coverSrc ?? bookCoverSrc(row.slug),
    };
  });
}
