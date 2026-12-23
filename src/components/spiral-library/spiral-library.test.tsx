import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { renderToString } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { BOOKS, CATEGORIES } from "../../../scripts/catalog/valice-catalog.mjs";

import type { BookEdition } from "@/components/book-card";
import { toCatalogItems } from "@/components/catalog/catalog-item";
import { bookCoverSrc } from "@/lib/asset-map";
import { withKindleEditions } from "@/lib/kindle-editions";

import { buildLibraryShelves, withCollections } from "./library-shelves";
import { SpiralLibrary } from "./spiral-library";

vi.mock("@/lib/analytics", () => ({ trackEvent: vi.fn() }));
vi.mock("next/link", () => ({
  default: ({ href, children, ...rest }: { href: string; children: React.ReactNode }) => (
    <a href={href} {...rest}>
      {children}
    </a>
  ),
}));
vi.mock("next/image", () => ({
  // eslint-disable-next-line @next/next/no-img-element -- a stand-in for next/image in jsdom
  default: ({ src, alt }: { src: string; alt: string }) => <img src={src} alt={alt} />,
}));

// The real catalogue, as `/library` builds it: published records → catalogue items → collections joined.
interface Rec {
  slug: string;
  title: string;
  websiteStatus: string;
  categories: string[];
  formats: Array<BookEdition & { amazonAsin: string | null }>;
  series?: { name: string; volume?: number | null } | null;
  publishedOn?: string | null;
}
const published = (BOOKS as unknown as Rec[]).filter((b) => b.websiteStatus === "published");
const items = toCatalogItems(
  published.map((b) => ({
    id: b.slug,
    slug: b.slug,
    title: b.title,
    priceCents: 0,
    currency: "USD",
    authors: [],
    coverSrc: bookCoverSrc(b.slug),
    editions: withKindleEditions(b.formats.map((f) => ({ ...f, isbn: null, masterFileKey: null })))
      .filter((f) => f.availability !== "unavailable")
      .map((f) => ({ ...f, currency: "USD" })),
  })),
);
const collections = (CATEGORIES as unknown as Array<{ slug: string; name: string }>).map((c) => ({
  slug: c.slug,
  name: c.name,
  bookSlugs: published.filter((b) => b.categories.includes(c.slug)).map((b) => b.slug),
}));
const joined = withCollections(items, collections);
// As the page adds them: each book's series (from the catalogue) and its publication date.
const library = buildLibraryShelves(
  joined.books.map((b, i) => ({
    ...b,
    series: published[i].series?.name ? { name: published[i].series!.name, volume: published[i].series!.volume ?? null } : null,
    publishedAt: published[i].publishedOn ?? null,
  })),
  joined.categories,
);
const newShelf = library.shelves.find((s) => s.kind === "new");

