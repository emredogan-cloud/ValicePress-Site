"use client";

import Link from "next/link";
import type { CSSProperties, MouseEvent } from "react";

import { GiftBox } from "@/components/campaign/gift-box";
import type { CatalogItem } from "@/components/catalog/catalog-item";
import { CutPicture, sizesOf, type Cuts, type Lengths } from "@/components/studio/cut-picture";
import type { WallBook } from "@/lib/book-wall";

import styles from "./book-wall.module.css";

/** How much of a book's thickness is seen beside its cover, from where we stand. */
export const EDGE = 0.34;

/** A millimetre of the wall, as in book-wall.module.css. */
const MM: Lengths = [
  ["(min-width: 2100px)", "1.785px"],
  ["(min-width: 1200px)", "0.085vw"],
  ["(min-width: 520px)", "1.4px"],
  ["", "0.27vw"],
];

/** The page behind the cover, for the style sheet to fetch when the cover is lifted. */
function pageOf({ src, widths }: Cuts): string {
  const [small, large] = [widths[0]!, widths[widths.length - 1]!];
  return `image-set(url("${src}-${small}.avif") type("image/avif") 1x, url("${src}-${large}.avif") type("image/avif") 2x, url("${src}-${small}.webp") type("image/webp") 1x)`;
}

/**
 * A book on its shelf, as large as it is printed. Reach for it and the cover opens on a
 * page from inside; nothing of that page is fetched before.
 */
export function StandingBook({
  book,
  early,
  open = false,
  onOpen,
}: {
  book: WallBook;
  /** On the first screen. */
  early: boolean;
  /** Somebody has it in hand: its quick look is up. */
  open?: boolean;
  /** What a plain press does instead of following the link; without it the link is followed. */
  onOpen?: (event: MouseEvent, book: CatalogItem) => void;
}) {
  const { item, cover, page, number, name, line } = book;
  return (
    <li className={styles.thing} style={{ "--w": book.wide, "--h": book.high, "--edge": Math.round(book.thick * EDGE * 10) / 10 } as CSSProperties}>
      <Link href={`/books/${item.slug}`} prefetch={false} data-opens-in-place={onOpen && ""} data-open={open || undefined} onClick={onOpen && ((event) => onOpen(event, item))}>
        <div aria-hidden className={styles.book} style={page ? ({ "--page": pageOf(page) } as CSSProperties) : undefined}>
          <span className={styles.leaves} />
          {page && <span className={styles.page} />}
          <span className={styles.cover}>
            {cover ? (
              <CutPicture cuts={cover} sizes={sizesOf(MM, book.wide)} alt="" first={early} />
            ) : (
              <span className={styles.plain}>{item.title}</span>
            )}
          </span>
        </div>
        <div className={styles.front}>
          {number !== null && (
            <span className={styles.number}>
              <span className="sr-only">{`Book ${number}. `}</span>
              <span aria-hidden>{number}</span>
            </span>
          )}
          <h3>{name}</h3>
          <p>{line}</p>
        </div>
      </Link>
      <span className={styles.gift}>
        <GiftBox book={{ slug: item.slug, title: item.title, author: item.author, priceCents: item.priceCents, deliverableFree: item.deliverableFree, coverSrc: item.coverSrc ?? null }} />
      </span>
    </li>
  );
}
