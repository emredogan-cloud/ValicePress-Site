import Link from "next/link";
import type { ReactNode } from "react";

import type { BookFormat } from "@/lib/db/queries/catalog";
import { formatPrice } from "@/lib/format";

import { AmazonLink } from "./amazon-link";
import { HEADING, LINK, SECOND_BUTTON, SECTION, SMALL_HEADING } from "./look";

/**
 * The editions of a book, and how each one is bought.
 *
 * The rule this component exists to keep: **a print edition is never an add-to-cart.**
 * Amazon prints and ships only what is ordered on Amazon; it cannot send a book ordered
 * here. So `fulfillment === "amazon"` is a link out that says so, and
 * `fulfillment === "direct"` is the button this shop can honour.
 *
 * The second rule: no button without a place to go. An edition that is set but not on
 * Amazon yet has no address, and is named as forthcoming instead.
 */

const NAMES: Record<BookFormat["format"], string> = {
  ebook: "Ebook",
  paperback: "Paperback",
  hardcover: "Hardcover",
  large_print: "Large print",
};

/** A book sold here and on Kindle has two ebook rows; "Ebook" twice would not tell which is which. */
function nameOf(f: BookFormat): string {
  return f.format === "ebook" && f.fulfillment === "amazon" ? "Kindle" : NAMES[f.format];
}

/** What the reader gets. An ebook is described by who sells it: ours has no DRM, Amazon's is a Kindle file. */
function noteOf(f: BookFormat, sellsDirectEbook: boolean): string {
  if (f.format === "ebook") {
    if (f.fulfillment !== "direct") return "Kindle edition, sold by Amazon";
    return sellsDirectEbook ? "Watermarked PDF without DRM, yours to keep and to read on any device" : "Watermarked PDF without DRM, not on sale here at the moment";
  }
  return f.format === "large_print" ? "Larger type, printed and shipped by Amazon" : "Printed and shipped by Amazon";
}

function amazonHref(f: BookFormat): string | null {
  return f.amazonUrl ?? (f.amazonAsin ? `https://www.amazon.com/dp/${f.amazonAsin}` : null);
}

export function Editions({
  slug,
  title,
  formats,
  sellsDirectEbook,
  addToCart,
  children,
}: {
  slug: string;
  /** The book's title names each Amazon link for a screen reader. */
  title: string;
  formats: readonly BookFormat[];
  /** May this site take money for the ebook? If not the row stays and its price, which nobody would be charged, goes. */
  sellsDirectEbook: boolean;
  /** The button for the ebook sold here. */
  addToCart: ReactNode;
  /** Under the words on the left: what one gets when buying here. */
  children?: ReactNode;
}) {
  if (formats.length === 0) return null;
  const printed = formats.some((f) => f.fulfillment === "amazon" && f.format !== "ebook");

  return (
    <section id="editions" aria-labelledby="editions-heading" className={`${SECTION} grid gap-x-[clamp(2rem,6vw,7rem)] gap-y-8 lg:grid-cols-[minmax(0,0.72fr)_minmax(0,1fr)]`}>
      <div>
        <h2 id="editions-heading" className={HEADING}>
          Editions
        </h2>
        {printed && (
          <p className="mt-4 max-w-[52ch] leading-[1.55] text-ink-mid">
            Paper editions are printed and shipped by Amazon. We cannot send a printed book that is ordered here, so those buttons lead to Amazon.
          </p>
        )}
      </div>
      <ul className="border-b border-ink/25">
        {formats.map((f) => {
          const href = amazonHref(f);
          const buyable = f.availability === "available";
          const direct = f.fulfillment === "direct";
          return (
            <li key={`${f.format}-${f.fulfillment}`} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-6 gap-y-3 border-t border-ink/25 py-4 sm:grid-cols-[minmax(0,1fr)_5.5rem_13rem]">
              <div>
                <h3 className="font-serif text-[1.375rem] font-semibold leading-tight">{nameOf(f)}</h3>
                <p className="mt-0.5 text-pretty leading-[1.45] text-ink-mid">
                  {noteOf(f, sellsDirectEbook)}
                  {f.pageCount ? `, ${f.pageCount} pages`.replace(/ (?=pages)/, "\u00a0") : ""}
                </p>
              </div>
              <p className="text-right font-serif text-[1.375rem] font-semibold tabular-nums">{f.priceCents !== null && (!direct || sellsDirectEbook) ? formatPrice(f.priceCents, f.currency) : ""}</p>
              <div className="max-sm:col-span-full">
                {direct && buyable && sellsDirectEbook && addToCart}
                {!direct && buyable && href && (
                  <AmazonLink href={href} slug={slug} format={f.format} className={`${SECOND_BUTTON} w-full`}>
                    Buy on Amazon
                    {/* Every row says "Buy on Amazon"; a list of links says which edition each one is. */}
                    <span className="sr-only">{`: ${title}, ${nameOf(f)} edition (opens amazon.com in a new tab)`}</span>
                  </AmazonLink>
                )}
                {!buyable && <p className="text-ink-mid sm:text-right">Not yet available</p>}
              </div>
            </li>
          );
        })}
      </ul>
      {children}
    </section>
  );
}

/**
 * What a buyer gets here, said before they pay. Every line is something the shop does:
 * `hasEpub` is the column the delivery looks at, the companion a page that exists.
 */
export function BoughtHere({ title, pageCount, hasEpub, companionSlug }: { title: string; pageCount: number | null; hasEpub: boolean; companionSlug: string | null }) {
  const lines: [head: string, text: ReactNode][] = [
    hasEpub
      ? ["PDF and EPUB", `Both files: ${pageCount ? `the ${pageCount} pages as they are printed` : "the pages as they are printed"}, and an edition that flows on a phone or an e-reader.`]
      : ["A watermarked PDF", `${pageCount ? `All ${pageCount} pages` : "The pages"} as they are printed. A quiet line names the reader the copy was sold to, and that is all the protection there is.`],
    ["No DRM", "It opens in any reader, on every device you own. There is nothing to activate."],
    ["A library that stays", "The book stays in your account here. Lost the file, changed the laptop, four years later: download it again."],
    ["A reader in the browser", "It remembers the page you stopped at."],
    ["Fourteen days", "Your money back within 14 days, as long as the file has not been downloaded."],
  ];
  if (companionSlug) {
    lines.push([
      "Sheets to print",
      <>
        <Link href={`/companion/${companionSlug}`} className={LINK}>
          The free companion of {title}
        </Link>{" "}
        is there for everybody, with or without the book.
      </>,
    ]);
  }
  return (
    <div className="lg:col-span-full">
      <h3 className={SMALL_HEADING}>What you get when you buy it here</h3>
      <dl className="mt-5 grid gap-x-[clamp(1.5rem,4vw,4.5rem)] gap-y-5 md:grid-cols-2 xl:grid-cols-3">
        {lines.map(([head, text]) => (
          <div key={head} className="border-t border-ink/25 pt-3">
            <dt className="font-bold">{head}</dt>
            <dd className="mt-1 max-w-[52ch] leading-[1.55] text-ink-mid">{text}</dd>
          </div>
        ))}
      </dl>
    </div>
  );
}

/** One line for whoever comes for the free sheets: they are free with or without the book. */
export function CompanionLine({ slug, label }: { slug: string; label: string }) {
  return (
    <div className="bg-ground-deep/45 px-[var(--gutter)] py-5">
      <p className="text-[1.125rem] leading-[1.5]">
        {label}{" "}
        <Link href={`/companion/${slug}`} className={`font-bold ${LINK}`}>
          Open the free companion
        </Link>
      </p>
    </div>
  );
}
