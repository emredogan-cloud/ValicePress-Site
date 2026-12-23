// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

let query = "";
vi.mock("next/navigation", () => ({ useSearchParams: () => new URLSearchParams(query), useRouter: () => ({ push: () => {} }), usePathname: () => "/books" }));

import type { BookEdition } from "@/components/book-card";
import { toCatalogItems } from "@/components/catalog/catalog-item";
import type { BookRoom, WallBook } from "@/lib/book-wall";

import { passes, readFilter, writeFilter } from "./book-filter";
import { BookWall, shelve } from "./book-wall";

const edition = (format: BookEdition["format"], fulfillment: "direct" | "amazon" = "amazon"): BookEdition =>
  ({ format, fulfillment, availability: "available", priceCents: 1499, currency: "USD", amazonUrl: fulfillment === "amazon" ? "https://www.amazon.com/dp/B0TEST0001" : null }) as BookEdition;

function book(slug: string, title: string, over: Partial<WallBook> & { editions?: BookEdition[]; author?: string } = {}): WallBook {
  const { editions = [edition("paperback")], author = "Ann Author", ...rest } = over;
  const [item] = toCatalogItems([{ id: slug, slug, title, priceCents: 0, currency: "USD", authors: [{ name: author }], editions }]);
  return { item: item!, high: 229, wide: 152, thick: 14, cover: null, page: null, name: title, line: author, number: null, ...rest };
}

const first = book("first-light", "First Light", { number: 1, editions: [edition("ebook"), edition("paperback")] });
const second = book("second-wind", "Second Wind", { number: 2, author: "Emre Doğan", editions: [edition("hardcover")] });
const lone = book("lone-star", "Lone Star");
const rooms: BookRoom[] = [
  { key: "start", heading: "Start here", text: "One book.", books: [{ ...first, line: "For mornings", number: null }] },
  { key: "series-days", heading: "The Days", text: "A series.", books: [first, second] },
  { key: "games", heading: "Games", text: "Some games.", books: [lone] },
];
const wall = () => render(<BookWall rooms={rooms} kinds={[{ slug: "romance", label: "Romance" }]} title="Books" text={<p>Words</p>} />);
const standing = () => [...document.querySelectorAll<HTMLAnchorElement>("section a[data-opens-in-place]")].map((a) => a.getAttribute("href"));

beforeEach(() => {
  vi.stubGlobal("matchMedia", () => ({ matches: false, addEventListener: () => {}, removeEventListener: () => {} }));
  query = "";
  window.history.replaceState(null, "", "/books");
});
afterEach(cleanup);

describe("<BookWall>", () => {
  it("gives every book a real link to its page, and every kind of book one to its own", () => {
    wall();
    expect(standing()).toEqual(["/books/first-light", "/books/first-light", "/books/second-wind", "/books/lone-star"]);
    expect(screen.getByRole("link", { name: "Romance" }).getAttribute("href")).toBe("/categories/romance");
    expect(screen.getByRole("link", { name: "All books" }).getAttribute("aria-current")).toBe("page");
  });

  it("names a book on its series' shelf with its number", () => {
    wall();
    const shelf = screen.getByRole("region", { name: "The Days" });
    expect(within(shelf).getByRole("link", { name: /^Book 2\. ?Second Wind/ })).toBeTruthy();
  });

  it("shows no price on the wall", () => {
    const { container } = wall();
    expect(container.textContent).not.toMatch(/\$|14\.99/);
  });

  it("opens the quick look on a plain press, and leaves a press with a modifier to the browser", () => {
    wall();
    const link = screen.getByRole("link", { name: /Lone Star/ });
    // jsdom cannot follow a link; it only has to be left alone.
    link.addEventListener("click", (event) => event.preventDefault(), { once: true });
    fireEvent.click(link, { ctrlKey: true });
    expect(screen.queryByRole("dialog")).toBeNull();
    fireEvent.click(link);
    expect(screen.getByRole("dialog", { name: "Lone Star" })).toBeTruthy();
    expect(link.getAttribute("data-open")).toBe("true");
  });

  it("keeps the books of one format, without the first shelf's repeats, and says how many there are", () => {
    wall();
    fireEvent.change(screen.getByRole("combobox", { name: "Sold as" }), { target: { value: "hardcover" } });
    expect(standing()).toEqual(["/books/second-wind"]);
    expect(screen.getByRole("status").textContent).toBe("1 book");
  });

  it("offers only the formats that some book has", () => {
    wall();
    expect(within(screen.getByRole("combobox", { name: "Sold as" })).getAllByRole("option").map((o) => o.textContent)).toEqual(["Any format", "Ebook", "Paperback", "Hardcover"]);
  });

  it("writes what was asked into the address, once the typing has stopped", async () => {
    wall();
    fireEvent.change(screen.getByRole("searchbox", { name: "Title or author" }), { target: { value: "wind" } });
    expect(window.location.search).toBe("");
    await waitFor(() => expect(window.location.search).toBe("?q=wind"));
  });

  it("answers an address that asks for something, the old catalogue's included", () => {
    query = "fmt=PDF,EPUB&sort=newest";
    wall();
    expect(standing()).toEqual(["/books/first-light"]);
  });

  it("says so when nothing fits, and offers every book again", () => {
    wall();
    fireEvent.change(screen.getByRole("searchbox", { name: "Title or author" }), { target: { value: "zebra" } });
    expect(screen.getByText("No book on these shelves fits that.")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Show every book" }));
    expect(standing()).toHaveLength(4);
  });
});

describe("the filter", () => {
  it("finds a title, an author with or without the marks, and a series", () => {
    const by = (words: string) => rooms.slice(1).flatMap((room) => room.books.filter((b) => passes(b.item, room.heading, { format: null, words })).map((b) => b.item.slug));
    expect(by("dogan")).toEqual(["second-wind"]);
    expect(by("the days")).toEqual(["first-light", "second-wind"]);
    expect(by("days first")).toEqual(["first-light"]);
    expect(by("")).toHaveLength(3);
  });

  it("goes into an address and comes back", () => {
    expect(writeFilter({ format: "large-print", words: " a b " })).toBe("fmt=large-print&q=a+b");
    expect(readFilter(new URLSearchParams("fmt=large-print&q=a+b"))).toEqual({ format: "large-print", words: "a b" });
    expect(readFilter(new URLSearchParams("fmt=scroll&page=3"))).toEqual({ format: null, words: "" });
  });
});

describe("shelve", () => {
  const row = (n: number) => Array.from({ length: n }, (_, k) => ({ wide: 152, thick: 14, k }));

  it("puts as many books on a shelf as fit, fewer on the first, and keeps their order", () => {
    const shelves = shelve(row(14));
    expect(shelves.map((s) => s.length)).toEqual([5, 6, 3]);
    expect(shelves.flat().map((b) => b.k)).toEqual(row(14).map((b) => b.k));
  });

  it("does not leave one or two alone on the last", () => {
    expect(shelve(row(6)).map((s) => s.length)).toEqual([3, 3]);
    expect(shelve(row(12)).map((s) => s.length)).toEqual([5, 4, 3]);
  });
});
