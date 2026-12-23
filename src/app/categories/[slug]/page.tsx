import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { BookWall } from "@/components/books/wall/book-wall";
import { CinematicHeader } from "@/components/home/cinematic-header";
import { HomeFooter } from "@/components/home/home-footer";
import { EarlyPicture } from "@/components/media/early-picture";
import { bookKinds, bookRooms, kindLabel } from "@/lib/book-wall";
import { readBookWall } from "@/lib/book-wall-data";
import { getCategoryPageBySlug, listCategorySlugs } from "@/lib/db/queries/catalog";
import { clampText, joinList } from "@/lib/meta-text";
import { buildPageMetadata } from "@/lib/metadata";
import { buildBreadcrumbJsonLd, getBaseUrl } from "@/lib/seo";

/**
 * /categories/<slug>: the wall of /books with one kind of book on it, for a reader who
 * wants only romance and for whoever searches for "Greek workbook". Prerendered for every
 * category, and regenerated at most once an hour.
 */
export const revalidate = 3600;

type CategorySlugParams = Promise<{ slug: string }>;

export async function generateStaticParams(): Promise<Array<{ slug: string }>> {
  const slugs = await listCategorySlugs();
  return slugs.map(({ slug }) => ({ slug }));
}

export async function generateMetadata({ params }: { params: CategorySlugParams }): Promise<Metadata> {
  const { slug } = await params;
  const category = await getCategoryPageBySlug(slug);
  if (!category) return { title: "Category not found" };
  // The editorial copy when there is some; else what is really on the shelf.
  const titles = category.books.map((b) => b.title);
  const shelf =
    titles.length === 0
      ? `${category.name} on Valice Press.`
      : `${category.name}: ${titles.length} ${titles.length === 1 ? "book" : "books"} from Valice Press: ${joinList(titles)}.`;
  return buildPageMetadata({
    title: `${kindLabel(slug, category.name)} books`,
    description: clampText(category.description?.trim() || shelf),
    path: `/categories/${slug}`,
  });
}

export default async function CategoryPage({ params }: { params: CategorySlugParams }) {
  const { slug } = await params;
  const [category, { books, collections }] = await Promise.all([getCategoryPageBySlug(slug), readBookWall()]);
  if (!category) notFound();

  const label = kindLabel(slug, category.name);
  const here = books.filter((b) => b.categorySlugs.includes(slug));

  return (
    <div className="light-page">
      <CinematicHeader active="books" />

      <main id="main-content">
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{
            __html: JSON.stringify(
              buildBreadcrumbJsonLd(getBaseUrl(), [
                { name: "Home", path: "/" },
                { name: "Books", path: "/books" },
                { name: label, path: `/categories/${slug}` },
              ]),
            ),
          }}
        />
        <EarlyPicture src="/images/studio/wall/stone.webp" type="image/webp" />
        <BookWall rooms={bookRooms(here, collections)} kinds={bookKinds(collections)} current={slug} title={label} text={category.description && <p>{category.description}</p>} />
      </main>

      <HomeFooter />
    </div>
  );
}
