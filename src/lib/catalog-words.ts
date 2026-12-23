import "server-only";

import { BOOKS } from "../../scripts/catalog/valice-catalog.mjs";

/**
 * Two lines the catalogue holds for every book and the database does not: what the book
 * promises, in a sentence, and whom it is for. Read on the server, like a book's series
 * (`catalog-series.ts`, which says why), so that only these lines reach a browser.
 */
interface CatalogueRecord {
  slug: string;
  onelinePromise?: string | null;
  idealReader?: string | null;
}

const BY_SLUG = new Map((BOOKS as unknown as CatalogueRecord[]).map((b) => [b.slug, b]));

export interface BookWords {
  promise: string | null;
  reader: string | null;
}

export function wordsOf(slug: string): BookWords {
  const book = BY_SLUG.get(slug);
  return { promise: book?.onelinePromise?.trim() || null, reader: book?.idealReader?.trim() || null };
}
