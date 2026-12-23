import type { Metadata } from "next";
import Link from "next/link";

import { LINK, MAIN_BUTTON, SECOND_BUTTON } from "@/components/book-detail/look";
import { CinematicHeader } from "@/components/home/cinematic-header";
import { HomeFooter } from "@/components/home/home-footer";
import { FilesByShop, PrintedThings } from "@/components/where/shop-list";
import { listPublishedBooks } from "@/lib/db/queries/catalog";
import { buildPageMetadata } from "@/lib/metadata";
import { printedForYou, printFiles } from "@/lib/where-to-buy";

/**
 * /where-to-buy: every shop that sells something of ours, on one page. The print files
 * with each shop that has them, the things that come printed, the books, and the shirts,
 * which are not on sale.
 *
 * A click out is counted by product and shop (`StudioOutboundLink`), nothing about the
 * reader; the admin's data page adds them up. No prices here: they move, and the shop
 * shows them.
 */
export const revalidate = 3600;

const files = printFiles();
const printed = printedForYou();

export const metadata: Metadata = buildPageMetadata({
  title: "Where to buy",
  description:
    "Every shop for Valice, on one page: print files on Etsy, Cults3D, Gumroad and Thangs, posters and bags printed for you, and books on Amazon and here.",
  path: "/where-to-buy",
  image: { url: "/images/studio/share.jpg", width: 1200, height: 630, alt: "Vases, a footed bowl and photo frames on a stone ledge, 3D render", type: "image/jpeg" },
});

const SECTION = "scroll-mt-16 px-[var(--gutter)] pt-[clamp(2.8rem,5vw,5rem)]";
const HEADING = "font-serif text-[clamp(1.8rem,3vw,3rem)] font-[560] leading-[1.1] tracking-[-0.018em]";
const LEAD = "mt-3 max-w-[60ch] text-[1.125rem] leading-[1.5] text-fg-mid text-pretty";
const FIELD = "min-h-12 w-[min(100%,22rem)] rounded-[3px_3px_12px_3px] bg-panel/60 px-4 text-[1.0625rem] shadow-[inset_0_0_0_1px_rgb(var(--vp-ink)/0.42)]";

export default async function WhereToBuyPage() {
  const books = await listPublishedBooks();
  const here = books.filter((book) => book.buyableHere).length;

  return (
    <div className="light-page">
      <CinematicHeader />

      <main id="main-content" className="pb-[clamp(3rem,6vw,6rem)]">
        <div className="px-[var(--gutter)] pt-[clamp(1.8rem,3.4vw,3.6rem)]">
          <h1 className="font-serif text-[clamp(2.5rem,5.1vw,5.4rem)] font-[580] leading-[1.02] tracking-[-0.026em]">Where to buy</h1>
          <p className="mt-5 max-w-[52ch] text-[1.1875rem] leading-[1.46] text-pretty">
            Everything we make, and each shop that sells it. Pick the shop you already use: the price, the payment and the download are with them.
          </p>
          <nav aria-label="On this page" className="mt-3">
            <ul className="flex flex-wrap gap-x-6">
              {[
                ["files", "Files for your printer"],
                ["printed", "Printed for you"],
                ["books", "Books"],
                ["shirts", "Shirts"],
              ].map(([id, name]) => (
                <li key={id}>
                  <a href={`#${id}`} className={`inline-flex min-h-11 items-center !underline ${LINK}`}>
                    {name}
                  </a>
                </li>
              ))}
            </ul>
          </nav>
        </div>

        <section id="files" aria-labelledby="files-heading" className="scroll-mt-16 px-[var(--gutter)] pt-[clamp(1.6rem,3vw,2.8rem)]">
          <h2 id="files-heading" className={HEADING}>
            Files for your printer
          </h2>
          <div className="mt-4">
            <FilesByShop things={files} />
          </div>
          <p className="mt-5 text-[1.0625rem] leading-[1.5] text-fg-mid">
            Several sets in one download:{" "}
            <Link href="/studio#bundles" className={`${LINK} font-bold text-ink`}>
              the bundles
            </Link>
          </p>
        </section>

        <section id="printed" aria-labelledby="printed-heading" className={SECTION}>
          <h2 id="printed-heading" className={HEADING}>
            Printed for you, on Etsy
          </h2>
          <p className={LEAD}>Posters, bags, a journal and a mug, and two desk organizers. Each is made when you order it, and comes by post.</p>
          <div className="mt-6">
            <PrintedThings things={printed} />
          </div>
        </section>

        <section id="books" aria-labelledby="books-heading" className={SECTION}>
          <h2 id="books-heading" className={HEADING}>
            Books
          </h2>
          <p className={LEAD}>
            Paperbacks, hardcovers and Kindle editions are on Amazon, and each book’s page leads to the right one.
            {here > 0 && ` ${here} of our ${books.length} books are also sold here, as a PDF without a device lock.`}
          </p>
          <form action="/search" role="search" aria-label="Books" className="mt-5 flex flex-wrap items-center gap-3">
            <label htmlFor="book-words" className="sr-only">
              Title or author
            </label>
            <input id="book-words" type="search" name="q" required maxLength={80} placeholder="Title or author" autoComplete="off" className={FIELD} />
            <button type="submit" className={`${MAIN_BUTTON} cursor-pointer`}>
              Find the book
            </button>
            <Link href="/books" className={SECOND_BUTTON}>
              See every shelf
            </Link>
          </form>
        </section>

        <section id="shirts" aria-labelledby="shirts-heading" className={SECTION}>
          <h2 id="shirts-heading" className={HEADING}>
            Shirts
          </h2>
          <p className={LEAD}>
            They are not on sale yet.{" "}
            <Link href="/shirts" className={`${LINK} font-bold text-ink`}>
              See the drawings
            </Link>
          </p>
        </section>
      </main>

      <HomeFooter />
    </div>
  );
}
