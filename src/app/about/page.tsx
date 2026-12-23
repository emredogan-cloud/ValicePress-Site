import type { Metadata } from "next";
import Link from "next/link";

import styles from "@/components/about/about.module.css";
import { PressFilm } from "@/components/about/press-film";
import { RoseWindow } from "@/components/about/rose-window";
import { LINK } from "@/components/book-detail/look";
import { BookShelf } from "@/components/books/wall/book-wall";
import { Topics } from "@/components/contact/topics";
import { CinematicHeader } from "@/components/home/cinematic-header";
import { HomeFooter } from "@/components/home/home-footer";
import { EarlyPicture } from "@/components/media/early-picture";
import { IntentLink } from "@/components/navigation/intent-link";
import { BOOK_RULES } from "@/lib/about-copy";
import { bookRooms } from "@/lib/book-wall";
import { readBookWall } from "@/lib/book-wall-data";
import { getAuthorPageBySlug } from "@/lib/db/queries/catalog";
import { buildPageMetadata } from "@/lib/metadata";
import { STUDIO_CAD_LINE } from "@/lib/studio";

/**
 * /about: what we make, how, and how to write to us.
 *
 * The first screen shows it instead of telling: a piece of ours in a window of the wall,
 * under the drawing it was made from, which the visitor rolls back by hand (`RoseWindow`).
 * After it three books that show our three rules, how an object is made, who we are, and
 * the address. The words about a book are its own (`BOOK_RULES`, tested against the
 * catalogue), the founder's biography is printed as it is stored.
 */
export const revalidate = 3600;

export const metadata: Metadata = buildPageMetadata({
  title: "About",
  description:
    "Two small workshops under one name: Valice Press makes books, Valice Studio draws Gothic things for 3D printers. How both work, and who runs them.",
  path: "/about",
  ogTitle: "Books, and things for the rooms you read them in",
  ogDescription: "Two small workshops under one name: a press for books, and a studio that draws Gothic things for 3D printers.",
  image: { url: "/images/about/share.jpg", width: 1200, height: 630, alt: "A round stone window with a stained-glass style piece in it, half covered by its own drawing on tracing paper. 3D render.", type: "image/jpeg" },
});

const SECTION = "grid scroll-mt-20 gap-x-16 gap-y-5 px-[var(--gutter)] pt-[clamp(2.8rem,5vw,5rem)] lg:grid-cols-[1fr_1.6fr]";
const HEADING = "font-serif text-[clamp(1.8rem,3vw,3rem)] font-[560] leading-[1.1] tracking-[-0.018em]";
const WORDS = "grid max-w-[68ch] gap-4 text-[1.125rem] leading-[1.55] text-fg-mid";
const STRONG = `${LINK} font-bold text-ink`;

export default async function AboutPage() {
  const [{ books, collections, count }, founder] = await Promise.all([readBookWall(), getAuthorPageBySlug("emre-dogan")]);
  const onTheWall = new Map(bookRooms(books, collections).flatMap((room) => room.books.map((book) => [book.item.slug, book] as const)));
  const shown = BOOK_RULES.flatMap(({ slug, line }) => {
    const book = onTheWall.get(slug);
    return book ? [{ ...book, name: book.item.title.split(":")[0]!, line, number: null }] : [];
  });
  const soldHere = books.filter((book) => book.item.buyableHere).length;
  // The first two paragraphs of the founder's approved biography, as stored.
  const biography = (founder?.bio ?? "")
    .split(/\n{2,}/)
    .map((paragraph) => paragraph.trim())
    .filter(Boolean)
    .slice(0, 2);

  return (
    <div className="light-page">
      <CinematicHeader active="about" />

      <main id="main-content">
        <EarlyPicture src="/images/studio/wall/stone.webp" type="image/webp" />
        <section aria-labelledby="about-title" className={styles.hero}>
          <div className={styles.words}>
            <h1 id="about-title">Books, and things for the rooms you read them in</h1>
            <p>
              Valice is two small workshops under one name. Valice Press makes books. Valice Studio draws Gothic things for 3D printers, and shirts. One
              person, Emre Doğan, runs both.
            </p>
          </div>
          <figure className={styles.figure}>
            <RoseWindow />
            <figcaption>
              The Rose Window from the{" "}
              <IntentLink href="/studio/cathedral-suncatchers" className={LINK}>
                Cathedral Suncatchers
              </IntentLink>
              , under its own drawing. Roll the paper back to see all of it. The window is a 3D render.
            </figcaption>
          </figure>
        </section>

        {shown.length > 0 && (
          <BookShelf
            room={{
              key: "how-a-book",
              heading: "How we make a book",
              text: "We name our sources, put the evidence on the page, and mark where an old author ends and we begin. Three books that show it.",
              books: shown,
            }}
          >
            <p>
              <Link href="/books" className={`inline-flex min-h-11 items-center !underline ${LINK}`}>
                {count > 0 ? `See all ${count} books` : "See all books"}
              </Link>
            </p>
          </BookShelf>
        )}

        <section aria-labelledby="object-heading" className={SECTION}>
          <h2 id="object-heading" className={HEADING}>
            How we make an object
          </h2>
          <div className={WORDS}>
            <p>
              It starts as geometry, like the drawing above: circles, axes and measures, written in code. {STUDIO_CAD_LINE} What you download is that geometry,
              not a scan.
            </p>
            <p>
              Before a file goes on sale it goes through a slicer, the program that tells a printer where to move. That shows a printer can follow it. It is not a
              test print, and we do not call it one.
            </p>
            <p>
              The pictures are drawn from the same files, or say that they are mockups. None of them is a photograph. On a design’s page you can turn it round and{" "}
              <IntentLink href="/studio/cathedral-suncatchers" className={STRONG}>
                pull it apart, layer by layer
              </IntentLink>
              .
            </p>
          </div>
        </section>

        <section aria-labelledby="founder-heading" className={SECTION}>
          <h2 id="founder-heading" className={HEADING}>
            Emre Doğan
          </h2>
          <div className={WORDS}>
            {biography.map((paragraph) => (
              <p key={paragraph.slice(0, 40)}>{paragraph}</p>
            ))}
            <p>
              Valice Press is run by Emre Doğan as a sole proprietor.{" "}
              <Link href="/authors/emre-dogan" className={STRONG}>
                Books by Emre Doğan
              </Link>
            </p>
            <div className="mt-2">
              <PressFilm />
            </div>
          </div>
        </section>

        <section aria-labelledby="buying-heading" className={SECTION}>
          <h2 id="buying-heading" className={HEADING}>
            How we sell
          </h2>
          <div className={WORDS}>
            <p>
              Paper and Kindle editions are sold by Amazon; every book’s page leads to them.
              {soldHere > 0 && ` ${soldHere} titles are also sold here, as PDFs without a device lock.`} Print files are on Etsy, Cults3D, Gumroad and Thangs.
              All of it is on one page:{" "}
              <Link href="/where-to-buy" className={STRONG}>
                where to buy
              </Link>
              .
            </p>
            <p>We don’t follow you across the web, and we never sell your data.</p>
          </div>
        </section>

        <section aria-labelledby="write-heading" className="scroll-mt-20 px-[var(--gutter)] pb-[clamp(3rem,6vw,6rem)] pt-[clamp(3.2rem,6vw,6.4rem)]">
          <h2 id="write-heading" className={`${HEADING} mb-[clamp(1rem,2vw,1.6rem)]`}>
            Write to us
          </h2>
          <Topics level="h3" />
        </section>
      </main>

      <HomeFooter />
    </div>
  );
}
