// @vitest-environment node
import { describe, expect, it } from "vitest";

import { BOOKS } from "../../scripts/catalog/valice-catalog.mjs";

import { BOOK_RULES } from "./about-copy";
import { PUBLIC_EMAIL } from "./contact";

/**
 * The About page says how our books are made and shows three that are made so. What it says
 * of each is checked here against the catalogue's own text, so the page cannot promise what
 * a book does not do, or name one that was withdrawn.
 */
interface Book {
  slug: string;
  description: string;
  onelinePromise: string;
  websiteStatus: string;
}
const books = BOOKS as Book[];
const own = (slug: string) => {
  const book = books.find((b) => b.slug === slug);
  return `${book?.onelinePromise ?? ""} ${book?.description ?? ""}`.toLowerCase();
};

/** The words of each line that make a claim, and where the book itself makes it. */
const CLAIMS: Record<string, readonly [said: RegExp, inTheBook: RegExp][]> = {
  "how-the-world-began": [
    [/Thirty creation myths/, /thirty creation myths/],
    [/source named, dated and taken apart/, /source named, dated and taken apart/],
  ],
  "words-from-the-gods": [
    [/A hundred and forty-five/, /a hundred and forty-five/],
    [/everyday words/, /everyday english words/],
    [/the evidence/, /the evidence/],
  ],
  "games-ancient-and-oriental": [
    [/The seam is marked/, /the seam marked/],
    [/what Falkener supplied/, /what falkener supplied/],
  ],
};

describe("About copy: how we make a book", () => {
  it("shows three published books", () => {
    expect(BOOK_RULES).toHaveLength(3);
    for (const { slug } of BOOK_RULES) expect(books.find((b) => b.slug === slug)?.websiteStatus, slug).toBe("published");
  });

  it("says of each only what the book says of itself", () => {
    for (const { slug, line } of BOOK_RULES) {
      expect(CLAIMS[slug], `${slug}: its line is not checked`).toBeTruthy();
      for (const [said, inTheBook] of CLAIMS[slug]) {
        expect(line, slug).toMatch(said);
        expect(own(slug), slug).toMatch(inTheBook);
      }
    }
  });
});

describe("contact", () => {
  it("the public address is the press's own", () => {
    expect(PUBLIC_EMAIL).toBe("hello@valicepress.com");
  });
});
