import { describe, expect, it } from "vitest";

import { BOOKS, CATEGORIES } from "../../../scripts/catalog/valice-catalog.mjs";

import type { BookEdition } from "@/components/book-card";
import { type CatalogItem, toCatalogItems } from "@/components/catalog/catalog-item";
import { assetExists, assetSize, bookCoverSrc } from "@/lib/asset-map";
import { withKindleEditions } from "@/lib/kindle-editions";

import {
  NEW_SHELF_SIZE,
  SERIES_SHELVES,
  SHELF_ORDER,
  amazonEditions,
  buildLibraryShelves,
  isAmazonProductUrl,
  seriesShelfSlug,
  shelfFor,
  shelfIndexFor,
  withCollections,
  type LibraryInput,
} from "./library-shelves";

// The catalogue is plain JS (see `valice-catalog.test.ts`); these are the parts
// of it the shelves read.
interface CatalogueFormat {
  format: BookEdition["format"];
  availability: BookEdition["availability"];
  fulfillment: BookEdition["fulfillment"];
  priceCents: number | null;
  pageCount: number | null;
  amazonAsin: string | null;
  amazonUrl: string | null;
}

interface CatalogueBook {
  slug: string;
  title: string;
  subtitle?: string | null;
  websiteStatus: "published" | "draft";
  kdpSelect: boolean;
  categories: string[];
  formats: CatalogueFormat[];
  series?: { name: string; volume?: number | null } | null;
  /** The publication date the loader writes to `books.published_at`. */
  publishedOn?: string | null;
}

const catalogue = BOOKS as unknown as CatalogueBook[];
const published = catalogue.filter((b) => b.websiteStatus === "published");
const categories = (CATEGORIES as unknown as Array<{ slug: string; name: string }>).map(
  ({ slug, name }) => ({ slug, name }),
);

/** What `@/lib/catalog-series` and `books.published_at` add to a book on `/library`: its series and its date. */
function seriesAndDate(b: CatalogueBook): Pick<LibraryInput, "series" | "publishedAt"> {
  return {
    series: b.series?.name ? { name: b.series.name, volume: b.series.volume ?? null } : null,
    publishedAt: b.publishedOn ?? null,
  };
}

/**
 * A catalogue record as `/books` receives it. `load-catalog.mjs` writes one
 * `book_formats` row per format, and `toEditions` in `db/queries/catalog.ts`
 * splits a direct ebook's Kindle twin out (`withKindleEditions`) and drops the
 * `unavailable` rows. This does the same, so the shelves are tested on the
 * editions a reader would actually be offered.
 */
function asInput(b: CatalogueBook): LibraryInput {
  const editions: BookEdition[] = withKindleEditions(
    b.formats.map((f) => ({ ...f, isbn: null, masterFileKey: null })),
  )
    .filter((f) => f.availability !== "unavailable")
    .map((f) => ({
      format: f.format,
      availability: f.availability,
      fulfillment: f.fulfillment,
      priceCents: f.priceCents,
      currency: "USD",
      amazonUrl: f.amazonUrl,
      pageCount: f.pageCount,
    }));
  const [item] = toCatalogItems([
    {
      id: b.slug,
      slug: b.slug,
      title: b.title,
      subtitle: b.subtitle ?? null,
      priceCents: 0,
      currency: "USD",
      authors: [],
      editions,
      coverSrc: bookCoverSrc(b.slug),
    },
  ]);
  return { item, categorySlugs: b.categories, ...seriesAndDate(b) };
}

/** A test-only book. Its slug is not a catalogue title and has no assets. */
function fixture(slug: string, editions: BookEdition[] = []): CatalogItem {
  return toCatalogItems([
    { id: slug, slug, title: slug, priceCents: 0, currency: "USD", authors: [], editions, coverSrc: null },
  ])[0];
}

function edition(over: Partial<BookEdition>): BookEdition {
  return {
    format: "ebook",
    availability: "available",
    fulfillment: "amazon",
    priceCents: null,
    currency: "USD",
    amazonUrl: null,
    pageCount: null,
    ...over,
  };
}

const inputs = published.map(asInput);
const library = buildLibraryShelves(inputs, categories);

