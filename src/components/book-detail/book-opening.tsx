import Link from "next/link";
import type { ReactNode } from "react";

import { StarRating } from "@/components/book-detail/star-rating";
import type { AmazonEdition } from "@/lib/book-detail";
import { formatPrice } from "@/lib/format";

import { AmazonLink } from "./amazon-link";
import { LINK, MAIN_BUTTON, SECOND_BUTTON } from "./look";

/**
 * The words of a book's first screen, and what lies on the ledge beside the slider: the
 * price and the way to get it. The rules of the earlier page still hold:
 *
 *  - our own price is shown only when this site sells the book (`sold here`), Amazon's only
 *    beside the edition it is the price of;
 *  - a rating is shown only when there is a review;
 *  - the Amazon button goes to the edition's own address, and where there is no address
 *    there is no button.
 *
 * Server Components; the add-to-cart button is passed in.
 */

export function BookWords({
  title,
  subtitle,
  promise,
  authors,
  annotated,
  series,
  kind,
  rating,
}: {
  title: string;
  subtitle: string | null;
  /** The catalogue's one sentence about the book. */
  promise: string | null;
  authors: readonly { slug: string; name: string }[];
  /** An old book in our annotated edition: the person named here annotated it. */
  annotated: boolean;
  series: { name: string; volume: number | null; href: string } | null;
  kind: { slug: string; label: string } | null;
  rating: { count: number; average: number | null };
}) {
  return (
    <>
      <p className="flex flex-wrap gap-x-6 text-ink-mid">
        <Link href="/books" className={`inline-flex min-h-11 items-center ${LINK}`}>
          All books
        </Link>
        {kind && (
          <Link href={`/categories/${kind.slug}`} className={`inline-flex min-h-11 items-center ${LINK}`}>
            {kind.label}
          </Link>
        )}
      </p>
      <h1 id="book-title" className="max-w-[17ch] text-balance font-serif text-[clamp(2rem,4.1vw,3.9rem)] font-semibold leading-[1.03] tracking-[-0.022em]">
        {title}
      </h1>
      <p className="mt-2 text-[1.1875rem] leading-[1.4] md:mt-4">
        {annotated ? "Annotated by " : ""}
        {authors.map((a, i) => (
          <span key={a.slug}>
            <Link href={`/authors/${a.slug}`} className={`font-bold ${LINK}`}>
              {a.name}
            </Link>
            {i < authors.length - 1 ? ", " : ""}
          </span>
        ))}
        {series && (
          <span className="text-ink-mid">
            {authors.length > 0 ? ". " : ""}
            {series.volume === null ? "Beside " : `Book ${series.volume} of `}
            <Link href={series.href} className={LINK}>
              {series.name}
            </Link>
          </span>
        )}
      </p>
      {rating.count > 0 && rating.average !== null && (
        <p className="mt-3 flex items-center gap-2.5">
          <StarRating value={rating.average} />
          <a href="#reviews" className={LINK}>
            {rating.average.toFixed(1)} from {rating.count} {rating.count === 1 ? "review" : "reviews"}
          </a>
        </p>
      )}
      <div className="max-[700px]:hidden">
        {subtitle && <p className="mt-4 max-w-[46ch] text-pretty leading-[1.5] text-ink-mid">{subtitle}</p>}
        {promise && <p className="mt-4 max-w-[42ch] text-pretty text-[1.3125rem] leading-[1.42]">{promise}</p>}
      </div>
    </>
  );
}

export function BookPrice({
  slug,
  title,
  editions,
  soldHere,
  amazon,
  addToCart,
}: {
  slug: string;
  title: string;
  /** How many editions there are to choose from. */
  editions: number;
  /** What this site sells, when it does. */
  soldHere: { priceCents: number; currency: string; hasEpub: boolean } | null;
  amazon: AmazonEdition | null;
  addToCart: ReactNode;
}) {
  const more = editions > 1 && (
    <a href="#editions" className={`${SECOND_BUTTON} max-sm:!min-h-11 max-sm:!px-0 max-sm:underline max-sm:decoration-1 max-sm:underline-offset-[0.26em] max-sm:!shadow-none max-sm:hover:!bg-transparent`}>
      All {editions} editions
    </a>
  );
  return (
    <div className="grid gap-3">
      {soldHere ? (
        <Price of={formatPrice(soldHere.priceCents, soldHere.currency)}>{soldHere.hasEpub ? "PDF and EPUB" : "PDF"} to download here, without DRM</Price>
      ) : amazon ? (
        amazon.priceCents ? (
          <Price of={formatPrice(amazon.priceCents, amazon.currency)}>{amazon.label}, sold by Amazon</Price>
        ) : (
          <p className="text-[1.0625rem]">{amazon.label}, sold by Amazon</p>
        )
      ) : null}
      <div className="flex flex-wrap gap-x-2.5 gap-y-1">
        {soldHere ? (
          <div className="max-sm:w-full sm:min-w-[13rem]">{addToCart}</div>
        ) : amazon ? (
          <AmazonLink href={amazon.href} slug={slug} format={amazon.format} className={`${MAIN_BUTTON} max-sm:w-full`}>
            Buy on Amazon
            <span className="sr-only">{`: ${title}, ${amazon.label} (opens amazon.com in a new tab)`}</span>
          </AmazonLink>
        ) : (
          <a href="#editions" className={MAIN_BUTTON}>
            See the editions
          </a>
        )}
        {(soldHere || amazon) && more}
      </div>
    </div>
  );
}

function Price({ of, children }: { of: string; children: ReactNode }) {
  return (
    <p className="flex flex-wrap items-baseline gap-x-3 leading-tight">
      <span className="font-serif text-[1.875rem] font-semibold tabular-nums">{of}</span>
      <span>{children}</span>
    </p>
  );
}
