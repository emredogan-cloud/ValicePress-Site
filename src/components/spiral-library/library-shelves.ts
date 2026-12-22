/**
 * What stands on the spiral library's shelves, and in what order.
 *
 * This module holds no book data of its own. Its input is the `CatalogItem`
 * that `/books` and `/library` build from `listPublishedBooks()`, plus the
 * collections each book belongs to; its output is that same object, sorted
 * onto shelves. The Quick View a reader opens from a shelf is handed the same
 * `item`, so the library cannot show a title, a cover or a link that the grid
 * would not. Where a book stands in space is the scene's business, not this
 * module's.
 *
 * ONE SHELF PER BOOK. Many books belong to two collections — every Valice
 * Classics reprint of a myth is in Myth & Folklore AND in Classics &
 * Philosophy. A book standing on two shelves at once reads as two copies, so
 * each book stands on the first of its collections in `SHELF_ORDER`, and the
 * collection filter — not the shelf — answers "everything in Classics &
 * Philosophy".
 *
 * `book_categories` has no order column, so the database cannot say which of
 * a book's collections is its main one. The catalogue can: `valice-catalog.mjs`
 * lists it first. `SHELF_ORDER` is written so that "first of its shelves in
 * this order" and "first in its catalogue record" agree for every published
 * book, and `library-shelves.test.ts` fails the day they stop agreeing — a new
 * book whose first collection would land it on another shelf is a decision for
 * a person, not a default.
 *
 * A SERIES HAS A SHELF OF ITS OWN (2026-12-22). A reader who finished one
 * Breaking Protocol novel looks for the next, not for "Romance". The fiction
 * series in `SERIES_SHELVES` each get a shelf, volume by volume, and their books
 * stand there instead of on their collection's shelf. Which series a book is in
 * comes from the catalogue (`series: { name, volume }` — the database has no
 * series column; the page reads it through `@/lib/catalog-series`), never from a
 * title. A collection all of whose books went to series shelves (Romance) keeps
 * its place in the navigation as a cross-shelf collection.
 *
 * THE NEW SHELF IS THE ONE EXCEPTION TO "ONE SHELF PER BOOK". It stands on top
 * and shows the `NEW_SHELF_SIZE` most recently published books — by their real
 * `published_at`, newest first — as second copies: each still stands on its
 * home shelf too, as a bookshop's new-arrivals table does not take a book off
 * its section. A copy has its own `key` (`new--<slug>`), so the scene, the
 * links and the focus can tell the two apart; both open the same book.
 *
 * NO EMPTY SHELF, NO LOST BOOK. A shelf exists only because a book stands on
 * it. A collection whose every book stands on another shelf (today: Young
 * Explorers) is returned in `crossShelfCategories`, so the navigation can still
 * offer it. A book none of whose collections is known is returned in
 * `unshelved` rather than dropped — the test holds that list empty for the
 * real catalogue.
 */

import type { BookEdition } from "@/components/book-card";
import type { CatalogItem } from "@/components/catalog/catalog-item";
import { assetOrNull, assetSize } from "@/lib/asset-map";
import { editionLabel } from "@/lib/format-badges";

/** A collection, as the `categories` table stores it. */
export interface ShelfCategory {
  slug: string;
  name: string;
}

/**
 * The shelves, top to bottom, by collection slug — and the order in which a
 * book in several collections is offered a shelf. Romance leads because the
 * pinned titles lead (`@/lib/pinned-books`). Classics & Philosophy is last
 * because it is the widest collection, so a reprint stands with its subject.
 * Young Explorers comes after every collection its titles also belong to.
 * Supernatural Horror (2026-12-21, the Black Ridge books) stands next to
 * Romance: the same author's other fiction, and it shares no book with any
 * other collection, so its place moves nothing else.
 *
 * Reordering shelves that share no book changes nothing but the order; moving a
 * collection past one it shares books with moves those books, and the
 * catalogue test says which.
 */
export const SHELF_ORDER: readonly string[] = [
  "romance",
  "supernatural-horror",
  "myth-and-folklore",
  "games-and-play",
  "puzzle-and-challenge",
  "language-and-learning",
  "young-explorers",
  "classics-and-philosophy",
];

/**
 * The series that stand on shelves of their own, by their names in the
 * catalogue — the fiction series, whose readers read on from one volume to the
 * next. The non-fiction lines (Valice Classics, Codex, The Great Book of…, Under
 * Every Sky) stay on their subjects' shelves: a reader of myths browses myths,
 * not an imprint. `library-shelves.test.ts` holds this list to the catalogue —
 * every name a real series with published books, and every fiction series with
 * two or more published books listed — so a new series is a decision for a
 * person, not a default.
 */