describe("SHELF_ORDER", () => {
  it("names every catalogue collection exactly once", () => {
    expect([...SHELF_ORDER].sort()).toEqual(categories.map((c) => c.slug).sort());
  });

  // `book_categories` has no order column, so the database cannot say which
  // collection is a book's main one; the catalogue can — it lists it first.
  // This is the test that keeps the shelves and the catalogue in step.
  it("stands every published book on the collection its catalogue record lists first", () => {
    for (const b of published) {
      expect(shelfFor(b.categories), b.slug).toBe(b.categories[0]);
    }
  });
});

describe("buildLibraryShelves, over the real catalogue", () => {
  it("stands every published book on exactly one home shelf — the New shelf only shows copies — and drops none", () => {
    const placed = library.shelves.filter((s) => s.kind !== "new").flatMap((s) => s.books.map((b) => b.item.slug));
    expect(library.unshelved).toEqual([]);
    expect([...placed].sort()).toEqual(published.map((b) => b.slug).sort());
  });

  it("builds no empty shelf, and stacks New, then the series, then the collections in SHELF_ORDER", () => {
    for (const s of library.shelves) {
      expect(s.books.length, s.category.slug).toBeGreaterThan(0);
    }
    const kinds = library.shelves.map((s) => s.kind);
    expect(kinds[0]).toBe("new");
    expect(kinds.slice(1)).toEqual([...kinds.slice(1)].sort((a, b) => (a === b ? 0 : a === "series" ? -1 : 1)));
    const ranks = library.shelves.filter((s) => s.kind === "collection").map((s) => SHELF_ORDER.indexOf(s.category.slug));
    expect(ranks).toEqual([...ranks].sort((a, b) => a - b));
  });

  it("gives every copy on the tower its own key", () => {
    const keys = library.shelves.flatMap((s) => s.books.map((b) => b.key));
    expect(new Set(keys).size).toBe(keys.length);
  });

  it("reaches every collection that holds a published book — by its shelf, or as a cross-shelf collection", () => {
    const shelved = new Set(library.shelves.map((s) => s.category.slug));
    const cross = new Set(library.crossShelfCategories.map((c) => c.slug));
    for (const slug of new Set(published.flatMap((b) => b.categories))) {
      expect(shelved.has(slug) !== cross.has(slug), slug).toBe(true);
    }
  });

  it("keeps the order it was given within a collection's shelf", () => {
    const given = [...inputs].reverse();
    const position = new Map(given.map((b, i) => [b.item.slug, i]));
    for (const s of buildLibraryShelves(given, categories).shelves.filter((x) => x.kind === "collection")) {
      const order = s.books.map((b) => position.get(b.item.slug) as number);
      expect(order, s.category.slug).toEqual([...order].sort((a, b) => a - b));
    }
  });

  it("draws each cover from its thumb when one exists, at the proportion the manifest records", () => {
    for (const s of library.shelves) {
      for (const b of s.books) {
        const thumb = `/images/books/thumb/${b.item.slug}.webp`;
        if (b.item.coverSrc && assetExists(thumb)) expect(b.textureSrc, b.item.slug).toBe(thumb);
        const size = b.textureSrc ? assetSize(b.textureSrc) : null;
        expect(b.aspect, b.item.slug).toBe(size ? size.height / size.width : 1.5);
      }
    }
  });
});

/*
 * The series shelves and the New shelf (2026-12-22): the series and their
 * members come from the catalogue's own `series` field, the New shelf from the
 * real publication dates — never from a title, never invented.
 */
const inSeries = (name: string) => published.filter((b) => b.series?.name === name);
const FICTION = new Set(["romance", "supernatural-horror"]);

describe("SERIES_SHELVES", () => {
  it("names only real series of the catalogue, each with two or more published books", () => {
    for (const name of SERIES_SHELVES) {
      expect(inSeries(name).length, name).toBeGreaterThanOrEqual(2);
    }
  });

  // A new fiction series is a decision for a person: this fails until it is listed (or deliberately not).
  it("lists every fiction series with two or more published books", () => {
    const fiction = new Set(
      published.filter((b) => b.series?.name && FICTION.has(b.categories[0])).map((b) => b.series!.name),
    );
    for (const name of fiction) {
      if (inSeries(name).length >= 2) expect(SERIES_SHELVES, name).toContain(name);
    }
  });
});

