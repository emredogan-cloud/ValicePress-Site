import { BOOKS } from "../../../../scripts/catalog/valice-catalog.mjs";
import type { BookLook, BookLooks } from "@/lib/book-look";
import { previewPanels } from "@/lib/book-media";
import { wordsOf } from "@/lib/catalog-words";

/** Every published book's pictures and its one line, for the quick look on the bookshelves (`@/lib/book-look`). */
export const dynamic = "force-static";

const looks: BookLooks = Object.fromEntries(
  (BOOKS as unknown as { slug: string; title: string; websiteStatus: string }[])
    .filter((book) => book.websiteStatus === "published")
    .map((book): [string, BookLook] => [book.slug, { panels: previewPanels(book), promise: wordsOf(book.slug).promise }]),
);

export function GET() {
  return Response.json(looks);
}