export const SERIES_SHELVES: readonly string[] = [
  "Breaking Protocol",
  "Tidemark",
  "Bristlecone Emergency",
  "The Larkspur Lake Novels",
  "Black Ridge Series",
];

/** The shelf of the newest books, on top of the tower. */
export const NEW_SHELF: ShelfCategory = { slug: "new", name: "New" };
/** How many of the most recently published books the New shelf shows: a frontful, and a turn more. */
export const NEW_SHELF_SIZE = 8;

/** A series shelf's slug: `series-` and the series' name in lower case, words joined by hyphens. */
export function seriesShelfSlug(name: string): string {
  const words = name
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
  return `series-${words}`;
}

/** A book's place in a series, from the catalogue (`series: { name, volume }`). */
export interface BookSeries {
  name: string;
  /** Its number in the series; null when the catalogue gives none. */
  volume: number | null;
}

/** One Amazon edition a reader can be sent to. */
export interface AmazonEdition {
  format: BookEdition["format"];
  /** "Kindle", "Paperback", "Hardcover" or "Large Print" — `editionLabel`'s words. */
  label: string;
  /** The edition's own `book_formats.amazon_url`, never assembled here. */
  url: string;
}

/** A book as the library places it. */
export interface LibraryBook {
  /**
   * This copy's own name on the tower: the book's slug on its home shelf,
   * `new--<slug>` for its copy on the New shelf. The scene, the links' ids and
   * the keyboard focus go by it; the book itself is `item`.
   */
  key: string;
  /** Exactly what the catalogue grid and Quick View render — passed through, never copied. */
  item: CatalogItem;
  /** Every collection the book belongs to (`book_categories`), for the collection filter. */
  categorySlugs: readonly string[];
  /**
   * The image a shelf draws: the 432 px thumb (`/images/books/thumb/<slug>.webp`,
   * built by `scripts/assets/build-cover-thumbs.mjs`) when one exists, else the
   * full cover, else null. The full cover stays for Quick View, at reading size.
   */
  textureSrc: string | null;
  /**
   * Height over width of `textureSrc`, from the asset manifest, so a cover is
   * drawn at its own shape before its pixels arrive. 1.5 — a 6 × 9 trim — when
   * the manifest has no size: a placeholder's proportion, not a claim about a
   * book.
   */
  aspect: number;
  /**
   * The Amazon editions a reader can be sent to, in Quick View's order. Empty
   * means the book is not sold on Amazon, and the reader is offered the book
   * page instead — a missing link is never filled in.
   */
  amazonEditions: readonly AmazonEdition[];
  /** The series the catalogue files the book in, or null. */
  series: BookSeries | null;
  /** When it was published (ISO 8601), or null when the database has no date. */
  publishedAt: string | null;
}

/** "new": the newest books, as second copies; "series": one series, by volume; "collection": a collection's books. */
export type ShelfKind = "new" | "series" | "collection";

export interface LibraryShelf {
  /** The shelf's name and slug — a collection's own, a series' name, or `NEW_SHELF`. */
  category: ShelfCategory;
  kind: ShelfKind;
  /**
   * A collection's books in the order they were given (the catalogue's own:
   * pinned books first, then newest); a series' by volume; the New shelf's
   * newest first.
   */
  books: readonly LibraryBook[];
}

export interface LibraryShelves {
  /** Top to bottom. Never empty shelves. */
  shelves: readonly LibraryShelf[];
  /** Collections that hold books but have no shelf, because each of their books stands on another. */
  crossShelfCategories: readonly ShelfCategory[];
  /** Books none of whose collections is known. Empty for the real catalogue. */
  unshelved: readonly LibraryBook[];
}

/** What the page hands this module: a catalogue item and the collections it belongs to — and, where known, its series and date. */
export interface LibraryInput {
  item: CatalogItem;
  categorySlugs: readonly string[];
  /** The series the catalogue files the book in; null or absent for a book on its own. */
  series?: BookSeries | null;
  /** `books.published_at`, ISO 8601; null or absent when the database has no date. */
  publishedAt?: string | null;
}

/** A collection and the published books filed in it, as `listPublishedCollections()` reads them. */
export interface CollectionMembers extends ShelfCategory {
  bookSlugs: readonly string[];
}

/**
 * The page's two reads, joined: each catalogue item with the collections it is
 * filed in, and the collections themselves. A book that no collection lists
 * comes back with none, so `buildLibraryShelves` reports it in `unshelved` — it
 * is never dropped here.
 */