describe("the series shelves, over the real catalogue", () => {
  const seriesShelves = library.shelves.filter((s) => s.kind === "series");

  it("gives each listed series a shelf holding exactly its published books, in volume order", () => {
    expect(seriesShelves.map((s) => s.category.name).sort()).toEqual([...SERIES_SHELVES].sort());
    for (const shelf of seriesShelves) {
      const expected = [...inSeries(shelf.category.name)].sort(
        (a, b) => (a.series?.volume ?? Infinity) - (b.series?.volume ?? Infinity) || a.slug.localeCompare(b.slug),
      );
      expect(shelf.books.map((b) => b.item.slug), shelf.category.name).toEqual(expected.map((b) => b.slug));
      expect(shelf.category.slug).toBe(seriesShelfSlug(shelf.category.name));
    }
  });

  it("stands no series book on a collection's shelf, and leaves a book outside every listed series where it was", () => {
    const listed = new Set(SERIES_SHELVES);
    for (const shelf of library.shelves.filter((s) => s.kind === "collection")) {
      for (const b of shelf.books) expect(listed.has(b.series?.name ?? ""), `${b.item.slug} on ${shelf.category.slug}`).toBe(false);
    }
    // Field Notes from Black Ridge is set there, but the catalogue files it in no series: it stays with its genre.
    const notes = published.find((b) => b.slug === "field-notes-from-black-ridge");
    if (notes && !notes.series?.name) {
      const home = library.shelves.find((s) => s.kind !== "new" && s.books.some((b) => b.item.slug === notes.slug));
      expect(home?.kind).toBe("collection");
    }
  });

  it("puts the series with the most recent volume first", () => {
    const latest = (name: string) => Math.max(...inSeries(name).map((b) => (b.publishedOn ? Date.parse(b.publishedOn) : -Infinity)));
    const order = seriesShelves.map((s) => latest(s.category.name));
    expect(order).toEqual([...order].sort((a, b) => b - a));
  });

  it("keeps a collection whose every book went to a series shelf in the navigation, as a cross-shelf collection", () => {
    const romance = published.filter((b) => b.categories.includes("romance"));
    if (romance.length > 0 && romance.every((b) => SERIES_SHELVES.includes(b.series?.name ?? ""))) {
      expect(library.crossShelfCategories.map((c) => c.slug)).toContain("romance");
      expect(library.shelves.map((s) => s.category.slug)).not.toContain("romance");
    }
  });

  it("takes an address naming a collection with no shelf of its own to the first shelf holding its books", () => {
    const shelves = library.shelves;
    expect(shelfIndexFor(shelves, "myth-and-folklore")).toBe(shelves.findIndex((s) => s.category.slug === "myth-and-folklore"));
    for (const c of library.crossShelfCategories) {
      const i = shelfIndexFor(shelves, c.slug);
      expect(i, c.slug).toBeGreaterThan(0); // never New: it is not where the collection lives
      expect(shelves[i].books.some((b) => b.categorySlugs.includes(c.slug)), c.slug).toBe(true);
      expect(shelves.slice(1, i).some((s) => s.books.some((b) => b.categorySlugs.includes(c.slug))), c.slug).toBe(false);
    }
    expect(shelfIndexFor(shelves, "no-such-shelf")).toBe(-1);
    expect(shelfIndexFor(shelves, "")).toBe(-1);
  });

  it("names its shelf slugs plainly", () => {
    expect(seriesShelfSlug("The Larkspur Lake Novels")).toBe("series-the-larkspur-lake-novels");
    expect(seriesShelfSlug("Black Ridge Series")).toBe("series-black-ridge-series");
  });
});

