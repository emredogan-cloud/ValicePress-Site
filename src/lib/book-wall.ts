/**
 * What stands on the stone shelves of /books and of a genre's own page.
 *
 * WHERE A BOOK STANDS is decided once, for the 3D library and for this wall alike
 * (`buildLibraryShelves`): a fiction series on its own shelf in reading order, every other
 * book with its subject. A book added to the catalogue finds its shelf by itself. This
 * module adds what only the wall needs: the words over a shelf, the "Start here" shelf,
 * and the size of each book.
 *
 * For Server Components: it reads the list of cut pictures. The wall itself
 * (`book-wall.tsx`) gets plain data.
 */
import type { CatalogItem } from "@/components/catalog/catalog-item";
import { buildLibraryShelves, type LibraryBook, type LibraryInput, type ShelfCategory } from "@/components/spiral-library/library-shelves";
import type { Cuts } from "@/components/studio/cut-picture";
import cutBooks from "@/content/book-cuts.json";
import { byline } from "@/lib/byline";
import { PINNED_BOOK_SLUGS } from "@/lib/pinned-books";

/** One book as it stands on the wall. Lengths are millimetres of the printed book. */
export interface WallBook {
  /** Without its pictures: the quick look fetches those by itself (`@/lib/book-look`). */
  item: CatalogItem;
  high: number;
  /** As wide as the cover is at that height. */
  wide: number;
  thick: number;
  /** Null when there is no picture of the cover. */
  cover: Cuts | null;
  /** The page from inside that shows when the cover is lifted. */
  page: Cuts | null;
  /** Its name on the ledge: on a series' own shelf without the series' name in front. */
  name: string;
  /** Under the name: who wrote it, or on "Start here" whom it is for. */
  line: string;
  /** Its place in the series, on that series' shelf only. */
  number: number | null;
}

export interface BookRoom {
  key: string;
  heading: string;
  text: string;
  books: readonly WallBook[];
}

/** A kind of book one can ask for: its own page, and its name in the row of kinds. */
export interface BookKind {
  slug: string;
  label: string;
}

interface CutBook {
  cover: Cuts;
  page?: Cuts;
  tall?: number;
}
const CUTS = cutBooks as Record<string, CutBook>;

/**
 * The first shelf: one book for each taste, always a beginning or a book that stands
 * alone. The titles every shelf of the shop leads with (`PINNED_BOOK_SLUGS`) come first
 * and in their own order; a later volume of a series is on that series' shelf, right below.
 */
export const START_HERE: readonly { slug: string; reason: string }[] = [
  { slug: "weather-permitting", reason: "For enemies who fall in love" },
  { slug: "the-sweetest-season", reason: "For one slow summer by a lake" },
  { slug: "the-great-book-of-world-games", reason: "For a table and two players" },
  { slug: "codex-bestiarium", reason: "For monsters, by what they do" },
  { slug: "black-ridge-the-living-mountain", reason: "For slow, cold dread" },
];

/** A book without a number that belongs beside a series: after its last volume. */
const BESIDE: Readonly<Record<string, string>> = { "field-notes-from-black-ridge": "Black Ridge Series" };

/** The words over a shelf, by the shelf's slug. Every fact in them is in the books' own records. */
const WORDS: Readonly<Record<string, { heading?: string; text: string }>> = {
  "series-bristlecone-emergency": { text: "Flight medics, fire crews and mountain rescue in the Colorado high country. A new couple in every book." },
  "series-the-larkspur-lake-novels": { heading: "Larkspur Lake", text: "One lakeside town and three Hales, each with a book of their own." },
  "series-tidemark": { text: "Five women, an old inn on the coast of Maine, and twelve months to open its doors again." },
  "series-breaking-protocol": { text: "Sapphic romance at work: a hospital, a courtroom, a cockpit, a campaign, a kitchen, a film set." },
  "series-black-ridge-series": { heading: "Black Ridge", text: "One story in four books, about a mountain above the town of Mercy. The field notes map what lives on it." },
  "myth-and-folklore": { heading: "Myths and folklore", text: "Creation stories, tricksters, fairies and werewolves, and where each of them comes from." },
  "games-and-play": { heading: "Games", text: "Rules and boards to play from tonight, and the classic studies of where games come from." },
  "puzzle-and-challenge": { heading: "Puzzles", text: "Enigmas, ciphers and problems worth an evening each." },
  "language-and-learning": { heading: "Languages", text: "Write Greek or Hangul by hand, or find the god inside an everyday word." },
  "classics-and-philosophy": { heading: "Philosophy", text: "The Stoics, set as books to read, with the translator and the edition named." },
  "young-explorers": { heading: "Ages 8 to 12", text: "Myths and puzzles made for readers of eight to twelve, and whoever reads along." },
  "supernatural-horror": { heading: "Horror", text: "Slow, cold and hard to switch off." },
};

/** The kinds in the order they are offered, with the short name each goes by. */
const KINDS: Readonly<Record<string, string>> = {
  romance: "Romance",
  "supernatural-horror": "Horror",
  "myth-and-folklore": "Myths and folklore",
  "games-and-play": "Games",
  "puzzle-and-challenge": "Puzzles",
  "language-and-learning": "Languages",
  "classics-and-philosophy": "Classics",
  "young-explorers": "Ages 8 to 12",
};

