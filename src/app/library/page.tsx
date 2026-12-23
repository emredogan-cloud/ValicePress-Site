import type { Metadata } from "next";
import Link from "next/link";

import { LINK, SECOND_BUTTON } from "@/components/book-detail/look";
import { toCatalogItems } from "@/components/catalog/catalog-item";
import { CinematicHeader } from "@/components/home/cinematic-header";
import { HomeFooter } from "@/components/home/home-footer";
import { buildLibraryShelves, withCollections } from "@/components/spiral-library/library-shelves";
import { SpiralLibrary } from "@/components/spiral-library/spiral-library";
import { seriesOf } from "@/lib/catalog-series";
import { listPublishedBooks, listPublishedCollections } from "@/lib/db/queries/catalog";
import { buildPageMetadata } from "@/lib/metadata";

// ISR, as /books: the shelves are read at build and regenerated at most once an hour.
export const revalidate = 3600;

export const metadata: Metadata = buildPageMetadata({
  title: "The library: walk among our books in 3D",
  description:
    "Walk up a gothic nave to a tower of books. Every Valice Press title stands on its shelf, in 3D or as rows of covers, and opens at a touch.",
  path: "/library",
  image: { url: "/images/library/share.jpg", width: 1200, height: 630, alt: "A gothic nave with stained glass and a tower of books at its end, 3D render", type: "image/jpeg" },
});

/**
 * `/library`: a gothic nave, and at its end the tower that every published book stands in.
 *
 * The shelves are built exactly as `/books` builds its own, from the same query and the
 * same items, so the library cannot show a title, a cover or a link the other page would
 * not. Two facts are added to each book: its series, from the catalogue (`seriesOf`: the
 * database has none), for the series shelves; and its `published_at`, for the New shelf.
 * The pictures of the quick look are left out and fetched later (`useBookLooks`), as on
 * /books. When no book could be shelved (the collections read failed, say) the page says
 * so and points at /books; it never shows an empty tower.
 *
 * The page wears the blue-green of a product's page (`.layer-page`): the nave's own shade.
 */
export default async function LibraryPage() {
  const [rows, collections] = await Promise.all([listPublishedBooks(), listPublishedCollections()]);
  const placed = withCollections(toCatalogItems(rows), collections);
  const publishedAt = new Map(rows.map((r) => [r.slug, r.publishedAtIso ?? null]));
  const library = buildLibraryShelves(
    placed.books.map((b) => ({
      ...b,
      item: { ...b.item, panels: undefined },
      series: seriesOf(b.item.slug),
      publishedAt: publishedAt.get(b.item.slug) ?? null,
    })),
    placed.categories,
  );

  return (
    <div className="layer-page">
      <CinematicHeader active="library" />

      <main id="main-content">
        {library.shelves.length > 0 ? (
          <SpiralLibrary library={library} />
        ) : (
          <section className="px-[var(--gutter)] py-[clamp(4rem,14vw,11rem)]">
            <h1 className="font-serif text-[clamp(3rem,8vw,7rem)] font-semibold leading-[0.95] tracking-[-0.03em]">The library</h1>
            <p className="mt-5 text-[1.25rem]">
              The shelves could not be set out just now. <Link href="/books" className={LINK}>All our books</Link> are on their own page.
            </p>
          </section>
        )}

        <section
          id="library-end"
          aria-labelledby="library-end-title"
          className="flex scroll-mt-16 flex-wrap items-center justify-between gap-x-16 gap-y-6 bg-ground-deep px-[var(--gutter)] py-[clamp(2.4rem,4.5vw,4rem)]"
        >
          <div>
            <h2 id="library-end-title" className="font-serif text-[clamp(1.7rem,2.7vw,2.6rem)] font-semibold leading-[1.1] tracking-[-0.015em]">
              Looking for one book?
            </h2>
            <p className="mt-2 max-w-[52ch] text-[1.125rem] leading-[1.55]">Search by title or author, or see only the ebooks, paperbacks or hardcovers.</p>
          </div>
          <Link href="/books" className={SECOND_BUTTON}>
            Go to all books
          </Link>
        </section>
      </main>

      <HomeFooter />
    </div>
  );
}
