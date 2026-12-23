"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Suspense, useCallback, useEffect, useMemo, useRef, useState, type CSSProperties, type MouseEvent, type ReactNode } from "react";

import type { CatalogItem } from "@/components/catalog/catalog-item";
import { QuickView } from "@/components/catalog/quick-view";
import { BOOK_LOOKS, type BookLooks } from "@/lib/book-look";
import type { BookKind, BookRoom, WallBook } from "@/lib/book-wall";
import { wantsLessData, whenQuiet } from "@/lib/when-quiet";

import { FORMAT_CHOICES, NO_FILTER, passes, readFilter, writeFilter, type BookFilter, type FormatChoice } from "./book-filter";
import styles from "./book-wall.module.css";
import { EDGE, StandingBook } from "./standing-book";

/** A shelf holds what fits between the page's margins; the first of a room leaves 212 mm for the words. */
const SHELF_MM = 1066;
const WORDS_MM = 212;
/** Between two books. `book-wall.module.css` has the same number. */
const GAP_MM = 16;

/** Books on shelves, from left to right, none left alone on the last one. */
export function shelve<B extends Pick<WallBook, "wide" | "thick">>(books: readonly B[]): B[][] {
  const width = (row: readonly B[]) => row.reduce((sum, b) => sum + b.wide + b.thick * EDGE + GAP_MM, -GAP_MM);
  const shelves: B[][] = [[]];
  for (const book of books) {
    const row = shelves[shelves.length - 1]!;
    if (row.length && width([...row, book]) > (shelves.length === 1 ? SHELF_MM - WORDS_MM : SHELF_MM)) shelves.push([book]);
    else row.push(book);
  }
  const last = shelves[shelves.length - 1]!;
  const before = shelves[shelves.length - 2];
  while (before && last.length < 3 && before.length > last.length + 1) last.unshift(before.pop()!);
  return shelves;
}

/**
 * The wall of /books, and of one kind of book at /categories/<slug>: rooms, each with as
 * many shelves as its books need, all at one scale. A book is a link to its page; a plain
 * press opens it here instead, in the quick look (`QuickView`), where its price is.
 *
 * Every book is in the HTML the server sends. What is asked for in the address (`?fmt=`,
 * `?q=`) is applied by a child that draws nothing, because reading the address makes the
 * nearest `<Suspense>` render in the browser only.
 */
