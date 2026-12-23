import type { PreviewPanel } from "@/lib/book-media";

/**
 * What only the quick look at a book shows: its pictures, each with its words, and the
 * catalogue's one line about it. On a wall of 54 books that is a third of the page, so the
 * bookshelves leave it out and fetch it when the page has settled, or as soon as somebody
 * reaches for a book. The file is made at build time (`app/books/looks.json/route.ts`).
 */
export interface BookLook {
  panels: PreviewPanel[];
  promise: string | null;
}

export type BookLooks = Readonly<Record<string, BookLook>>;

export const BOOK_LOOKS = "/books/looks.json";
