import { createHash } from "node:crypto";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

import { describe, expect, it } from "vitest";

import { BOOKS, CATEGORIES } from "../../scripts/catalog/valice-catalog.mjs";
import { toCatalogItems } from "@/components/catalog/catalog-item";
import { SERIES_SHELVES, withCollections } from "@/components/spiral-library/library-shelves";
import cutBooks from "@/content/book-cuts.json";
import { PINNED_BOOK_SLUGS } from "@/lib/pinned-books";

import { START_HERE, besideBook, bookKinds, bookRooms, seriesRoomOf } from "./book-wall";

/** The real catalogue, as `readBookWall` hands it over: published books with their collections and series. */
interface Rec {
  slug: string;
  title: string;
  subtitle?: string | null;
  websiteStatus: string;
  pageCount?: number | null;
  authors: string[];
  categories: string[];
  series?: { name: string; volume?: number } | null;
}
const published = (BOOKS as unknown as Rec[]).filter((b) => b.websiteStatus === "published");
const collections = (CATEGORIES as unknown as { slug: string; name: string }[]).map((c) => ({
  ...c,
  bookSlugs: published.filter((b) => b.categories.includes(c.slug)).map((b) => b.slug),
}));
const NAMES: Record<string, string> = { "emre-dogan": "Emre Doğan" };
const items = toCatalogItems(
  published.map((b) => ({
    id: b.slug,
    slug: b.slug,
    title: b.title,
    subtitle: b.subtitle ?? null,
    priceCents: 0,
    currency: "USD",
    pageCount: b.pageCount ?? null,
    authors: b.authors.map((slug) => ({ name: NAMES[slug] ?? slug })),
  })),
);
const seriesBySlug = new Map(published.map((b) => [b.slug, b.series ? { name: b.series.name, volume: b.series.volume ?? null } : null]));
const books = withCollections(items, collections).books.map((b) => ({ ...b, series: seriesBySlug.get(b.item.slug) }));

const all = bookRooms(books, collections, { start: true });
const [start, ...shelves] = all;

describe("the bookshelves, on the real catalogue", () => {
  it("open with one book for each mood, and of a story in volumes always the first", () => {
    expect(start!.key).toBe("start");
    expect(start!.books.map((b) => b.item.slug)).toEqual(START_HERE.map((s) => s.slug));
    for (const { slug } of START_HERE) {
      const series = seriesBySlug.get(slug);
      if (series && SERIES_SHELVES.includes(series.name)) expect(series.volume, slug).toBe(1);
    }
  });

  it("have the shop's leading titles on the first shelf or, a later volume, on one of the two right below it", () => {
    const top = new Set(all.slice(0, 3).flatMap((room) => room.books.map((b) => b.item.slug)));
    for (const slug of PINNED_BOOK_SLUGS) expect(top.has(slug), slug).toBe(true);
  });

  it("hold every published book once, whatever its kind", () => {
    const standing = shelves.flatMap((room) => room.books.map((b) => b.item.slug));
    expect([...standing].sort()).toEqual(published.map((b) => b.slug).sort());
  });

  it("put a series in reading order, with its numbers, and leave a book without a number unnumbered", () => {
    const numbers = (key: string) => shelves.find((room) => room.key === key)!.books.map((b) => b.number);
    expect(numbers("series-breaking-protocol")).toEqual([1, 2, 3, 4, 5, 6, 7, 8]);
    expect(numbers("series-black-ridge-series")).toEqual([1, 2, 3, 4, null]);
    for (const room of shelves.filter((r) => !r.key.startsWith("series-"))) expect(room.books.every((b) => b.number === null), room.key).toBe(true);
  });

  it("do not repeat a series' name in front of each of its titles", () => {
    expect(shelves.find((room) => room.key === "series-black-ridge-series")!.books.map((b) => b.name)).toEqual([
      "The Living Mountain",
      "The Far Side",
      "What Mercy Owes",
      "Hold the End",
      "Field Notes from Black Ridge",
    ]);
  });

  it("say of an old book in our edition who annotated it, and of our own who wrote it", () => {
    const line = (slug: string) => shelves.flatMap((room) => room.books).find((b) => b.item.slug === slug)!.line;
    expect(line("mythical-monsters")).toBe("Annotated by Emre Doğan");
    expect(line("codex-bestiarium")).toBe("Emre Doğan");
    expect(line("kwaidan")).toBe("lafcadio-hearn");
  });

  it("have words over every shelf, and no two the same", () => {
    for (const room of all) expect(room.text, room.key).not.toBe("");
    expect(new Set(all.map((room) => room.heading)).size).toBe(all.length);
  });

  it("give every book its cover, a page from inside and a size within what we print", () => {
    for (const book of shelves.flatMap((room) => room.books)) {
      expect(book.cover, `${book.item.slug}: cover`).not.toBeNull();
      expect(book.page, `${book.item.slug}: page`).not.toBeNull();
      expect(book.high, book.item.slug).toBeGreaterThanOrEqual(200);
      expect(book.high, book.item.slug).toBeLessThanOrEqual(280);
      expect(book.wide / book.high, book.item.slug).toBeGreaterThan(0.6);
      expect(book.wide / book.high, book.item.slug).toBeLessThan(0.8);
    }
  });
});

