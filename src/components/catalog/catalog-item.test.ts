import { describe, expect, it } from "vitest";

import { BOOKS, CATEGORIES } from "../../../scripts/catalog/valice-catalog.mjs";

import { buildLibraryShelves, withCollections } from "@/components/spiral-library/library-shelves";

import { type CatalogRow, collectionsOf, getCategoryCounts, toCatalogItems } from "./catalog-item";

/**
 * The catalogue's collection filter and the spiral library above it must tell
 * the same story about the same books.
 *
 * Reported 2026-12-20: on /books the library's rail said Classics & Philosophy 3
 * and Myth & Folklore 14, while the filter of "The full catalogue" below said
 * Classics & Philosophy 19 and Myth & Folklore 5. Each book stands on ONE shelf
 * (the first of its collections in `SHELF_ORDER`), but the filter gave each book
 * one collection too — the alphabetically first — so every myth reprint that is
 * also a classic was counted, and found, only under Classics & Philosophy.
 * The filter now counts and matches every collection a book is in: choosing a
 * collection shows everything in it, which always includes everything on its
 * shelf.
 */

const row = (over: Partial<CatalogRow> = {}): CatalogRow => ({
  id: "b1",
  slug: "b1",
  title: "B1",
  priceCents: 0,
  currency: "USD",
  authors: [],
  ...over,
});

describe("getCategoryCounts", () => {
  it("counts a book once in every collection it is in", () => {
    const items = toCatalogItems([
      row({ id: "a", slug: "a", primaryCategory: "Classics & Philosophy", categories: ["Classics & Philosophy", "Myth & Folklore"] }),
      row({ id: "b", slug: "b", primaryCategory: "Myth & Folklore", categories: ["Myth & Folklore"] }),
    ]);
    expect(getCategoryCounts(items)).toEqual([
      { name: "Myth & Folklore", count: 2 },
      { name: "Classics & Philosophy", count: 1 },
    ]);
  });

  it("falls back to the primary category for a row that does not carry the list, and to nothing without one", () => {
    const [withPrimary, withNone] = toCatalogItems([
      row({ id: "a", slug: "a", primaryCategory: "Romance" }),
      row({ id: "b", slug: "b" }),
    ]);
    expect(collectionsOf(withPrimary)).toEqual(["Romance"]);
    expect(collectionsOf(withNone)).toEqual([]);
    // A hand-built item with only `category` (older shapes, tests) reads the same way.
    expect(collectionsOf({ category: "Games & Play" })).toEqual(["Games & Play"]);
  });

  it("does not count a book twice for a collection listed twice", () => {
    const items = toCatalogItems([row({ categories: ["Romance", "Romance"], primaryCategory: "Romance" })]);
    expect(getCategoryCounts(items)).toEqual([{ name: "Romance", count: 1 }]);
  });
});

// The real catalogue, as `/books` reads it: published records, each with its collections by name, alphabetical
// (what `readPublishedBooks` returns), joined to the collections the way the page joins them for the library.
interface Rec {
  slug: string;
  title: string;
  websiteStatus: string;
  categories: string[];
}
const published = (BOOKS as unknown as Rec[]).filter((b) => b.websiteStatus === "published");
const collectionList = CATEGORIES as unknown as Array<{ slug: string; name: string }>;
const nameOf = new Map(collectionList.map((c) => [c.slug, c.name]));
const items = toCatalogItems(
  published.map((b) => {
    const names = b.categories.map((slug) => nameOf.get(slug) as string).sort((a, z) => a.localeCompare(z));
    return row({ id: b.slug, slug: b.slug, title: b.title, primaryCategory: names[0] ?? null, categories: names });
  }),
);
const collections = collectionList.map((c) => ({
  slug: c.slug,
  name: c.name,
  bookSlugs: published.filter((b) => b.categories.includes(c.slug)).map((b) => b.slug),
}));
const joined = withCollections(items, collections);
const library = buildLibraryShelves(joined.books, joined.categories);
const filterCount = new Map(getCategoryCounts(items).map((c) => [c.name, c.count]));

describe("the catalogue's filter and the library, on the real catalogue", () => {
  it("counts every collection as many books as are filed in it", () => {
    for (const c of collections) {
      expect(filterCount.get(c.name) ?? 0, c.name).toBe(c.bookSlugs.length);
    }
  });

  it("finds, under each shelf's collection, every book standing on that shelf", () => {
    expect(library.shelves.length).toBeGreaterThan(0);
    for (const shelf of library.shelves) {
      for (const book of shelf.books) {
        expect(collectionsOf(book.item), `${book.item.slug} under ${shelf.category.name}`).toContain(shelf.category.name);
      }
      expect(filterCount.get(shelf.category.name), shelf.category.name).toBeGreaterThanOrEqual(shelf.books.length);
    }
  });

  it("agrees with the library's cross-shelf collections, which count every member", () => {
    for (const category of library.crossShelfCategories) {
      const members = library.shelves.flatMap((s) => s.books).filter((b) => b.categorySlugs.includes(category.slug));
      expect(filterCount.get(category.name), category.name).toBe(members.length);
    }
  });

  it("no longer hides the myth reprints from Myth & Folklore (the filter said 5 while the shelf held 14)", () => {
    const myth = library.shelves.find((s) => s.category.slug === "myth-and-folklore");
    expect(myth, "the catalogue has a Myth & Folklore shelf").toBeDefined();
    expect(filterCount.get(myth!.category.name)).toBeGreaterThanOrEqual(myth!.books.length);
  });
});
