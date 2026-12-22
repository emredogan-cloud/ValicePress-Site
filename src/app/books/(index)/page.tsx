import type { Metadata } from "next";
import Link from "next/link";

import { buildPageMetadata } from "@/lib/metadata";

import { CampaignCountdown } from "@/components/campaign/campaign-countdown";
import { CatalogHero } from "@/components/catalog/catalog-hero";
import { CatalogShell } from "@/components/catalog/catalog-shell";
import { ShelfLinkForward } from "@/components/catalog/shelf-link-forward";
import {
  toCatalogItems,
  type CatalogItem,
} from "@/components/catalog/catalog-item";
import { CinematicHeader } from "@/components/home/cinematic-header";
import { HomeFooter } from "@/components/home/home-footer";
import { listPublishedBooks } from "@/lib/db/queries/catalog";

// ISR — revalidate every hour (matches the existing classification: `○ Static + ISR 1h`).
export const revalidate = 3600;

export const metadata: Metadata = buildPageMetadata({
  title: "All books · Browse the catalog",
  description:
    "Explore the entire collection of digital books. Filter by category, format, price, and rating; own every purchase forever.",
  path: "/books",
});

/**
 * `/books` — cinematic catalog page.
 *
 * Layout: dark cinematic-scoped (`.cinematic-root`) so the shared
 * `<CinematicHeader>` and `<HomeFooter>` render with the same visual
 * language as the homepage. Stays `○ Static + ISR 1h` because the
 * `listPublishedBooks()` fetch happens at build/regen time and the
 * interactive `<CatalogShell>` is a hydrating Client island.
 *
 * Data flow: the DB query returns `BookCardData[]`, which `toCatalogItems`
 * widens into the richer shape the catalog UI consumes (facet category,
 * formats, cover treatment). When the query returns nothing, the shell
 * renders its empty state.
 *
 * There used to be a demo-catalog fallback here — eleven hard-coded
 * bestsellers that rendered whenever no real book was published. It was
 * removed: those are books Valice Press has no right to sell, and a
 * visitor cannot distinguish "showcase" from "inventory". An empty shelf
 * is honest; a full shelf of other publishers' books is not.
 *
 * THE GRID OPENS THE PAGE (2026-12-22). The spiral library stood above it
 * from October, four to five screens of tower before the first card; it is
 * now `/library`, which the header's "Library" opens, and this page links to
 * it from under its heading. The grid's first row is the first screen again,
 * so its covers are preloaded again (`priorityCovers`). A shelf link shared
 * from the old page (`/books#shelf-romance`) goes on to the same shelf on
 * `/library` (`<ShelfLinkForward>`).
 */
export default async function BooksCatalogPage() {
  // `toCatalogItems` attaches each book's real cover from the asset
  // manifest, so this page and every other shelf draw the same file.
  const books: CatalogItem[] = toCatalogItems(await listPublishedBooks());

  return (
    <div className="cinematic-root">
      <ShelfLinkForward />
      <CinematicHeader active="books" />

      <main id="main-content" className="relative z-10">
        <section id="all-books" aria-labelledby="all-books-title" className="scroll-mt-16">
          <CatalogHero headingId="all-books-title">
            <Link
              href="/library"
              className="mt-6 inline-flex min-h-11 items-center gap-2 rounded-full border border-[rgba(201,162,92,0.45)] bg-black/30 px-5 text-[14px] text-[#e8d9b0] transition-colors hover:border-[rgba(201,162,92,0.85)] hover:text-fg-hi focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#c9a25c]"
            >
              Walk the shelves in the 3D library <span aria-hidden>→</span>
            </Link>
          </CatalogHero>
          <CampaignCountdown />
          {/* The shell is server-rendered in its default view, so the cards
              and their links are in the HTML a crawler receives. The address
              bar (filters, sort, page) is applied by a child that renders
              nothing — see `<CatalogShell>`. */}
          <CatalogShell books={books} />
        </section>
      </main>

      <HomeFooter />
    </div>
  );
}
