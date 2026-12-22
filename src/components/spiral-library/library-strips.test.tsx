import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";

import { toCatalogItems } from "@/components/catalog/catalog-item";

import { buildLibraryShelves } from "./library-shelves";
import { LibraryStrips, stripCoverLoader } from "./library-strips";

vi.mock("next/image", () => ({
  // eslint-disable-next-line @next/next/no-img-element -- a stand-in for next/image in jsdom
  default: ({ src, alt }: { src: string; alt: string }) => <img src={src} alt={alt} />,
}));

const items = toCatalogItems(
  ["one", "two", "three", "four"].map((n) => ({
    id: n,
    slug: `book-${n}`,
    title: `Book ${n}`,
    priceCents: 0,
    currency: "USD",
    authors: [],
    coverSrc: `/images/covers/book-${n}.webp`,
  })),
);
const library = buildLibraryShelves(
  [
    { item: items[0], categorySlugs: ["romance"] },
    { item: items[1], categorySlugs: ["romance"] },
    { item: items[2], categorySlugs: ["romance"] },
    { item: items[3], categorySlugs: ["games-and-play"] },
  ],
  [
    { slug: "romance", name: "Romance" },
    { slug: "games-and-play", name: "Games & Play" },
  ],
);

beforeAll(() => {
  globalThis.ResizeObserver ??= class {
    observe() {}
    unobserve() {}
    disconnect() {}
  } as unknown as typeof ResizeObserver;
  window.matchMedia ??= ((query: string) => ({
    matches: false,
    media: query,
    addEventListener: () => {},
    removeEventListener: () => {},
  })) as unknown as typeof window.matchMedia;
});
afterEach(cleanup);

describe("LibraryStrips — the library in 2D", () => {
  it("is a section per shelf, named by its heading, holding a list of real links to the books' pages", () => {
    render(<LibraryStrips shelves={library.shelves} onOpen={() => {}} />);
    for (const shelf of library.shelves) {
      const section = screen.getByRole("region", { name: new RegExp(`^${shelf.category.name}`) });
      expect(section.id).toBe(`shelf-${shelf.category.slug}`);
      const list = within(section).getByRole("list", { name: new RegExp(`^${shelf.category.name}`) });
      const links = within(list).getAllByRole("link");
      expect(links.map((a) => a.getAttribute("href"))).toEqual(shelf.books.map((b) => `/books/${b.item.slug}`));
      // A cover is decoration: the link is named by the title, the author and where to buy it.
      const covers = [...list.querySelectorAll("img")];
      expect(covers).toHaveLength(shelf.books.length);
      expect(covers.every((img) => img.getAttribute("alt") === "")).toBe(true);
    }
    expect(screen.getByRole("heading", { level: 2, name: /^Romance/ }).textContent).toContain("3 books");
    expect(screen.getByRole("heading", { level: 2, name: /^Games & Play/ }).textContent).toContain("1 book");
  });

  it("snaps covers to the strip's edge as it scrolls sideways", () => {
    const { container } = render(<LibraryStrips shelves={library.shelves} onOpen={() => {}} />);
    const list = container.querySelector("#shelf-romance ul") as HTMLElement;
    expect(list.className).toContain("overflow-x-auto");
    // The strip is the containing block of the links' visually hidden text, so it clips it (a phone's page stays its width).
    expect(list.className.split(" ")).toContain("relative");
    expect(list.className).toContain("snap-x");
    expect(list.className).toContain("snap-mandatory");
    expect([...list.querySelectorAll("li")].every((li) => li.className.includes("snap-start"))).toBe(true);
  });

  it("opens Quick View on a plain press, and leaves a modified click to the browser", () => {
    const onOpen = vi.fn();
    render(<LibraryStrips shelves={library.shelves} onOpen={onOpen} />);
    const link = screen.getAllByRole("link")[0];
    fireEvent.click(link, { button: 0, detail: 1 });
    expect(onOpen).toHaveBeenLastCalledWith("book-one", "pointer"); // jsdom's click names no pointer
    const touch = Object.assign(new MouseEvent("click", { bubbles: true, cancelable: true, button: 0, detail: 1 }), { pointerType: "touch" });
    fireEvent(link, touch);
    expect(onOpen).toHaveBeenLastCalledWith("book-one", "touch"); // as the 3D scene names a finger
    fireEvent.click(link, { button: 0, detail: 0 });
    expect(onOpen).toHaveBeenLastCalledWith("book-one", "keyboard");
    onOpen.mockClear();
    fireEvent.click(link, { button: 0, metaKey: true });
    expect(onOpen).not.toHaveBeenCalled();
  });

  it("moves along a strip with ← and →, and stops at its ends", () => {
    render(<LibraryStrips shelves={library.shelves} onOpen={() => {}} />);
    const romance = within(screen.getByRole("list", { name: /^Romance/ })).getAllByRole("link");
    romance[0].focus();
    fireEvent.keyDown(romance[0], { key: "ArrowRight" });
    expect(document.activeElement).toBe(romance[1]);
    fireEvent.keyDown(romance[1], { key: "ArrowLeft" });
    expect(document.activeElement).toBe(romance[0]);
    fireEvent.keyDown(romance[0], { key: "ArrowLeft" });
    expect(document.activeElement).toBe(romance[0]);
  });

  it("gives a mouse two buttons per strip, named for the shelf", () => {
    render(<LibraryStrips shelves={library.shelves} onOpen={() => {}} />);
    expect(screen.getByRole("button", { name: "Earlier books on Romance" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Later books on Romance" })).toBeTruthy();
    // At the start of a strip there is nothing earlier.
    expect((screen.getByRole("button", { name: "Earlier books on Romance" }) as HTMLButtonElement).disabled).toBe(true);
  });
});

describe("stripCoverLoader — a strip never asks for more than the thumb", () => {
  const cover = "/images/books/hold-short.webp";

  it("answers every wide srcset candidate with the 432 px thumb, never the 1000 px original", () => {
    for (const width of [432, 640, 750, 828, 1080, 3840]) {
      expect(stripCoverLoader({ src: cover, width }), String(width)).toBe("/images/books/thumb/hold-short.webp");
    }
  });

  it("still takes the narrower copies where they are enough", () => {
    expect(stripCoverLoader({ src: cover, width: 256 })).toBe("/images/books/w256/hold-short.webp");
    expect(stripCoverLoader({ src: cover, width: 96 })).toBe("/images/books/w128/hold-short.webp");
  });
});
