/** What the bookshelves read from the catalogue: every published book with its collections and its series. */
import { toCatalogItems } from "@/components/catalog/catalog-item";
import { withCollections, type LibraryInput } from "@/components/spiral-library/library-shelves";
import { seriesOf } from "@/lib/catalog-series";
import { wordsOf } from "@/lib/catalog-words";
import { listPublishedBooks, listPublishedCollections, type CollectionMembership } from "@/lib/db/queries/catalog";

export async function readBookWall(): Promise<{ books: LibraryInput[]; collections: CollectionMembership[]; count: number }> {
  const [rows, collections] = await Promise.all([listPublishedBooks(), listPublishedCollections()]);
  const items = toCatalogItems(rows).map((item) => ({ ...item, promise: wordsOf(item.slug).promise }));
  const { books } = withCollections(items, collections);
  return { books: books.map((b) => ({ ...b, series: seriesOf(b.item.slug) })), collections, count: rows.length };
}
