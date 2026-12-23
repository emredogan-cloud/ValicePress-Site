/**
 * The two questions one can ask the bookshelves besides the kind of book, kept in the
 * address so that a filtered wall can be shared: `fmt`, what a book is sold as, and `q`,
 * words of its title, its author or its series.
 */
import type { CatalogItem } from "@/components/catalog/catalog-item";
import type { FormatKey } from "@/lib/format-badges";

export type FormatChoice = "ebook" | "paperback" | "hardcover" | "large-print";

export interface BookFilter {
  format: FormatChoice | null;
  words: string;
}

export const NO_FILTER: BookFilter = { format: null, words: "" };

/** Each choice, its name, and what it covers in the books' own records. */
export const FORMAT_CHOICES: readonly { key: FormatChoice; label: string; covers: readonly FormatKey[] }[] = [
  { key: "ebook", label: "Ebook", covers: ["Digital", "PDF", "EPUB", "Kindle"] },
  { key: "paperback", label: "Paperback", covers: ["Paperback"] },
  { key: "hardcover", label: "Hardcover", covers: ["Hardcover"] },
  { key: "large-print", label: "Large print", covers: ["Large Print"] },
];

/**
 * What an address asks for. The old catalogue wrote its own names (`fmt=PDF,EPUB`), and
 * links with them are still about; the first name that is known counts.
 */
export function readFilter(params: URLSearchParams): BookFilter {
  const asked = (params.get("fmt") ?? "").split(",").map((name) => name.trim().toLowerCase());
  const format = asked.flatMap((name) => FORMAT_CHOICES.filter((c) => c.key === name || c.covers.some((key) => key.toLowerCase() === name)))[0];
  return { format: format?.key ?? null, words: (params.get("q") ?? "").slice(0, 80) };
}

/** The query of an address for a filter, "" for none. */
export function writeFilter({ format, words }: BookFilter): string {
  const params = new URLSearchParams();
  if (format) params.set("fmt", format);
  if (words.trim()) params.set("q", words.trim());
  return params.toString();
}

/** Lower case, and without the marks that a reader leaves out: "Doğan" is found by "dogan". */
const plain = (text: string) =>
  text
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/\u0131/g, "i");

/** Does a book pass? `room`: the name of the shelf it stands on, so a series is found by its name. */
export function passes(book: Pick<CatalogItem, "title" | "subtitle" | "author" | "formats">, room: string, { format, words }: BookFilter): boolean {
  const covers = FORMAT_CHOICES.find((c) => c.key === format)?.covers;
  if (covers && !book.formats.some((key) => covers.includes(key))) return false;
  const text = plain([book.title, book.subtitle, book.author, room].filter(Boolean).join(" "));
  return plain(words)
    .split(/\s+/)
    .every((word) => text.includes(word));
}
