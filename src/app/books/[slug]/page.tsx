import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";

import { TrackEvent } from "@/components/analytics/track-event";
import { AboutAuthors, AboutBook, type AuthorProfile } from "@/components/book-detail/about-book";
import { BookAddToCart } from "@/components/book-detail/book-add-to-cart";
import { BookPrice, BookWords } from "@/components/book-detail/book-opening";
import { BoughtHere, CompanionLine, Editions } from "@/components/book-detail/editions";
import { LINK } from "@/components/book-detail/look";
import { LookInside } from "@/components/book-detail/look-inside";
import { OpenBook } from "@/components/book-detail/open/open-book";
import { ReviewForm } from "@/components/book-detail/review-form";
import { Reviews } from "@/components/book-detail/reviews";
import { BookShelf } from "@/components/books/wall/book-wall";
import { GiftStrip } from "@/components/campaign/gift-strip";
import { CinematicHeader } from "@/components/home/cinematic-header";
import { HomeFooter } from "@/components/home/home-footer";
import { EarlyPicture } from "@/components/media/early-picture";
import { authorPortraitSrc } from "@/lib/asset-map";
import { bookHighlights, descriptionParagraphs, lookInsideTiles, primaryAmazonEdition } from "@/lib/book-detail";
import { besideBook, bookKinds, bookRooms, seriesRoomOf } from "@/lib/book-wall";
import { readBookWall } from "@/lib/book-wall-data";
import { bundlesContaining } from "@/lib/bundles";
import { isAnnotated } from "@/lib/byline";
import { wordsOf } from "@/lib/catalog-words";
import { getCompanionForBook } from "@/lib/companions";
import { getPublishedBookBySlug, listPublishedBooks, listPublishedBookSlugs } from "@/lib/db/queries/catalog";
import { getBookRatingAggregate, getReviewsForBook } from "@/lib/db/queries/reviews";
import { bookDescription } from "@/lib/meta-text";
import { buildPageMetadata } from "@/lib/metadata";
import { openBook } from "@/lib/open-book";
import { relatedBooks } from "@/lib/related-books";
import { buildBookJsonLd, getBaseUrl, getCoverImageUrl } from "@/lib/seo";

/**
 * /books/[slug]: a book, standing on the studio's ledge, that opens at its own pages
 * (`OpenBook`), with its price and the way to get it on the ledge in front of it. Under it:
 *
 *   Editions        every edition, and where each one is bought
 *   Look inside     pictures, pages and passages, large enough to read
 *   About the book  the description, what is inside, whom it is for
 *   The author
 *   Reviews         and the form to write one
 *   The shelf       the rest of its series in reading order, or the books most like it
 *
 * What has to stay as it is:
 *   - The JSON-LD payload (Book, Product, Offer; a rating only with reviews), and no Offer
 *     for a title that is not sold here
 *   - The sample pages in the static HTML, no page behind the paywall
 *   - `submitReview` and `addToCart`, the server's own decisions about both
 *   - Every Amazon link is the edition's own address from the catalogue
 */

// SSG + ISR per ADR-1. The review SUBMISSION flow calls `revalidatePath`
// for the affected slug, so new reviews appear on the next request
// without waiting the full hour.
export const revalidate = 3600;

type BookSlugParams = Promise<{ slug: string }>;

const LANGUAGES: Record<string, string> = { en: "English", tr: "Turkish", de: "German", fr: "French", es: "Spanish" };

export async function generateStaticParams(): Promise<Array<{ slug: string }>> {
  const slugs = await listPublishedBookSlugs();
  return slugs.map(({ slug }) => ({ slug }));
}

/**
 * Absolute URL of the book's canonical cover for metadata and JSON-LD:
 * the manifest asset on the site origin, else the R2 public URL, else null.
 */
function canonicalCoverUrl(book: { coverSrc?: string | null; coverKey: string | null }): string | null {
  if (book.coverSrc) return `${getBaseUrl().replace(/\/$/, "")}${book.coverSrc}`;
  return getCoverImageUrl(book.coverKey);
}

export async function generateMetadata({
  params,
}: {
  params: BookSlugParams;
}): Promise<Metadata> {
  const { slug } = await params;
  const book = await getPublishedBookBySlug(slug);
  if (!book) {
    return { title: "Book not found" };
  }

  // The book's own words, whole sentences, never longer than a search result shows —
  // and not just the subtitle, which for a novel is a genre tag two books can share
  // ("A Small Town Romance"). See `bookDescription`.
  const description = bookDescription(book);

  const coverImageUrl = canonicalCoverUrl(book);
  const url = `/books/${slug}`;

  return buildPageMetadata({
    title: book.title,
    description,
    path: url,
    type: "book",
    image: coverImageUrl
      ? { url: coverImageUrl, alt: `Cover of ${book.title}` }
      : undefined,
  });
}

