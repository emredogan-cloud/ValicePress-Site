import type { Metadata } from "next";

import { BookMarquee } from "@/components/home/book-marquee";
import { CinematicHeader } from "@/components/home/cinematic-header";
import { HomeFooter } from "@/components/home/home-footer";
import { Ledge } from "@/components/home/ledge/ledge";
import { NewThings } from "@/components/home/ledge/new-things";
import { Letter } from "@/components/home/letter";
import { listAllCategories, listPublishedBooks } from "@/lib/db/queries/catalog";
import { buildPageMetadata } from "@/lib/metadata";
import { buildSiteJsonLd, getBaseUrl } from "@/lib/seo";
import { STUDIO, studioProducts } from "@/lib/studio";

/**
 * The home page: a ledge in the light of a stained-glass window, and on it the
 * three things Valice makes. Below it four new things, the whole shelf of books,
 * and one e-mail field.
 *
 * `.light-page`: it follows the visitor's clock, day and night (`src/app/light.css`).
 * Rendered on the server once an hour; the counts and the shelf are the catalogue's.
 */

export const revalidate = 3600; // ISR, the catalogue's own cadence.

export const metadata: Metadata = buildPageMetadata({
  title: { absolute: "Valice Press: books to read, objects to print, shirts to wear" },
  description:
    "Books in print and for Kindle, vases, frames and lanterns for your own 3D printer, and shirts, from an independent press and its design studio.",
  path: "/",
});

export default async function Home() {
  // A missing or empty database gives two empty lists, never an error: the shelf then
  // stays away and the button loses its number.
  const [books, categories] = await Promise.all([listPublishedBooks(), listAllCategories()]);
  const designs = studioProducts("designs").length;
  const shirts = STUDIO.capsule.designs.length + STUDIO.apparel.length;

  return (
    <div className="light-page">
      <CinematicHeader active="home" overlay />

      <main id="main-content">
        {/* Organization and WebSite, on this page only, so their `@id` stays unique. */}
        <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(buildSiteJsonLd(getBaseUrl())) }} />

        <Ledge
          routes={{
            books: {
              main: { label: books.length > 0 ? `See all ${books.length} books` : "See all books", href: "/books" },
              also: { label: "Walk through the 3D library", href: "/library" },
            },
            objects: { main: { label: `See all ${designs} designs`, href: "/studio" } },
            shirts: { main: { label: `See the ${shirts} shirts`, href: "/shirts" } },
          }}
        />
        <NewThings />
        <BookMarquee
          books={books.map((b) => ({ slug: b.slug, title: b.title, authors: b.authors.map((a) => a.name) }))}
          categories={categories.filter((c) => c.bookCount > 0)}
        />
        <Letter />
      </main>

      <HomeFooter />
    </div>
  );
}