describe("SpiralLibrary — the server's HTML (what a crawler and a reader without JavaScript get)", () => {
  const html = renderToString(<SpiralLibrary library={library} />);
  const doc = new DOMParser().parseFromString(html, "text/html");

  it("holds the page's one <h1>, over the entrance both views share, and marks itself as holding the newsletter popup", () => {
    // Before the page knows its device it sends both views under one entrance: `library.module.css` shows a phone the
    // rows of covers and anything wider the walk to the tower.
    const headings = [...doc.querySelectorAll("h1")];
    expect(headings.map((h) => h.textContent)).toEqual(["The library"]);
    expect(headings[0].id).toBe("library-title");
    expect(headings[0].closest("[data-library-track]")?.getAttribute("data-view")).toBe("pending");
    expect(doc.querySelector("[data-library-flat]")?.getAttribute("data-view")).toBe("pending");
    expect(doc.body.textContent).toContain(`${published.length} books stand on ${library.shelves.length} shelves`);
    const section = doc.querySelector("section");
    expect(section?.getAttribute("aria-labelledby")).toBe("library-title");
    expect(section?.hasAttribute("data-holds-popup")).toBe(true);
    expect(section?.getAttribute("data-library")).toBe("pending");
  });

  it("sends a phone the 2D shelves: a strip of covers per shelf, every published book a link", () => {
    const strips = doc.querySelector("[data-library-flat] [data-library-strips]");
    const links = [...(strips?.querySelectorAll<HTMLAnchorElement>('a[href^="/books/"]') ?? [])].map((a) => a.getAttribute("href"));
    expect(new Set(links).size).toBe(published.length);
    for (const shelf of library.shelves) {
      const section = strips?.querySelector(`#shelf-${shelf.category.slug}`);
      expect(section?.querySelectorAll("li"), shelf.category.slug).toHaveLength(shelf.books.length);
    }
  });

  it("links every published book by its own page, shelf by shelf — once on its home shelf, and again on New if it is new", () => {
    const links = [...doc.querySelectorAll<HTMLAnchorElement>('.library-index a[href^="/books/"]')].map((a) => a.getAttribute("href"));
    expect(newShelf?.books.length ?? 0).toBeGreaterThan(0);
    expect(links).toHaveLength(published.length + (newShelf?.books.length ?? 0));
    expect(new Set(links).size).toBe(published.length);
    const headings = [...doc.querySelectorAll(".library-index h2")].map((h) => h.textContent?.split(",")[0]);
    expect(headings).toEqual(library.shelves.map((s) => s.category.name));
    expect(headings[0]).toBe("New");
    // Every copy's link has an id of its own.
    const ids = [...doc.querySelectorAll(".library-index a")].map((a) => a.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it("names the shelves in a rail, and offers the cross-shelf collection as a page of its own, not a shelf", () => {
    const rail = doc.querySelector('[data-library-flat] nav[aria-label="Shelves"]');
    const shelfLinks = [...(rail?.querySelectorAll('a[href^="#shelf-"]') ?? [])].map((a) => a.getAttribute("href"));
    expect(shelfLinks).toEqual(library.shelves.map((s) => `#shelf-${s.category.slug}`));
    for (const c of library.crossShelfCategories) {
      expect(rail?.textContent).toContain(c.name);
      expect(shelfLinks).not.toContain(`#shelf-${c.slug}`);
      expect(rail?.querySelector(`a[href="/categories/${c.slug}"]`)?.textContent).toContain(c.name);
    }
  });

  it("sends no canvas: the scene is loaded in the browser, after the page", () => {
    expect(doc.querySelector("canvas")).toBeNull();
  });

  it("sends the first view as a photograph, wide and tall, each asked for in the head of the page by the screen it is for", () => {
    const poster = doc.querySelector("[data-library-poster]");
    expect(poster?.getAttribute("aria-hidden")).toBe("true");
    const img = poster?.querySelector("img");
    expect(img?.getAttribute("src")).toBe("/images/library/nave-wide.webp");
    expect(img?.getAttribute("alt")).toBe("");
    expect(img?.getAttribute("fetchpriority")).toBe("high");
    const [tall, wide] = [...(poster?.querySelectorAll('source[type="image/avif"]') ?? [])];
    expect(tall.getAttribute("media")).toBe("(max-aspect-ratio: 1/1)");
    expect(tall.getAttribute("srcset")).toBe("/images/library/nave-tall-540.avif 540w, /images/library/nave-tall-824.avif 824w");
    expect(wide.getAttribute("media")).toBeNull();
    expect(wide.getAttribute("srcset")).toContain("/images/library/nave-wide-1920.avif 1920w");
    // The hints ask for exactly what the picture will: the same cuts at the same sizes, never both framings on one screen.
    const hints = [...doc.querySelectorAll('link[rel="preload"][as="image"]')];
    const said = hints.map((l) => [l.getAttribute("imagesrcset"), l.getAttribute("imagesizes"), l.getAttribute("media")]);
    expect(said).toContainEqual([tall.getAttribute("srcset"), tall.getAttribute("sizes"), "(max-aspect-ratio: 1/1)"]);
    expect(said).toContainEqual([wide.getAttribute("srcset"), wide.getAttribute("sizes"), "(min-aspect-ratio: 1001/1000)"]);
  });
});

describe("SpiralLibrary — a browser without WebGL 2 gets the 2D shelves, which are the whole library", () => {
  beforeEach(() => {
    vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(null);
    // jsdom lays nothing out: the strips measure whether they can scroll.
    globalThis.ResizeObserver ??= class {
      observe() {}
      unobserve() {}
      disconnect() {}
    } as unknown as typeof ResizeObserver;
    window.matchMedia = ((query: string) => ({
      matches: false,
      media: query,
      addEventListener: () => {},
      removeEventListener: () => {},
    })) as unknown as typeof window.matchMedia;
  });
  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  it("shows every shelf as a strip of its books, each a link to the book's page, and cannot switch to 3D", () => {
    const { container } = render(<SpiralLibrary library={library} />);
    expect(container.querySelector("section")?.getAttribute("data-library")).toBe("list");
    expect(container.querySelector("canvas")).toBeNull();
    for (const shelf of library.shelves) {
      const section = container.querySelector(`#shelf-${shelf.category.slug}`) as HTMLElement;
      expect(section, shelf.category.slug).not.toBeNull();
      expect(within(section).getAllByRole("link")).toHaveLength(shelf.books.length);
    }
    expect((screen.getByRole("button", { name: "3D view" }) as HTMLButtonElement).disabled).toBe(true);
    expect(screen.getByRole("button", { name: "2D view" }).getAttribute("aria-pressed")).toBe("true");
  });

  it("says why there is no 3D, and offers to try again — which asks the browser again, and says if it still cannot", () => {
    render(<SpiralLibrary library={library} />);
    expect(screen.getByRole("status").textContent).toContain("This browser could not open the 3D library");
    fireEvent.click(screen.getByRole("button", { name: "Retry 3D" }));
    expect(screen.getByRole("status").textContent).toContain("Still no 3D in this browser");
    expect(document.querySelector("section")?.getAttribute("data-library")).toBe("list");
  });
});
