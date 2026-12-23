"use client";

import type { Ref } from "react";

import { offerLine } from "./library-list";
import type { LibraryBook } from "./library-shelves";

/**
 * The card beside a cover the pointer rests on: what the book is, and where it
 * can be bought. It informs and nothing more — no link, no button, no
 * navigation; clicking the cover is what opens Quick View.
 *
 * `aria-hidden`: every word on it is in the book's link in the library list.
 * The scene places it beside the cover's box on screen (`onHoverRect` in the
 * island), writing the position straight to the element because it changes
 * with every frame the camera moves.
 */
export function HoverCard({ book, ref }: { book: LibraryBook | null; ref: Ref<HTMLDivElement> }) {
  return (
    <div
      ref={ref}
      aria-hidden
      className="pointer-events-none invisible absolute left-0 top-0 z-20 w-[19rem] rounded-[3px_3px_16px_3px] bg-[rgb(5_24_28/0.94)] p-5 text-[rgb(247_239_221)] shadow-[0_18px_50px_rgb(0_0_0/0.5)]"
    >
      {book ? (
        <>
          <p className="font-serif text-[1.3125rem] font-semibold leading-snug">{book.item.title}</p>
          <p className="mt-1">{book.item.author}</p>
          {book.item.subtitle ? <p className="mt-3 line-clamp-3 leading-normal">{book.item.subtitle}</p> : null}
          <p className="mt-3 font-bold">{offerLine(book)}</p>
        </>
      ) : null}
    </div>
  );
}
