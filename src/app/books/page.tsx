import type { Metadata } from "next";
import Link from "next/link";

import { BookWall } from "@/components/books/wall/book-wall";
import { CampaignCountdown } from "@/components/campaign/campaign-countdown";
import { ShelfLinkForward } from "@/components/catalog/shelf-link-forward";
import { CinematicHeader } from "@/components/home/cinematic-header";
import { HomeFooter } from "@/components/home/home-footer";
import { EarlyPicture } from "@/components/media/early-picture";
import { bookKinds, bookRooms } from "@/lib/book-wall";
import { readBookWall } from "@/lib/book-wall-data";
import { buildPageMetadata } from "@/lib/metadata";

// ISR: read at build, and regenerated at most once an hour.
export const revalidate = 3600;

export const metadata: Metadata = buildPageMetadata({
  title: "Books: every series in reading order",
  description:
    "Romance, horror, myths, games, puzzles and classics from Valice Press. Every series in reading order, every book with a look inside and where it is sold.",
  path: "/books",
});

/**
 * /books: every published book, standing on the stone wall of the studio. A series has its
 * own shelf in reading order, every other book stands with its subject (`bookRooms`). The
 * kinds in the opening are pages of their own (/categories/<slug>, the same wall with one
 * kind on it); what a book is sold as and the words of a title are asked for in place and
 * kept in the address. /ebooks and /categories, which used to be pages, lead here.
 *
 * A shelf link from the time when the 3D library stood on this page (/books#shelf-romance)
 * goes on to /library.
 */
export default async function BooksPage() {
  const { books, collections, count } = await readBookWall();

  return (
    <div className="light-page">
      <ShelfLinkForward />
      <CinematicHeader active="books" />

      <main id="main-content">
        <EarlyPicture src="/images/studio/wall/stone.webp" type="image/webp" />
        <BookWall
          rooms={bookRooms(books, collections, { start: true })}
          kinds={bookKinds(collections)}
          title="Books, shelf by shelf"
          text={
            <p>
              {count > 0 && `${count} of them. `}A number on the ledge is a book’s place in its series. Reach for one and it opens. Or walk down the{" "}
              <Link href="/library">library tower</Link>.
            </p>
          }
        >
          <CampaignCountdown />
        </BookWall>

        <section aria-labelledby="sold-heading" className="grid gap-x-16 gap-y-6 px-[var(--gutter)] py-[clamp(3rem,6vw,6rem)] lg:grid-cols-[1fr_1.6fr]">
          <h2 id="sold-heading" className="font-serif text-[clamp(1.8rem,3vw,3rem)] font-[560] leading-[1.1] tracking-[-0.018em]">
            Where they are sold
          </h2>
          <div className="grid max-w-[68ch] gap-4 text-[1.125rem] leading-[1.55] text-fg-mid">
            <p>
              Some of our ebooks are sold here, as a watermarked PDF without a device lock, yours to download as often as you like. The rest are Kindle
              editions, bought and read on Amazon.
            </p>
            <p>Paperbacks, hardcovers and large print are printed and shipped by Amazon. Every book says which editions it has, and where each one is sold.</p>
          </div>
        </section>
      </main>

      <HomeFooter />
    </div>
  );
}
