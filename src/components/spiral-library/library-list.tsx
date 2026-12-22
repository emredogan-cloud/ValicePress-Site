"use client";

import type { FocusEvent, KeyboardEvent, MouseEvent } from "react";

import type { LibraryBook, LibraryShelf } from "./library-shelves";

/**
 * The library as HTML: every shelf a heading, every book a real link to its
 * page. It is in the server's HTML, so a crawler and a reader without
 * JavaScript get all of it.
 *
 * It stands beside the 3D scene, visually hidden, as the scene's keyboard and
 * screen-reader surface: Tab walks the books shelf by shelf, the focused book's
 * link shows as a caption at the foot of the stage, and the scene turns that
 * cover to the front and lights it. (The library in 2D — for a phone, a device
 * without WebGL, a reader saving data, or anyone who chose it — is the strips
 * of covers in `library-strips.tsx`.)
 *
 * A plain press opens Quick View; ⌘/Ctrl/Shift-click and middle-click open the
 * book's page, as on the catalogue's cards.
 */

/** What a book's link says after its title and author: where it can be bought. */
export function offerLine(book: LibraryBook): string {
  if (book.amazonEditions.length > 0) {
    return `On Amazon: ${book.amazonEditions.map((e) => e.label).join(", ")}`;
  }
  return book.item.buyableHere ? "Sold here as a DRM-free digital edition" : "See the book’s page for where to buy it";
}

/**
 * How a book was opened, in one vocabulary for both views: the 3D scene knows
 * the pointer's type from its events; a link's click says it too (a click is a
 * PointerEvent in current browsers), and a click with no pointer (`detail` 0)
 * came from the keyboard. "pointer" only where the browser does not say.
 */
export type OpenVia = "keyboard" | "mouse" | "touch" | "pen" | "pointer";

/** How a plain click on a book's link was made. */
export function clickVia(e: MouseEvent<HTMLAnchorElement>): OpenVia {
  if (e.detail === 0) return "keyboard";
  const type = (e.nativeEvent as Partial<PointerEvent>).pointerType;
  return type === "mouse" || type === "touch" || type === "pen" ? type : "pointer";
}

interface ListProps {
  shelves: readonly LibraryShelf[];
  /** Kept for the call sites' clarity: the index beside the scene is the only presentation. */
  presentation: "index";
  /** A book was chosen — by its copy's `key` (`LibraryBook.key`), not its slug: the New shelf's copies are their own. */
  onOpen: (key: string, via: OpenVia) => void;
  /** Index presentation: a book's link took or lost keyboard focus. */
  onFocusBook?: (shelf: number, book: number, slug: string, visible: boolean) => void;
  onBlurBook?: () => void;
}

function intercept(e: MouseEvent<HTMLAnchorElement>, slug: string, onOpen: ListProps["onOpen"]) {
  if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
  e.preventDefault();
  onOpen(slug, clickVia(e));
}

/** ← and → move along the shelf, as they would across a row of books. */
function arrows(e: KeyboardEvent<HTMLAnchorElement>) {
  if (e.key !== "ArrowRight" && e.key !== "ArrowLeft") return;
  const li = e.currentTarget.closest("li");
  const next = e.key === "ArrowRight" ? li?.nextElementSibling : li?.previousElementSibling;
  const link = next?.querySelector("a");
  if (!link) return;
  e.preventDefault();
  link.focus();
}

export function LibraryList({ shelves, onOpen, onFocusBook, onBlurBook }: ListProps) {
  return (
    <div className="library-index">
      {shelves.map((shelf, i) => {
        const heading = `library-shelf-${shelf.category.slug}`;
        return (
          <div key={shelf.category.slug}>
            <h2 id={heading} className="sr-only">
              {shelf.category.name}, {shelf.books.length} {shelf.books.length === 1 ? "book" : "books"}
            </h2>
            <ul aria-labelledby={heading}>
              {shelf.books.map((b, j) => (
                <li key={b.key}>
                  <a
                    id={`library-book-${b.key}`}
                    href={`/books/${b.item.slug}`}
                    data-opens-in-place=""
                    onClick={(e) => intercept(e, b.key, onOpen)}
                    onKeyDown={arrows}
                    onFocus={(e: FocusEvent<HTMLAnchorElement>) =>
                      onFocusBook?.(i, j, b.key, e.currentTarget.matches(":focus-visible"))
                    }
                    onBlur={() => onBlurBook?.()}
                    className="absolute bottom-[5.5rem] left-1/2 z-30 flex max-w-[min(30rem,calc(100%-2rem))] -translate-x-1/2 flex-col items-center gap-0.5 rounded-2xl border border-[rgba(201,162,92,0.5)] bg-[rgba(16,15,13,0.94)] px-5 py-2.5 text-center [clip-path:inset(50%)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--lib-gold)] focus-visible:[clip-path:none]"
                  >
                    <span className="font-serif text-[16px] leading-snug text-[var(--lib-gold)]">{b.item.title}</span>
                    <span className="text-[12px] text-fg-mid">
                      by {b.item.author}
                      <span className="sr-only">. {offerLine(b)}. </span>
                    </span>
                    <span aria-hidden className="text-[11px] text-fg-soft">
                      Enter for details · ← → along the shelf
                    </span>
                  </a>
                </li>
              ))}
            </ul>
          </div>
        );
      })}
    </div>
  );
}