export function BookWall({
  rooms,
  kinds,
  current,
  title,
  text,
  children,
}: {
  rooms: readonly BookRoom[];
  kinds: readonly BookKind[];
  /** The kind whose page this is; none on /books. */
  current?: string;
  title: string;
  text: ReactNode;
  /** Between the opening and the first shelf: the campaign's banner, while there is one. */
  children?: ReactNode;
}) {
  const [filter, setFilter] = useState<BookFilter>(NO_FILTER);
  const [opened, setOpened] = useState<CatalogItem | null>(null);

  /** The pictures of the quick look: asked for once the page has settled, at the latest with the first book opened. */
  const [looks, setLooks] = useState<BookLooks>();
  const asked = useRef(false);
  const fetchLooks = useCallback(() => {
    if (asked.current) return;
    asked.current = true;
    fetch(BOOK_LOOKS)
      .then((res) => (res.ok ? (res.json() as Promise<BookLooks>) : Promise.reject(new Error(`${res.status}`))))
      .then(setLooks)
      // Without them the look has the cover, the editions and the way to buy. The next book asks again.
      .catch(() => {
        asked.current = false;
      });
  }, []);
  useEffect(() => whenQuiet(() => !wantsLessData() && fetchLooks()), [fetchLooks]);

  /** The query the address holds, as far as we know. */
  const written = useRef("");
  const adopt = useCallback((query: string) => {
    if (query === written.current) return;
    written.current = query;
    setFilter(readFilter(new URLSearchParams(query)));
  }, []);
  useEffect(() => {
    const query = writeFilter(filter);
    if (query === writeFilter(readFilter(new URLSearchParams(written.current)))) return;
    const timer = setTimeout(() => {
      written.current = query;
      window.history.replaceState(null, "", query ? `?${query}` : window.location.pathname);
    }, 300);
    return () => clearTimeout(timer);
  }, [filter]);

  const asking = Boolean(filter.format || filter.words.trim());
  const shown = useMemo(
    () =>
      asking
        ? rooms
            // Its books stand on their own shelves too; nobody looks for a book twice.
            .filter((room) => room.key !== "start")
            .map((room) => ({ ...room, books: room.books.filter((b) => passes(b.item, room.heading, filter)) }))
            .filter((room) => room.books.length > 0)
        : rooms,
    [rooms, filter, asking],
  );
  const count = shown.reduce((sum, room) => sum + (room.key === "start" ? 0 : room.books.length), 0);
  const choices = FORMAT_CHOICES.filter((c) => rooms.some((room) => room.books.some((b) => b.item.formats.some((key) => c.covers.includes(key)))));

  const open = (event: MouseEvent, book: CatalogItem) => {
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || event.button !== 0) return;
    event.preventDefault();
    fetchLooks();
    setOpened(book);
  };

  return (
    <div className={styles.wall}>
      <Suspense fallback={null}>
        <AddressReader onQuery={adopt} />
      </Suspense>

      <div className={styles.opening}>
        <h1>{title}</h1>
        <div className={styles.say}>{text}</div>
        <nav aria-label="Kinds of book" className={styles.kinds}>
          <ul>
            <li>
              <Link href="/books" aria-current={current ? undefined : "page"}>
                All books
              </Link>
            </li>
            {kinds.map((kind) => (
              <li key={kind.slug}>
                <Link href={`/categories/${kind.slug}`} aria-current={kind.slug === current ? "page" : undefined}>
                  {kind.label}
                </Link>
              </li>
            ))}
          </ul>
        </nav>
        <form role="search" aria-label="These shelves" className={styles.ask} onSubmit={(event) => event.preventDefault()}>
          <label>
            <span className="sr-only">Sold as</span>
            <select value={filter.format ?? ""} onChange={(event) => setFilter({ ...filter, format: (event.target.value || null) as FormatChoice | null })}>
              <option value="">Any format</option>
              {choices.map((choice) => (
                <option key={choice.key} value={choice.key}>
                  {choice.label}
                </option>
              ))}
            </select>
          </label>
          <label>
            <span>Title or author</span>
            <input type="search" value={filter.words} maxLength={80} autoComplete="off" spellCheck={false} onChange={(event) => setFilter({ ...filter, words: event.target.value })} />
          </label>
          <p role="status" className={styles.count}>
            {asking ? `${count} ${count === 1 ? "book" : "books"}` : ""}
          </p>
        </form>
      </div>

      {children}

      {shown.map((room, r) => (
        <Room key={room.key} room={room} first={r === 0 && !asking} opened={opened?.slug} onOpen={open} />
      ))}

      {shown.length === 0 && (
        <div className={styles.none}>
          <p>{rooms.length ? "No book on these shelves fits that." : "The shelves could not be set out just now."}</p>
          {asking && (
            <button type="button" onClick={() => setFilter(NO_FILTER)}>
              Show every book
            </button>
          )}
        </div>
      )}

      <QuickView key={opened?.slug ?? "closed"} book={opened} look={opened ? looks?.[opened.slug] : undefined} onClose={() => setOpened(null)} />
    </div>
  );
}

/** One room of the wall by itself, on a book's own page: every book leads to its page. */
export function BookShelf({ room, children }: { room: BookRoom; children?: ReactNode }) {
  return (
    <div className={`on-stone text-ink ${styles.wall}`}>
      <Room room={room} first={false}>
        {children}
      </Room>
    </div>
  );
}

function AddressReader({ onQuery }: { onQuery: (query: string) => void }) {
  const query = useSearchParams()?.toString() ?? "";
  useEffect(() => onQuery(query), [query, onQuery]);
  return null;
}

/** Which of the home page's windows throws its light on a room, in turn. */
const GLASS = ["books", "objects", "shirts"] as const;

function Room({
  room,
  first,
  opened,
  onOpen,
  children,
}: {
  room: BookRoom;
  first: boolean;
  opened?: string;
  onOpen?: (event: MouseEvent, book: CatalogItem) => void;
  /** Under the words of the room. */
  children?: ReactNode;
}) {
  const shelves = shelve(room.books);
  const glass = GLASS[[...room.key].reduce((sum, letter) => sum + letter.charCodeAt(0), 0) % GLASS.length]!;
  return (
    <section id={room.key} className={styles.room} aria-labelledby={`${room.key}-heading`}>
      <div className={styles.heading}>
        <h2 id={`${room.key}-heading`}>{room.heading}</h2>
        {room.text && <p>{room.text}</p>}
        {children}
      </div>
      {shelves.map((books, s) => (
        <div key={books[0]!.item.slug} className={styles.shelf} data-first={s === 0 || undefined}>
          <span className={styles.ledge} aria-hidden />
          <ul className={styles.books}>
            {books.map((book, k) => (
              <StandingBook key={book.item.slug} book={book} early={first && s === 0 && k === 0} open={opened === book.item.slug} onOpen={onOpen} />
            ))}
          </ul>
          {s === shelves.length - 1 && (
            <span className={styles.beam} aria-hidden>
              <span style={{ backgroundImage: `url(/images/home/ledge/${glass}-window-s.webp)` } as CSSProperties} />
            </span>
          )}
        </div>
      ))}
    </section>
  );
}
