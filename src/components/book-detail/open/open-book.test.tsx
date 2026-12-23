// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { BookLeaf, OpenBookData } from "@/lib/open-book";

import { OpenBook } from "./open-book";

const leaf = (page: number): BookLeaf => ({ page, small: `/cut/p${page}-480.avif`, full: `/previews/p${page}.webp` });
const data: OpenBookData = {
  cover: { src: "/cut/cover", widths: [220, 340, 520, 800], height: 1200 },
  ratio: 0.6667,
  edge: 0.03,
  spreads: [
    [null, leaf(7)],
    [leaf(8), leaf(9)],
  ],
  back: "/back/b.webp",
  pageCount: 254,
  note: "The first pages of Chapter One.",
};
const show = (over: Partial<OpenBookData> = {}) =>
  render(
    <OpenBook {...data} {...over} title="Motion to Compel" words={<h1 id="book-title">Motion to Compel</h1>}>
      <button>Buy</button>
    </OpenBook>,
  );
const slider = () => screen.getByRole<HTMLInputElement>("slider", { name: "Open the book" });
const lies = () => slider().getAttribute("aria-valuetext");
const book = () => screen.getByRole("img", { name: /^Motion to Compel\. / });
const fetched = () => [...document.querySelectorAll<HTMLElement>("[style*='--front']")].map((e) => e.getAttribute("style")!).join(" ").match(/p\d+-480/g) ?? [];

/** With reduced motion every page change is at once, so nothing has to be waited for. */
beforeEach(() => vi.stubGlobal("matchMedia", (q: string) => ({ matches: q.includes("reduced-motion"), addEventListener: () => {}, removeEventListener: () => {} })));
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("<OpenBook>", () => {
  it("is a closed book with a name, its words and a way to buy it", () => {
    show();
    expect(book().getAttribute("aria-label")).toBe("Motion to Compel. Closed, front cover.");
    expect(screen.getByRole("region", { name: "Motion to Compel" }).id).toBe("overview");
    expect(screen.getByRole("button", { name: "Buy" })).toBeTruthy();
  });

  it("opens leaf by leaf with the arrow keys, and closes on its back", () => {
    show();
    const seen = ["ArrowRight", "ArrowRight", "ArrowRight", "ArrowRight", "ArrowLeft", "Home", "End"].map((key) => {
      fireEvent.keyDown(slider(), { key });
      return lies();
    });
    expect(seen).toEqual(["Open at page 7", "Open at pages 8 and 9", "Closed, back cover", "Closed, back cover", "Open at pages 8 and 9", "Closed, front cover", "Closed, back cover"]);
    expect(book().getAttribute("aria-label")).toBe("Motion to Compel. Closed, back cover.");
  });

  it("falls to the nearest leaf when the slider is let go", () => {
    show();
    fireEvent.pointerDown(slider());
    fireEvent.input(slider(), { target: { value: "170" } });
    act(() => void slider().dispatchEvent(new Event("change", { bubbles: true })));
    expect(lies()).toBe("Open at pages 8 and 9");
    expect(slider().value).toBe("200");
  });

  it("turns one leaf on for a small step nobody's hand made (a screen reader's)", () => {
    show();
    fireEvent.input(slider(), { target: { value: "1" } });
    act(() => void slider().dispatchEvent(new Event("change", { bubbles: true })));
    expect(lies()).toBe("Open at page 7");
  });

  it("asks for no page before somebody reaches for the book, then for all of them", () => {
    show();
    expect(fetched()).toEqual([]);
    fireEvent.focus(slider());
    expect(new Set(fetched())).toEqual(new Set(["p7-480", "p8-480", "p9-480"]));
  });

  it("goes to an opening pressed under the slider", () => {
    show();
    fireEvent.click(screen.getByText("8–9"));
    expect(lies()).toBe("Open at pages 8 and 9");
  });

  it("says on the inside of the cover what the pages are, and where the sample ends", () => {
    const { container, unmount } = show();
    expect(container.textContent).toContain("The first pages of Chapter One.");
    expect(container.textContent).not.toContain("The sample ends here.");
    unmount();
    expect(show({ spreads: [[leaf(8), null]] }).container.textContent).toContain("The sample ends here.");
  });

  it("just stands there when there is no page to open it at", () => {
    show({ spreads: [], back: null });
    expect(screen.queryByRole("slider")).toBeNull();
    expect(book().getAttribute("aria-label")).toBe("Motion to Compel. Closed, front cover.");
  });
});