describe("the New shelf, over the real catalogue", () => {
  const shelf = library.shelves[0];
  const dated = published.filter((b) => b.publishedOn);

  it("stands on top and shows the most recently published books, newest first, by their real dates", () => {
    expect(shelf.kind).toBe("new");
    expect(shelf.category).toEqual({ slug: "new", name: "New" });
    expect(shelf.books).toHaveLength(Math.min(NEW_SHELF_SIZE, dated.length));
    const dates = shelf.books.map((b) => Date.parse(b.publishedAt as string));
    expect(dates).toEqual([...dates].sort((a, b) => b - a));
    // Nothing older on the shelf than anything left off it.
    const shown = new Set(shelf.books.map((b) => b.item.slug));
    const oldestShown = Math.min(...dates);
    for (const b of dated) if (!shown.has(b.slug)) expect(Date.parse(b.publishedOn!), b.slug).toBeLessThanOrEqual(oldestShown);
  });

  it("shows copies: each book is still on its home shelf, the same item, under a key of its own", () => {
    for (const copy of shelf.books) {
      expect(copy.key).toBe(`new--${copy.item.slug}`);
      const home = library.shelves.slice(1).flatMap((s) => s.books).find((b) => b.item.slug === copy.item.slug);
      expect(home?.item, copy.item.slug).toBe(copy.item);
      expect(home?.key).toBe(copy.item.slug);
    }
  });

  it("is left out when no book has a date — no empty shelf", () => {
    const undated = inputs.map((x) => ({ ...x, publishedAt: null }));
    expect(buildLibraryShelves(undated, categories).shelves.some((s) => s.kind === "new")).toBe(false);
  });

  it("puts books of one day in series order", () => {
    const sameDay = shelf.books.filter((b, i, all) => all.some((o, j) => j !== i && o.publishedAt === b.publishedAt && o.series?.name === b.series?.name && b.series));
    for (let i = 1; i < sameDay.length; i++) {
      const [a, b] = [sameDay[i - 1], sameDay[i]];
      if (a.publishedAt === b.publishedAt && a.series?.name === b.series?.name) {
        expect((a.series?.volume ?? 0) < (b.series?.volume ?? 0), `${a.item.slug} before ${b.item.slug}`).toBe(true);
      }
    }
  });
});

describe("withCollections — the page's two reads, joined", () => {
  // What `listPublishedCollections()` returns: one row per collection, holding
  // the PUBLISHED books filed in it. The loader writes `book_categories` from
  // each record's `categories`, so this is the database's view of the catalogue.
  const memberships = categories.map((c) => ({
    ...c,
    bookSlugs: published.filter((b) => b.categories.includes(c.slug)).map((b) => b.slug),
  }));
  const items = published.map((b) => asInput(b).item);
  const joined = withCollections(items, memberships);

  it("files every book in exactly the collections its record lists, whatever order the database returns", () => {
    for (const [i, b] of published.entries()) {
      expect([...joined.books[i].categorySlugs].sort(), b.slug).toEqual([...b.categories].sort());
    }
    const shuffled = withCollections(items, [...memberships].reverse());
    const viaDb = buildLibraryShelves(
      shuffled.books.map((x, i) => ({ ...x, ...seriesAndDate(published[i]) })),
      shuffled.categories,
    );
    expect(viaDb.shelves.map((s) => [s.category.slug, s.books.map((x) => x.item.slug)])).toEqual(
      library.shelves.map((s) => [s.category.slug, s.books.map((x) => x.item.slug)]),
    );
    expect(viaDb.crossShelfCategories).toEqual(library.crossShelfCategories);
  });

  it("keeps a book that no collection lists, so the shelves can report it", () => {
    const { books } = withCollections([fixture("fixture-orphan")], memberships);
    expect(books).toEqual([{ item: expect.objectContaining({ slug: "fixture-orphan" }), categorySlugs: [] }]);
    expect(buildLibraryShelves(books, categories).unshelved).toHaveLength(1);
  });
});