describe("beside a book, on its own page", () => {
  const alike = books.map((b) => b.item.slug);
  const beside = (slug: string) => besideBook(slug, all, alike)!;

  it("stands the rest of its series, in reading order, with the numbers", () => {
    expect(beside("black-ridge-the-far-side")).toMatchObject({ heading: "More of Black Ridge", shelf: "series-black-ridge-series" });
    expect(beside("black-ridge-the-far-side").books.map((b) => b.number)).toEqual([1, 3, 4, null]);
    expect(seriesRoomOf("black-ridge-the-far-side", all)?.number).toBe(2);
  });

  it("stand its neighbours on the shelf, the most alike first, when it belongs to no series", () => {
    const games = shelves.find((room) => room.key === "games-and-play")!.books.map((b) => b.item.slug);
    const room = besideBook("the-great-book-of-world-games", all, ["codex-bestiarium", "korean-games", "mancala", ...alike])!;
    expect(room.books.map((b) => b.item.slug).slice(0, 2)).toEqual(["korean-games", "mancala"]);
    for (const b of room.books) expect(games).toContain(b.item.slug);
    expect(seriesRoomOf("the-great-book-of-world-games", all)).toBeNull();
  });

  it("is never empty, never the book itself, and always on a shelf that exists", () => {
    for (const { slug } of published) {
      const room = beside(slug);
      expect(room.books.length, slug).toBeGreaterThan(0);
      expect(room.books.some((b) => b.item.slug === slug), slug).toBe(false);
      expect(shelves.some((s) => s.key === room.shelf), slug).toBe(true);
    }
  });
});

describe("one kind of book", () => {
  const romance = books.filter((b) => b.categorySlugs.includes("romance"));

  it("stands on the same shelves, with only its own books", () => {
    const rooms = bookRooms(romance, collections);
    expect(rooms.flatMap((room) => room.books.map((b) => b.item.slug)).sort()).toEqual(romance.map((b) => b.item.slug).sort());
    expect(rooms.some((room) => room.key === "start")).toBe(false);
  });

  it("is offered when it has a book, under a short name, and a new one under its own", () => {
    const kinds = bookKinds([...collections, { slug: "poetry", name: "Poetry", bookSlugs: ["x"] }, { slug: "empty", name: "Empty", bookSlugs: [] }]);
    expect(kinds[0]).toEqual({ slug: "romance", label: "Romance" });
    expect(kinds.at(-1)).toEqual({ slug: "poetry", label: "Poetry" });
    expect(kinds.some((k) => k.slug === "empty")).toBe(false);
  });
});

describe("a book the catalogue has and our pictures do not", () => {
  it("still stands on the wall, without a cover", () => {
    const [item] = toCatalogItems([{ id: "x", slug: "not-drawn-yet", title: "Not Drawn Yet", priceCents: 0, currency: "USD", authors: [{ name: "Someone" }] }]);
    const [room] = bookRooms([{ item: item!, categorySlugs: [] }], []);
    expect(room).toMatchObject({ key: "more", books: [{ cover: null, page: null, name: "Not Drawn Yet", high: 229 }] });
  });
});

describe("the cut pictures", () => {
  const root = process.cwd();
  const hashOf = (file: string) => createHash("sha256").update(readFileSync(file)).digest("hex").slice(0, 8);
  const cuts = cutBooks as Record<string, { cover: { src: string; widths: number[] }; page?: { src: string; widths: number[] }; leaves?: Record<string, string> }>;

  it("are those of the covers and sample pages we have (else: node scripts/books/build-wall-media.mjs --write)", () => {
    const covers = readdirSync(join(root, "public/images/books")).filter((f) => f.endsWith(".webp"));
    expect(Object.keys(cuts).sort()).toEqual(covers.map((f) => f.slice(0, -5)).sort());
    for (const [slug, { cover, page, leaves = {} }] of Object.entries(cuts)) {
      expect(cover.src, slug).toBe(`/images/books/cut/${slug}-${hashOf(join(root, `public/images/books/${slug}.webp`))}`);
      const pages = existsSync(join(root, `public/images/previews/${slug}`)) ? readdirSync(join(root, `public/images/previews/${slug}`)).filter((f) => /^p\d+\.webp$/.test(f)) : [];
      if (page) expect(pages.map((f) => `/images/books/cut/${slug}-page-${hashOf(join(root, `public/images/previews/${slug}/${f}`))}`), slug).toContain(page.src);
      expect(Object.keys(leaves).map((n) => Number(n)).sort((a, b) => a - b), slug).toEqual(pages.map((f) => Number(f.slice(1, -5))).sort((a, b) => a - b));
      for (const [n, src] of Object.entries(leaves)) {
        expect(src.split("-").pop(), `${slug}, page ${n}`).toBe(hashOf(join(root, `public/images/previews/${slug}/p${n}.webp`)));
        expect(existsSync(join(root, "public", `${src}-480.avif`)), `${src}-480.avif`).toBe(true);
      }
      for (const cut of [cover, page]) {
        if (!cut) continue;
        for (const w of cut.widths) expect(existsSync(join(root, "public", `${cut.src}-${w}.avif`)), `${cut.src}-${w}.avif`).toBe(true);
        expect(existsSync(join(root, "public", `${cut.src}-${cut.widths[cut.widths.length - 2]}.webp`)), `${cut.src} WebP`).toBe(true);
      }
    }
  });

  it("leave nothing behind from an earlier cover", () => {
    const known = new Set(Object.values(cuts).flatMap(({ cover, page, leaves = {} }) => [cover.src, ...(page ? [page.src] : []), ...Object.values(leaves)].map((src) => src.split("/").pop()!)));
    for (const file of readdirSync(join(root, "public/images/books/cut"))) expect(known.has(file.replace(/-\d+\.(avif|webp)$/, "")), file).toBe(true);
  });
});