/** The kinds that have a book, in order; one added to the catalogue later comes last, under its own name. */
export function bookKinds(categories: readonly (ShelfCategory & { bookSlugs: readonly string[] })[]): BookKind[] {
  const order = Object.keys(KINDS);
  const place = (slug: string) => (order.includes(slug) ? order.indexOf(slug) : order.length);
  return categories
    .filter((c) => c.bookSlugs.length > 0)
    .map((c) => ({ slug: c.slug, label: KINDS[c.slug] ?? c.name }))
    .sort((a, b) => place(a.slug) - place(b.slug) || a.label.localeCompare(b.label));
}

/** What a kind is called on its own page. */
export function kindLabel(slug: string, name: string): string {
  return KINDS[slug] ?? name;
}

/** A 6 × 9 in book, for one whose size is not known. */
const TALL = 229;
/** A leaf of cream book paper is 0.127 mm, so a page is half of that. */
const PAGE_MM = 0.0635;

function standing(book: LibraryBook, room?: string): WallBook {
  const cut = CUTS[book.item.slug];
  const high = cut?.tall ?? TALL;
  const cover = cut?.cover ?? null;
  const ratio = cover ? cover.widths[cover.widths.length - 1]! / cover.height : 2 / 3;
  return {
    item: { ...book.item, panels: undefined },
    high,
    wide: Math.round(high * ratio),
    thick: Math.max(4, Math.round((book.item.pageCount ?? 200) * PAGE_MM * 10) / 10),
    cover,
    page: cut?.page ?? null,
    name: room && book.item.title.startsWith(`${room}: `) ? book.item.title.slice(room.length + 2) : book.item.title,
    line: byline(book.item),
    number: room ? (book.series?.volume ?? null) : null,
  };
}

/** The first of the shop's leading titles that a shelf holds, for the order of the series. */
function lead(books: readonly LibraryBook[]): number {
  const ranks = books.map((b) => PINNED_BOOK_SLUGS.indexOf(b.item.slug)).filter((rank) => rank >= 0);
  return ranks.length ? Math.min(...ranks) : PINNED_BOOK_SLUGS.length;
}

/**
 * The rooms of the wall, from top to bottom: "Start here" (on the page of all books), the
 * series, the subjects. A series that holds one of the shop's leading titles comes before
 * the others.
 */
export function bookRooms(books: readonly LibraryInput[], categories: readonly ShelfCategory[], { start = false }: { start?: boolean } = {}): BookRoom[] {
  const beside = books.map((b) => (BESIDE[b.item.slug] && !b.series ? { ...b, series: { name: BESIDE[b.item.slug]!, volume: null } } : b));
  const { shelves, unshelved } = buildLibraryShelves(beside, categories, undefined, { newShelfSize: 0 });

  const series = shelves.filter((s) => s.kind === "series").sort((a, b) => lead(a.books) - lead(b.books));
  const rooms: BookRoom[] = [...series, ...shelves.filter((s) => s.kind === "collection")].map((shelf) => {
    const { slug, name } = shelf.category;
    const heading = WORDS[slug]?.heading ?? name;
    return {
      key: slug,
      heading,
      text: WORDS[slug]?.text ?? "",
      books: shelf.books.map((b) => standing(b, shelf.kind === "series" ? heading : undefined)),
    };
  });
  if (unshelved.length) rooms.push({ key: "more", heading: "More books", text: "", books: unshelved.map((b) => standing(b)) });

  if (start) {
    const all = new Map(rooms.flatMap((room) => room.books.map((b) => [b.item.slug, b] as const)));
    const first = START_HERE.flatMap(({ slug, reason }) => {
      const book = all.get(slug);
      return book ? [{ ...book, name: book.item.title, line: reason, number: null }] : [];
    });
    if (first.length) rooms.unshift({ key: "start", heading: "Start here", text: "First books, and books that stand alone. One for each mood.", books: first });
  }
  return rooms;
}

/** How many books stand beside one that belongs to no series: a shelf with room left for the window's light. */
const BESIDE_IT = 4;

const roomOf = (slug: string, rooms: readonly BookRoom[]) => rooms.find((room) => room.key !== "start" && room.books.some((b) => b.item.slug === slug));

/** The room of a series a book belongs to, and its number there; null for a book by itself. */
export function seriesRoomOf(slug: string, rooms: readonly BookRoom[]): { room: BookRoom; number: number | null } | null {
  const room = roomOf(slug, rooms);
  return room?.key.startsWith("series-") ? { room, number: room.books.find((b) => b.item.slug === slug)!.number } : null;
}

/**
 * What stands beside a book, for the shelf on its own page: the rest of its series in
 * reading order. For a book by itself its neighbours on its own shelf, the ones most like
 * it first (`alike`: slugs in the order of `relatedBooks`), then others like it.
 * `shelf` is the place on /books where they all stand.
 */
export function besideBook(slug: string, rooms: readonly BookRoom[], alike: readonly string[]): (BookRoom & { shelf: string }) | null {
  const own = roomOf(slug, rooms);
  if (!own) return null;
  if (own.key.startsWith("series-")) {
    const books = own.books.filter((b) => b.item.slug !== slug);
    return books.length ? { key: "beside", heading: `More of ${own.heading}`, text: own.text, books, shelf: own.key } : null;
  }
  const all = new Map(rooms.flatMap((room) => room.books.map((b) => [b.item.slug, b] as const)));
  const near = new Set(own.books.map((b) => b.item.slug));
  const books = [...alike.filter((s) => near.has(s)), ...alike.filter((s) => !near.has(s))].filter((s) => s !== slug).flatMap((s) => all.get(s) ?? []);
  return books.length
    ? { key: "beside", heading: "Beside it on the shelf", text: "", books: books.slice(0, BESIDE_IT).map((b) => ({ ...b, name: b.item.title, number: null })), shelf: own.key }
    : null;
}
