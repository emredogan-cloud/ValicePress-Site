import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from "vitest";

import { toCatalogItems } from "@/components/catalog/catalog-item";

import { buildLibraryShelves } from "./library-shelves";
import { SpiralLibrary } from "./spiral-library";

/**
 * The library across visits, as a reader browsing the site meets it.
 *
 * Reported 2026-12-20: after going from /books to another page and back, the
 * shelves were gone — the list stood in, and "Library" was disabled until a
 * full reload. The scene's own teardown was read as a lost GPU, and the island
 * remembered that failure for the rest of the page. `scene/context-loss.test.ts`
 * pins the first half; these pin the second: what the island decides, and when.
 *
 * In their own file on purpose: the facts about the device are read once per
 * page, and this page has WebGL 2 (`spiral-library.test.tsx`'s does not).
 */

const scene = vi.hoisted(() => ({ props: null as null | { onFailure: (reason: string) => void } }));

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
// The scene needs a GPU. A stand-in takes its place and keeps the props the island handed it.
vi.mock("next/dynamic", () => ({
  default: () =>
    function SceneStandIn(props: { onFailure: (reason: string) => void }) {
      scene.props = props;
      return <canvas data-scene-stand-in="" />;
    },
}));

const items = toCatalogItems([
  { id: "a", slug: "a-book", title: "A Book", priceCents: 0, currency: "USD", authors: [] },
  { id: "b", slug: "b-book", title: "B Book", priceCents: 0, currency: "USD", authors: [] },
]);
const library = buildLibraryShelves(
  [
    { item: items[0], categorySlugs: ["romance"] },
    { item: items[1], categorySlugs: ["games-and-play"] },
  ],
  [
    { slug: "romance", name: "Romance" },
    { slug: "games-and-play", name: "Games & Play" },
  ],
);

/** What the section said when the WebGL 2 probe ran; one entry per probe. */
const seenAtProbe: Array<string | null> = [];
const connection = { effectiveType: "4g", saveData: false };

beforeAll(() => {
  vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockImplementation(((type: string) => {
    if (type !== "webgl2") return null;
    seenAtProbe.push(document.querySelector("section[data-library]")?.getAttribute("data-library") ?? null);
    return {} as WebGL2RenderingContext;
  }) as never);
  window.matchMedia = ((query: string) => ({
    matches: false,
    media: query,
    addEventListener: () => {},
    removeEventListener: () => {},
  })) as unknown as typeof window.matchMedia;
  globalThis.ResizeObserver = class {
    observe() {}
    unobserve() {}
    disconnect() {}
  } as unknown as typeof ResizeObserver;
  // jsdom lays nothing out: the rail centres its chip and the view switch scrolls to the section.
  Element.prototype.scrollIntoView = vi.fn();
  Element.prototype.scrollTo = vi.fn() as unknown as typeof Element.prototype.scrollTo;
  Object.defineProperty(navigator, "connection", { value: connection, configurable: true });
});

afterEach(() => {
  cleanup(); // the reader leaves /books
  window.localStorage.clear();
  scene.props = null;
});

afterAll(() => {
  vi.restoreAllMocks();
  Reflect.deleteProperty(navigator, "connection");
});

const mode = () => document.querySelector("section[data-library]")?.getAttribute("data-library");
const standIn = () => document.querySelector("[data-scene-stand-in]");
const button = (name: "Library" | "List") => screen.getByRole("button", { name }) as HTMLButtonElement;

describe("SpiralLibrary — from one visit to the next", () => {
  it("asks the device once per page, after the island is on the page — never while it renders", () => {
    render(<SpiralLibrary library={library} />);
    expect(seenAtProbe, "the probe ran with the server's HTML already in place").toEqual(["pending"]);
    expect(mode()).toBe("loading");
    expect(standIn()).not.toBeNull();

    cleanup();
    render(<SpiralLibrary library={library} />);
    expect(seenAtProbe, "a second visit does not spend another GPU context").toHaveLength(1);
    expect(mode()).toBe("loading");
  });

  it("gives way to the list when the scene fails, and the next visit opens on the shelves again", () => {
    render(<SpiralLibrary library={library} />);
    act(() => scene.props?.onFailure("context-lost"));
    expect(mode()).toBe("list");
    expect(document.querySelector("section")?.getAttribute("data-library-reason")).toBe("context-lost");
    expect(standIn()).toBeNull();

    cleanup(); // to another page…
    render(<SpiralLibrary library={library} />); // …and back, without a reload
    expect(mode()).toBe("loading");
    expect(standIn()).not.toBeNull();
    expect(button("Library").disabled).toBe(false);
  });

  it("after a failure, Library is still offered, and tries the scene again", () => {
    render(<SpiralLibrary library={library} />);
    act(() => scene.props?.onFailure("context-lost"));
    expect(mode()).toBe("list");
    expect(button("Library").disabled, "the device can draw; only this attempt failed").toBe(false);
    fireEvent.click(button("Library"));
    expect(mode()).toBe("loading");
    expect(standIn()).not.toBeNull();
  });

  it("List and back again, on the same visit, without a reload", () => {
    render(<SpiralLibrary library={library} />);
    fireEvent.click(button("List"));
    expect(mode()).toBe("list");
    expect(standIn()).toBeNull();
    expect(button("Library").disabled).toBe(false);
    fireEvent.click(button("Library"));
    expect(mode()).toBe("loading");
    expect(standIn()).not.toBeNull();
  });

  it("does not switch to the list mid-visit, or on the next one, because the connection estimate wavered", () => {
    render(<SpiralLibrary library={library} />);
    expect(mode()).toBe("loading");
    connection.effectiveType = "3g";
    // Anything that makes the island read its mode again: here, the view switch's own notification.
    fireEvent.click(button("List"));
    fireEvent.click(button("Library"));
    expect(mode()).toBe("loading");

    cleanup();
    render(<SpiralLibrary library={library} />);
    expect(mode()).toBe("loading");
    connection.effectiveType = "4g";
  });
});