describe("Amazon editions, over the real catalogue", () => {
  const offered = new Map(
    library.shelves.flatMap((s) => s.books).map((b) => [b.item.slug, b.amazonEditions]),
  );

  it("offers exactly the book's own available Amazon editions — none invented, none lost", () => {
    for (const b of published) {
      // An Amazon-fulfilled edition counts when it is available; a direct
      // ebook's ASIN is its Kindle twin, which is on sale by definition.
      const own = b.formats
        .filter((f) =>
          f.amazonUrl !== null &&
          (f.fulfillment === "amazon" ? f.availability === "available" : f.format === "ebook"),
        )
        .map((f) => f.amazonUrl as string);
      const urls = (offered.get(b.slug) ?? []).map((e) => e.url);
      expect([...urls].sort(), b.slug).toEqual([...own].sort());
    }
  });

  it("never leaves a KDP Select title without an Amazon link — its ebook is sold only there", () => {
    for (const b of published.filter((x) => x.kdpSelect)) {
      expect(offered.get(b.slug)?.length ?? 0, b.slug).toBeGreaterThan(0);
    }
  });

  it("lists editions in Quick View's order: Kindle, paperback, hardcover, large print", () => {
    const rank = ["Kindle", "Paperback", "Hardcover", "Large Print"];
    for (const [slug, editions] of offered) {
      const ranks = editions.map((e) => rank.indexOf(e.label));
      expect(ranks.every((r) => r >= 0), slug).toBe(true);
      expect(ranks, slug).toEqual([...ranks].sort((a, b) => a - b));
    }
  });
});

describe("isAmazonProductUrl", () => {
  it("accepts the catalogue's own link and a pasted Attribution link on amazon.com", () => {
    expect(isAmazonProductUrl("https://www.amazon.com/dp/B0HLPPCVT3")).toBe(true);
    expect(isAmazonProductUrl("https://www.amazon.com/dp/B0HLPPCVT3?maas=maas_adg_x&ref_=aa_maas")).toBe(true);
  });

  it("refuses another scheme, a look-alike host, another marketplace and a non-URL", () => {
    expect(isAmazonProductUrl("http://www.amazon.com/dp/B0HLPPCVT3")).toBe(false);
    expect(isAmazonProductUrl("javascript:alert(1)")).toBe(false);
    expect(isAmazonProductUrl("https://www.amazon.com.example.net/dp/B0HLPPCVT3")).toBe(false);
    expect(isAmazonProductUrl("https://www.amazon.co.uk/dp/B0HLPPCVT3")).toBe(false);
    expect(isAmazonProductUrl("B0HLPPCVT3")).toBe(false);
  });
});

describe("amazonEditions", () => {
  it("skips direct, coming-soon, unlinked and off-Amazon editions", () => {
    const item = fixture("fixture-editions", [
      edition({ fulfillment: "direct", amazonUrl: null }),
      edition({ format: "hardcover", availability: "coming_soon", amazonUrl: "https://www.amazon.com/dp/HC" }),
      edition({ format: "large_print", amazonUrl: null }),
      edition({ format: "paperback", amazonUrl: "https://example.com/dp/PB" }),
      edition({ format: "paperback", amazonUrl: "https://www.amazon.com/dp/PB" }),
    ]);
    expect(amazonEditions(item)).toEqual([
      { format: "paperback", label: "Paperback", url: "https://www.amazon.com/dp/PB" },
    ]);
  });
});

describe("shelf edge cases", () => {
  const known = [
    { slug: "romance", name: "Romance" },
    { slug: "zz-new", name: "A collection added later" },
    { slug: "aa-new", name: "Another added later" },
  ];

  it("gives a collection missing from SHELF_ORDER a shelf after the listed ones, by slug", () => {
    expect(shelfFor(["zz-new", "romance"])).toBe("romance");
    expect(shelfFor(["zz-new", "aa-new"])).toBe("aa-new");
    expect(shelfFor([])).toBeNull();
    const built = buildLibraryShelves(
      [
        { item: fixture("fixture-a"), categorySlugs: ["zz-new"] },
        { item: fixture("fixture-b"), categorySlugs: ["romance"] },
      ],
      known,
    );
    expect(built.shelves.map((s) => s.category.slug)).toEqual(["romance", "zz-new"]);
  });

  it("returns a book with no known collection as unshelved instead of dropping it", () => {
    const built = buildLibraryShelves(
      [{ item: fixture("fixture-c"), categorySlugs: ["not-a-collection"] }],
      known,
    );
    expect(built.shelves).toEqual([]);
    expect(built.unshelved.map((b) => b.item.slug)).toEqual(["fixture-c"]);
  });

  it("gives a book without a cover no texture and the placeholder proportion", () => {
    const [book] = buildLibraryShelves([{ item: fixture("fixture-d"), categorySlugs: ["romance"] }], known)
      .shelves[0].books;
    expect(book.textureSrc).toBeNull();
    expect(book.aspect).toBe(1.5);
  });
});
