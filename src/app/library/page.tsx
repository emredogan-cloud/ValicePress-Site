import type { Metadata } from "next";
import Link from "next/link";

import { toCatalogItems } from "@/components/catalog/catalog-item";
import { CinematicHeader } from "@/components/home/cinematic-header";
import { HomeFooter } from "@/components/home/home-footer";
import { buildLibraryShelves, withCollections } from "@/components/spiral-library/library-shelves";
import { LIBRARY_PALETTE } from "@/components/spiral-library/palette";
import { SpiralLibrary } from "@/components/spiral-library/spiral-library";
import { seriesOf } from "@/lib/catalog-series";
import { listPublishedBooks, listPublishedCollections } from "@/lib/db/queries/catalog";
import { buildPageMetadata } from "@/lib/metadata";

// ISR, as /books: the shelves are read at build and regenerated at most once an hour.
export const revalidate = 3600;

export const metadata: Metadata = buildPageMetadata({
  title: "The library · Every book on its shelf",
  description:
    "Walk the Valice Press library: every book stands on its shelf in a tower you can descend in 3D, or browse shelf by shelf as rows of covers.",
  path: "/library",
});

/**
 * `/library` — the spiral library, on a page of its own (2026-12-22).
 *
 * It used to open `/books`, above the catalogue grid: a reader who came for the
 * grid scrolled four or five screens of tower to reach it, and the header's
 * "Library" went to `/account/library`, the signed-in reader's own books, which
 * asks a visitor to sign in. Now `/books` is the grid alone, the header's
 * "Library" comes here, and a reader's own books are "My library" in the
 * account menu.
 *
 * The shelves are built exactly as `/books` builds its catalogue — the same
 * query, the same items — so the library cannot show a title, a cover or a link
 * the grid would not. Two facts are added to each book: its series, from the
 * catalogue (`seriesOf`: the database has none), for the series shelves; and
 * its `published_at`, for the New shelf. When no book could be shelved (the collections read
 * failed, say) the page says so and points at the grid; it never shows an empty
 * tower.
 */
export default async function LibraryPage() {
  const [rows, collections] = await Promise.all([listPublishedBooks(), listPublishedCollections()]);
  const placed = withCollections(toCatalogItems(rows), collections);
  const publishedAt = new Map(rows.map((r) => [r.slug, r.publishedAtIso ?? null]));
  const library = buildLibraryShelves(
    placed.books.map((b) => ({
      ...b,
      series: seriesOf(b.item.slug),
      publishedAt: publishedAt.get(b.item.slug) ?? null,
    })),
    placed.categories,
  );

  return (
    <div className="cinematic-root">
      <CinematicHeader active="library" />

      <main id="main-content" className="relative z-10">
        {library.shelves.length > 0 ? (
          <SpiralLibrary library={library} />
        ) : (
          <section className="grid min-h-[60svh] place-items-center px-6 text-center">
            <div>
              <h1 className="font-serif text-[34px] text-fg-hi">The library</h1>
              <p className="mt-3 text-fg-mid">The shelves could not be set out just now.</p>
            </div>
          </section>
        )}

        <section
          id="library-end"
          aria-label="The full catalogue"
          className="scroll-mt-16 border-t border-white/[0.06] px-6 py-12 text-center sm:py-14"
        >
          <p className="text-[12.5px] uppercase tracking-[0.18em]" style={{ color: LIBRARY_PALETTE.brass }}>
            Every book in one place
          </p>
          <Link
            href="/books"
            className="mt-4 inline-flex min-h-11 items-center gap-2 rounded-full border border-[rgba(201,162,92,0.45)] px-6 font-serif text-[18px] text-fg-hi transition-colors hover:border-[rgba(201,162,92,0.8)] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#c9a25c]"
          >
            Browse the full catalogue <span aria-hidden>→</span>
          </Link>
        </section>
      </main>

      <HomeFooter />
    </div>
  );
}