export function withCollections(
  items: readonly CatalogItem[],
  collections: readonly CollectionMembers[],
): { books: LibraryInput[]; categories: ShelfCategory[] } {
  const filedIn = new Map<string, string[]>();
  for (const c of collections) {
    for (const slug of c.bookSlugs) {
      const list = filedIn.get(slug);
      if (list) list.push(c.slug);
      else filedIn.set(slug, [c.slug]);
    }
  }
  return {
    books: items.map((item) => ({ item, categorySlugs: filedIn.get(item.slug) ?? [] })),
    categories: collections.map(({ slug, name }) => ({ slug, name })),
  };
}

/** The order Quick View lists editions in (`quick-view.tsx`), so a shelf and the dialog it opens agree. */
const FORMAT_ORDER: Record<BookEdition["format"], number> = {
  ebook: 0,
  paperback: 1,
  hardcover: 2,
  large_print: 3,
};

const PLACEHOLDER_ASPECT = 1.5;

/**
 * Is this an amazon.com page a reader may be sent to?
 *
 * The catalogue only stores `https://www.amazon.com/dp/<ASIN>` for an ASIN read
 * off its live page (`scripts/catalog/catalog-identity.test.ts`), and its
 * header allows a pasted Amazon Attribution URL on the same host. Anything else
 * — another scheme, another host, another marketplace — is not rendered as a
 * purchase link, whatever the database holds.
 */
export function isAmazonProductUrl(url: string): boolean {
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    return false;
  }
  return (
    parsed.protocol === "https:" &&
    (parsed.hostname === "www.amazon.com" || parsed.hostname === "amazon.com")
  );
}

/**
 * The editions this book can be bought in on Amazon, in Quick View's order.
 *
 * Only an `available`, Amazon-fulfilled edition with a product URL counts: a
 * `coming_soon` hardcover has no page to open. A direct ebook that is also on
 * Kindle already arrives as two editions (`withKindleEditions`), so its Kindle
 * row is found here like any other.
 */
export function amazonEditions(
  item: Pick<CatalogItem, "editions" | "hasEpub">,
): AmazonEdition[] {
  const out: AmazonEdition[] = [];
  const ordered = [...item.editions].sort(
    (a, b) => FORMAT_ORDER[a.format] - FORMAT_ORDER[b.format],
  );
  for (const e of ordered) {
    if (e.fulfillment !== "amazon" || e.availability !== "available") continue;
    if (!e.amazonUrl || !isAmazonProductUrl(e.amazonUrl)) continue;
    out.push({ format: e.format, label: editionLabel(e, item.hasEpub), url: e.amazonUrl });
  }
  return out;
}

/** A collection's place in `order`; one not listed comes after every listed one. */
function rankIn(order: readonly string[], slug: string): number {
  const i = order.indexOf(slug);
  return i === -1 ? order.length : i;
}

function byRankThenSlug(order: readonly string[]) {
  return (a: string, b: string): number =>
    rankIn(order, a) - rankIn(order, b) || (a < b ? -1 : a > b ? 1 : 0);
}

/**
 * The shelf a book stands on: the first of its collections in `order`. A
 * collection added to the catalogue after `order` was written still gets a
 * shelf — after every listed one, by slug — rather than losing its books.
 */
export function shelfFor(
  categorySlugs: readonly string[],
  order: readonly string[] = SHELF_ORDER,
): string | null {
  return [...categorySlugs].sort(byRankThenSlug(order))[0] ?? null;
}

function toLibraryBook({ item, categorySlugs, series, publishedAt }: LibraryInput): LibraryBook {
  // The same derivation the homepage shelf uses (`book-marquee.tsx`): a thumb
  // only ever stands in for a cover that exists.
  const cover = item.coverSrc ?? null;
  const thumb = cover
    ? assetOrNull(cover.replace("/images/books/", "/images/books/thumb/"))
    : null;
  const textureSrc = thumb ?? cover;
  const size = textureSrc ? assetSize(textureSrc) : null;
  return {
    key: item.slug,
    item,
    categorySlugs,
    textureSrc,
    aspect: size ? size.height / size.width : PLACEHOLDER_ASPECT,
    amazonEditions: amazonEditions(item),
    series: series ?? null,
    publishedAt: publishedAt ?? null,
  };
}

/** A date's place in time, for sorting; an undated book sorts after every dated one. */
function when(book: LibraryBook): number {
  const t = book.publishedAt ? Date.parse(book.publishedAt) : NaN;
  return Number.isNaN(t) ? -Infinity : t;
}

const bySlug = (a: LibraryBook, b: LibraryBook) => (a.item.slug < b.item.slug ? -1 : a.item.slug > b.item.slug ? 1 : 0);

