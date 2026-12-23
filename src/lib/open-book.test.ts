import { existsSync } from "node:fs";
import { join } from "node:path";

import { describe, expect, it } from "vitest";

import { BOOKS } from "../../scripts/catalog/valice-catalog.mjs";
import { openBook, spreadsOf, type BookLeaf } from "./open-book";

const leaf = (page: number): BookLeaf => ({ page, small: `${page}.avif`, full: `${page}.webp` });
const pages = (...numbers: number[]) => spreadsOf(numbers.map(leaf)).map(([left, right]) => [left?.page ?? null, right?.page ?? null]);

describe("spreadsOf", () => {
  it("lays pages as they lie in the printed book: even numbers on the left, each odd one after it on the right", () => {
    expect(pages(16, 17, 18, 19)).toEqual([
      [16, 17],
      [18, 19],
    ]);
    expect(pages(7, 8, 9, 10)).toEqual([
      [null, 7],
      [8, 9],
      [10, null],
    ]);
  });

  it("never puts two pages side by side that do not face each other", () => {
    expect(pages(8, 11)).toEqual([
      [8, null],
      [null, 11],
    ]);
    expect(pages(9, 8)).toEqual([[8, 9]]);
    expect(pages(19)).toEqual([[null, 19]]);
    expect(pages()).toEqual([]);
  });
});

describe("openBook, on the real catalogue", () => {
  const published = (BOOKS as unknown as { slug: string; websiteStatus: string; pageCount?: number | null }[]).filter((b) => b.websiteStatus === "published");

  it("gives every published book a cover, something to open at, and pictures that exist", () => {
    for (const { slug, pageCount = null } of published) {
      const book = openBook({ slug, pageCount });
      expect(book.cover, slug).not.toBeNull();
      expect(book.ratio, slug).toBeGreaterThan(0.6);
      expect(book.ratio, slug).toBeLessThan(0.8);
      expect(book.edge, slug).toBeLessThan(0.12);
      const leaves = book.spreads.flat().flatMap((l) => (l ? [l] : []));
      expect(leaves.length, slug).toBeGreaterThan(0);
      for (const src of [...leaves.flatMap((l) => [l.small, l.full]), ...(book.back ? [book.back] : [])]) expect(existsSync(join(process.cwd(), "public", src)), src).toBe(true);
    }
  });

  it("still has a book to show when there is nothing on file", () => {
    expect(openBook({ slug: "not-drawn-yet", pageCount: null })).toMatchObject({ cover: null, spreads: [], back: null, note: null });
  });
});
