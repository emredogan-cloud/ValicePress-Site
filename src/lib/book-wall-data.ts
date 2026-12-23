/** What the bookshelves read from the catalogue: every published book with its collections and its series. */
import { toCatalogItems } from "@/components/catalog/catalog-item";
import { withCollections, type LibraryInput } from "@/components/spiral-library/library-shelves";
import { seriesOf } from "@/lib/catalog-series";
import { listPublishedBooks, listPublishedCollections, type CollectionMembership } from "@/lib/db/queries/catalog";

export async function readBookWall(): Promise<{ books: LibraryInput[]; collections: CollectionMembership[]; count: number }> {
  const [rows, collections] = await Promise.all([listPublishedBooks(), listPublishedCollections()]);
  const { books } = withCollections(toCatalogItems(rows), collections);
  return { books: books.map((b) => ({ ...b, series: seriesOf(b.item.slug) })), collections, count: rows.length };
}