export default async function BookDetailPage({
  params,
}: {
  params: BookSlugParams;
}) {
  const { slug } = await params;
  const book = await getPublishedBookBySlug(slug);
  // A slug with no published row is genuinely not a product. There was once
  // a demo-catalog fallback here that rendered a "preview listing" for
  // hard-coded bestsellers; it advertised books Valice Press cannot sell.
  if (!book) notFound();

  /**
   * THE TWO QUESTIONS THIS PAGE HAS TO KEEP APART.
   *
   * `deliverableHere` — this site holds the file and may hand it over. That is
   * what the free-ebook campaign runs on.
   *
   * `sellsHere` — this site may take money for it, which additionally requires
   * a live provider price. Since the Lemon Squeezy migration of 2026-09-13
   * that is a Lemon Squeezy variant id. A book can be deliverable and still
   * not sellable: Codex Mythologica's Kindle edition is in KDP Select until
   * 2026-11-03, and exclusivity is a contract, not a missing file. Such a book
   * keeps its page, its provenance and its print links, and simply has no buy
   * button until the term lapses.
   */
  const deliverableHere = book.formats.some(
    (f) =>
      f.format === "ebook" &&
      f.fulfillment === "direct" &&
      f.availability === "available",
  );
  const sellsHere = deliverableHere && Boolean(book.providerPriceId);

  // Reviews + aggregate + related books in parallel — all `safeQuery`-
  // wrapped so a missing DB degrades to `{count: 0, average: null}` /
  // `[]` / `[]` respectively. The related-books query is the simplest
  // possible "anything else published" pick; a future SUB-PR can swap
  // it for a category- or author-similarity query.
  const [reviewItems, ratingAggregate, allBooks, wall] = await Promise.all([
    getReviewsForBook(book.id),
    getBookRatingAggregate(book.id),
    listPublishedBooks(),
    readBookWall(),
  ]);

  const related = relatedBooks(book, allBooks, {
    bundledWith: bundlesContaining(slug).flatMap((bundle) => bundle.bookSlugs),
    limit: allBooks.length,
  });

  const aggregateRatingForJsonLd =
    ratingAggregate.count > 0 && ratingAggregate.average !== null
      ? {
          ratingValue: ratingAggregate.average,
          reviewCount: ratingAggregate.count,
        }
      : null;

  // Everything below comes from records that are checked elsewhere; nothing is written for the page.
  const paragraphs = descriptionParagraphs(book.description);
  const words = wordsOf(slug);
  const look = lookInsideTiles({ slug, title: book.title });
  const companion = getCompanionForBook(slug);
  const rooms = bookRooms(wall.books, wall.collections);
  const series = seriesRoomOf(slug, rooms);
  const [kind] = bookKinds(wall.collections.filter((c) => c.bookSlugs.includes(slug)));
  const beside = besideBook(slug, rooms, related.map((b) => b.slug));
  const authorProfiles: AuthorProfile[] = book.authorProfiles.map((a) => {
    const theirs = allBooks.filter((b) => b.authors.some((x) => x.slug === a.slug)).map((b) => b.title);
    const shown = theirs.slice(0, 3).join(", ") + (theirs.length > 3 ? ` and ${theirs.length - 3} more` : "");
    return {
      ...a,
      portraitSrc: authorPortraitSrc(a.slug),
      // No biography on file: say only what the catalogue shows, never write one.
      line: theirs.length > 0 ? `Author of ${shown} on Valice Press.` : null,
    };
  });
  const addToCart = sellsHere ? <BookAddToCart bookId={book.id} /> : null;

  // JSON-LD payload — identical shape to the pre-cinematic page.
  const baseUrl = getBaseUrl();
  // One cover everywhere: the manifest asset (`book.coverSrc`, attached by
  // the query layer) is canonical; the R2 `coverKey` is the fallback; the
  // typographic placeholder is last. JSON-LD and Open Graph carry the same
  // file, absolutised, so a search result and the page cannot disagree.
  const coverSrc = book.coverSrc ?? getCoverImageUrl(book.coverKey);
  const coverImageUrl = canonicalCoverUrl(book);
  const jsonLd = buildBookJsonLd({
    baseUrl,
    slug,
    title: book.title,
    subtitle: book.subtitle,
    description: book.description,
    isbn: book.isbn,
    language: book.language,
    pageCount: book.pageCount,
    priceCents: book.priceCents,
    // No Offer for a title this store does not sell — see `sellsDirect` in
    // `buildBookJsonLd`. The print editions below stay: they exist, they are
    // on Amazon, and saying so is accurate.
    sellsDirect: sellsHere,
    currency: book.currency,
    authors: book.authors,
    coverImageUrl,
    aggregateRating: aggregateRatingForJsonLd,
    // Live Amazon print editions only: a verified ASIN behind a real URL.
    printEditions: book.formats.flatMap((f) =>
      (f.format === "paperback" ||
        f.format === "hardcover" ||
        f.format === "large_print") &&
      f.fulfillment === "amazon" &&
      f.availability === "available" &&
      f.amazonUrl
        ? [{ format: f.format, url: f.amazonUrl, pageCount: f.pageCount }]
        : [],
    ),
  });

  return (
    <div className="light-page">
      <CinematicHeader active="books" />

      <main id="main-content">
        <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }} />
        <TrackEvent event="view_item" props={{ slug, priceCents: book.priceCents, currency: book.currency }} />
        <EarlyPicture src="/images/studio/wall/stone.webp" type="image/webp" />

        <OpenBook
          {...openBook(book)}
          title={book.title}
          words={
            <BookWords
              title={book.title}
              subtitle={book.subtitle}
              promise={words.promise}
              authors={book.authors}
              annotated={isAnnotated(book)}
              series={series && { name: series.room.heading, volume: series.number, href: `/books#${series.room.key}` }}
              kind={kind ?? null}
              rating={ratingAggregate}
            />
          }
        >
          <BookPrice
            slug={slug}
            title={book.title}
            editions={book.formats.length}
            soldHere={sellsHere ? { priceCents: book.priceCents, currency: book.currency, hasEpub: book.hasEpub } : null}
            amazon={primaryAmazonEdition(book.formats)}
            addToCart={addToCart}
          />
          {/* On a phone the sentence about the book follows the button; beside the title there is no room. */}
          {words.promise && <p className="mt-3 text-pretty text-[1.1875rem] leading-[1.45] min-[700px]:hidden">{words.promise}</p>}
          {/* The free-book campaign's strip, while there is one. Its own dress is dark. */}
          <div className="always-night max-w-[34rem]">
            <GiftStrip
              book={{
                slug,
                title: book.title,
                author: book.authors[0]?.name ?? null,
                description: book.description,
                priceCents: book.priceCents,
                deliverableFree: deliverableHere,
                currency: book.currency,
                coverSrc: coverSrc ?? null,
                pageCount: book.pageCount,
              }}
            />
          </div>
        </OpenBook>

        {/* The free companion comes first: whoever followed a link or a printed code to it has not decided to buy anything yet. */}
        {companion && <CompanionLine slug={companion.slug} label={companion.calloutLabel ?? "Sheets to print for this book, free and without signing up."} />}

        <Editions slug={slug} title={book.title} formats={book.formats} sellsDirectEbook={sellsHere} addToCart={addToCart}>
          {/* Only for a book we sell: a reader who can only go to Amazon need not hear what our library would have given them. */}
          {sellsHere && <BoughtHere title={book.title} pageCount={book.pageCount} hasEpub={book.hasEpub} companionSlug={companion?.slug ?? null} />}
        </Editions>

        <LookInside title={book.title} note={look.note} strip={look.strip} all={look.all} />
        {look.strip.length > 0 && <TrackEvent event="sample_read" onView props={{ slug }} />}

        <AboutBook
          paragraphs={paragraphs}
          highlights={bookHighlights(slug)}
          reader={words.reader}
          facts={[
            book.pageCount !== null && `${book.pageCount} pages`,
            LANGUAGES[book.language] ?? book.language,
            book.isbn && `ISBN ${book.isbn}`,
          ].filter((fact): fact is string => Boolean(fact))}
        />

        <AboutAuthors authors={authorProfiles} />

        <Reviews reviews={reviewItems} rating={ratingAggregate}>
          <ReviewForm slug={slug} bookId={book.id} />
        </Reviews>

        {beside && (
          <BookShelf room={beside}>
            <p className="mt-2">
              <Link href={`/books#${beside.shelf}`} className={`inline-flex min-h-11 items-center !underline ${LINK}`}>
                See the whole shelf
              </Link>
            </p>
          </BookShelf>
        )}
      </main>

      <HomeFooter />
    </div>
  );
}