/** A series in reading order: by volume (a book with no number after the numbered ones), then by slug. */
function byVolume(a: LibraryBook, b: LibraryBook): number {
  const va = a.series?.volume ?? Infinity;
  const vb = b.series?.volume ?? Infinity;
  return va - vb || bySlug(a, b);
}

/**
 * Newest first. Books published the same day stand together in series order,
 * so a series' two new volumes read left to right.
 */
function byNewest(a: LibraryBook, b: LibraryBook): number {
  return (
    when(b) - when(a) ||
    (a.series?.name ?? "").localeCompare(b.series?.name ?? "") ||
    (a.series?.volume ?? Infinity) - (b.series?.volume ?? Infinity) ||
    bySlug(a, b)
  );
}

/**
 * The shelf an address names (`#shelf-<slug>`): the shelf with that slug; or,
 * for a collection whose books all stand on other shelves — Romance, since its
 * novels went to their series' shelves — the first shelf below New holding one
 * of its books, so a link shared before still arrives among them. -1 when
 * nothing matches.
 */
export function shelfIndexFor(shelves: readonly LibraryShelf[], slug: string): number {
  const own = shelves.findIndex((s) => s.category.slug === slug);
  if (own >= 0 || !slug) return own;
  return shelves.findIndex((s) => s.kind !== "new" && s.books.some((b) => b.categorySlugs.includes(slug)));
}

/**
 * Sort the catalogue onto shelves. `categories` is the `categories` table (or
 * the catalogue's `CATEGORIES`); a collection slug a book carries that is not
 * in it is ignored.
 *
 * Top to bottom: the New shelf (when any book has a date), the series shelves
 * — the most recently added-to first, so a series with a new volume comes up —
 * then the collections in `order`.
 */
export function buildLibraryShelves(
  books: readonly LibraryInput[],
  categories: readonly ShelfCategory[],
  order: readonly string[] = SHELF_ORDER,
  {
    series: seriesShelves = SERIES_SHELVES,
    newShelfSize = NEW_SHELF_SIZE,
  }: { series?: readonly string[]; newShelfSize?: number } = {},
): LibraryShelves {
  const known = new Map(categories.map((c) => [c.slug, c]));
  const onShelf = new Map<string, LibraryBook[]>();
  const inSeries = new Map<string, LibraryBook[]>();
  const unshelved: LibraryBook[] = [];
  const members = new Set<string>();
  const all: LibraryBook[] = [];

  const add = (map: Map<string, LibraryBook[]>, key: string, book: LibraryBook) => {
    const list = map.get(key);
    if (list) list.push(book);
    else map.set(key, [book]);
  };

  for (const input of books) {
    const book = toLibraryBook(input);
    all.push(book);
    const slugs = input.categorySlugs.filter((s) => known.has(s));
    for (const s of slugs) members.add(s);
    if (book.series && seriesShelves.includes(book.series.name)) {
      add(inSeries, book.series.name, book);
      continue;
    }
    const shelf = shelfFor(slugs, order);
    if (shelf === null) {
      unshelved.push(book);
      continue;
    }
    add(onShelf, shelf, book);
  }

  const newest = all
    .filter((b) => when(b) !== -Infinity)
    .sort(byNewest)
    .slice(0, Math.max(0, newShelfSize));
  const latestIn = (list: readonly LibraryBook[]) => Math.max(...list.map(when));

  const sorted = byRankThenSlug(order);
  return {
    shelves: [
      ...(newest.length > 0
        ? [
            {
              category: NEW_SHELF,
              kind: "new" as const,
              books: newest.map((b) => ({ ...b, key: `${NEW_SHELF.slug}--${b.item.slug}` })),
            },
          ]
        : []),
      ...[...inSeries.entries()]
        .sort(
          ([a, la], [b, lb]) =>
            latestIn(lb) - latestIn(la) || seriesShelves.indexOf(a) - seriesShelves.indexOf(b),
        )
        .map(([name, list]) => ({
          category: { slug: seriesShelfSlug(name), name },
          kind: "series" as const,
          books: [...list].sort(byVolume),
        })),
      ...[...onShelf.keys()].sort(sorted).map((slug) => ({
        category: known.get(slug) as ShelfCategory,
        kind: "collection" as const,
        books: onShelf.get(slug) as LibraryBook[],
      })),
    ],
    crossShelfCategories: [...members]
      .filter((slug) => !onShelf.has(slug))
      .sort(sorted)
      .map((slug) => known.get(slug) as ShelfCategory),
    unshelved,
  };
}
