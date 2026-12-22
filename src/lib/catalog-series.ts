import "server-only";

import type { BookSeries } from "@/components/spiral-library/library-shelves";

import { BOOKS } from "../../scripts/catalog/valice-catalog.mjs";

/**
 * Which series a book belongs to, and its number in it — read from the
 * catalogue, `scripts/catalog/valice-catalog.mjs`, the source of truth for
 * books.
 *
 * The database has no series column: the loader writes books, editions,
 * authors and collections, not series. Rather than a copy of the catalogue's
 * series kept by hand (which would drift the first time a volume was added),
 * the library's page reads them from the catalogue itself, on the server: the
 * file is large and holds drafts, so it must never reach a browser — hence
 * `server-only`. Only a book's series and number leave this module.
 */

interface CatalogueRecord {
  slug: string;
  series?: { name?: string | null; volume?: number | null } | null;
}

const BY_SLUG = new Map<string, BookSeries>();
for (const b of BOOKS as unknown as CatalogueRecord[]) {
  const name = b.series?.name?.trim();
  if (!name) continue;
  const volume = b.series?.volume;
  BY_SLUG.set(b.slug, { name, volume: typeof volume === "number" && Number.isFinite(volume) ? volume : null });
}

/** The series the catalogue files this book in, or null for a book on its own (or a slug it does not know). */
export function seriesOf(slug: string): BookSeries | null {
  return BY_SLUG.get(slug) ?? null;
}
