/**
 * The three rules our reference books and editions are made by, each with a book that shows
 * it. The words come from the books' own descriptions in the catalogue
 * (`scripts/catalog/valice-catalog.mjs`), and `about-copy.test.ts` checks them against it, so
 * the page cannot promise what a book does not do.
 */
export interface BookRule {
  /** The book on the ledge. */
  slug: string;
  /** What stands under its name. */
  line: string;
}

export const BOOK_RULES: readonly BookRule[] = [
  { slug: "how-the-world-began", line: "Thirty creation myths, each with its source named, dated and taken apart." },
  { slug: "words-from-the-gods", line: "A hundred and forty-five everyday words, and for every one the evidence." },
  { slug: "games-ancient-and-oriental", line: "The seam is marked between what the evidence shows and what Falkener supplied." },
];
