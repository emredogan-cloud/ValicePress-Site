"use client";

import Link from "next/link";
import { useEffect, useRef } from "react";

import type { ShelfCategory, ShelfKind } from "./library-shelves";

/**
 * The shelves, by name: the readable, operable copy of the gold lettering on the bands. A
 * column beside the tower on a wide screen, a row that scrolls sideways on a phone.
 *
 * A shelf is an in-page link (`#shelf-<slug>`), so a reader can share where they are; the
 * island turns the jump into a scroll to that shelf's stop. In the column the shelves are
 * grouped as the tower stacks them: New, then the series, then the subjects. A cross-shelf
 * collection (Young Explorers: every one of its books stands on another shelf) is not a
 * shelf, so it is a toggle that picks its books out wherever they stand, with a link to
 * its own page.
 */
export interface RailShelf {
  category: ShelfCategory;
  count: number;
  /** Which group the shelf heads in the column: a series, or a subject. */
  kind?: ShelfKind;
}

/** The column's group headings, by the kind of shelf that starts a group. The New shelf names itself. */
const GROUP_LABEL: Partial<Record<ShelfKind, string>> = { series: "Series", collection: "Subjects" };

export interface RailCollection {
  category: ShelfCategory;
  count: number;
}

const COLUMN = "flex min-h-9 w-full items-baseline gap-3 rounded-[2px_2px_10px_2px] px-3 py-1.5 text-left text-[1rem] leading-tight transition-colors";
const CHIP = "flex min-h-11 items-center gap-2 whitespace-nowrap rounded-[2px_2px_12px_2px] px-4 text-[1rem] transition-colors";
const CURRENT = "bg-ink font-bold text-on-ink";
const RESTING_CHIP = "bg-[rgb(5_24_28/0.62)] text-[rgb(247_239_221)] hover:bg-[rgb(5_24_28/0.9)]";

export function CollectionRail({
  shelves,
  collections,
  active,
  highlight,
  onShelf,
  onHighlight,
  collectionsAs = "toggles",
  layout,
}: {
  shelves: readonly RailShelf[];
  collections: readonly RailCollection[];
  /** Index of the shelf in front, or null when none is (on the way there, and in the 2D view). */
  active: number | null;
  highlight: string | null;
  onShelf: (index: number) => void;
  onHighlight: (slug: string | null) => void;
  /** Toggles pick a collection's books out in the scene; with no scene (the list), they are links to its page. */
  collectionsAs?: "toggles" | "links";
  layout: "column" | "chips";
}) {
  const column = layout === "column";
  const nav = useRef<HTMLElement>(null);

  // A row of chips wider than the phone, or a column taller than a short window, keeps the shelf in front in view.
  useEffect(() => {
    const row = nav.current;
    if (!row || active === null) return;
    const chip = row.querySelector<HTMLElement>("[aria-current]");
    if (!chip) return;
    if (column) {
      if (row.scrollHeight <= row.clientHeight) return;
      const top = chip.offsetTop - (row.clientHeight - chip.offsetHeight) / 2;
      row.scrollTo({ top: Math.max(0, top), behavior: "smooth" });
      return;
    }
    const left = chip.offsetLeft - (row.clientWidth - chip.offsetWidth) / 2;
    row.scrollTo({ left: Math.max(0, left), behavior: "smooth" });
  }, [active, column]);

  const count = (n: number) => <span className="tabular-nums opacity-75">{n}</span>;

  return (
    <nav
      ref={nav}
      aria-label="Shelves"
      className={
        column
          ? // Scrolls within itself if a short window cannot hold every shelf; `relative` clips its hidden text.
            "pointer-events-auto relative -ml-3 max-h-[calc(100svh-7.5rem)] w-[17rem] overflow-y-auto overscroll-contain [scrollbar-width:thin]"
          : // `relative`: the row clips its chips' visually hidden text (absolute), which could otherwise widen the page.
            "pointer-events-auto relative w-full min-w-0 overflow-x-auto overscroll-x-contain [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
      }
    >
      <ul className={column ? "flex flex-col" : "flex w-max gap-2 px-[var(--gutter)]"}>
        {shelves.map(({ category, count: books, kind }, i) => {
          const current = active === i;
          const label = column && kind && kind !== shelves[i - 1]?.kind ? GROUP_LABEL[kind] : undefined;
          return (
            <li key={category.slug}>
              {label ? (
                // A visual grouping: the shelves' own names say what they are to a screen reader.
                <span aria-hidden className={`block px-3 pb-1 font-serif text-[1.25rem] font-semibold ${i > 0 ? "mt-4" : ""}`}>
                  {label}
                </span>
              ) : null}
              <a
                href={`#shelf-${category.slug}`}
                aria-current={current ? "location" : undefined}
                onClick={(e) => {
                  if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) return;
                  e.preventDefault();
                  onShelf(i);
                }}
                className={column ? `${COLUMN} ${current ? CURRENT : "hover:bg-white/12"}` : `${CHIP} ${current ? CURRENT : RESTING_CHIP}`}
              >
                <span className={column ? "flex-1" : undefined}>{category.name}</span>
                {count(books)}
              </a>
            </li>
          );
        })}
        {collections.map(({ category, count: books }, i) => {
          const on = highlight === category.slug;
          if (collectionsAs === "links") {
            return (
              <li key={category.slug}>
                <Link href={`/categories/${category.slug}`} className={`${CHIP} ${RESTING_CHIP}`}>
                  {category.name}
                  {count(books)}
                </Link>
              </li>
            );
          }
          return (
            <li key={category.slug} className={column ? undefined : "flex items-center gap-2"}>
              {column && i === 0 ? (
                <span aria-hidden className="mt-4 block px-3 pb-1 font-serif text-[1.25rem] font-semibold">
                  Across the shelves
                </span>
              ) : null}
              <button
                type="button"
                aria-pressed={on}
                onClick={() => onHighlight(on ? null : category.slug)}
                className={column ? `${COLUMN} ${on ? CURRENT : "hover:bg-white/12"}` : `${CHIP} ${on ? CURRENT : RESTING_CHIP}`}
              >
                <span className={column ? "flex-1" : undefined}>
                  {category.name}
                  <span className="sr-only">, {books} books on other shelves</span>
                </span>
                <span aria-hidden>{count(books)}</span>
              </button>
              {on && (
                <Link
                  href={`/categories/${category.slug}`}
                  className={
                    column
                      ? "mt-1 inline-flex min-h-10 items-center px-3 underline decoration-1 underline-offset-[0.26em] hover:decoration-2"
                      : `${CHIP} ${RESTING_CHIP}`
                  }
                >
                  {column ? `See ${category.name} on one page` : "See them on one page"}
                </Link>
              )}
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
