import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from "vitest";

import { toCatalogItems } from "@/components/catalog/catalog-item";
import { trackEvent } from "@/lib/analytics";

import { buildLibraryShelves } from "./library-shelves";
import { SpiralLibrary } from "./spiral-library";

/**
 * The library on a phone: it opens on the 2D shelves, and the tower is one tap
 * away — loaded only when asked for.
 *
 * In its own file on purpose: the facts about the device are read once per
 * page, and this page is a phone that could draw the tower (WebGL 2, a finger,
 * 393 px wide).
 */

const scene = vi.hoisted(() => ({ props: null as null | { onReady: () => void; onCoversReady: () => void } }));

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
vi.mock("next/dynamic", () => ({
  default: () =>
    function SceneStandIn(props: { onReady: () => void; onCoversReady: () => void }) {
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

const PHONE = "(max-width: 767px), (pointer: coarse) and (max-height: 599px)";

beforeAll(() => {
  vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockImplementation(((type: string) =>
    type === "webgl2" ? ({} as WebGL2RenderingContext) : null) as never);
  window.matchMedia = ((query: string) => ({
    matches: query === PHONE || query === "(pointer: coarse)",
    media: query,
    addEventListener: () => {},
    removeEventListener: () => {},
  })) as unknown as typeof window.matchMedia;
  globalThis.ResizeObserver = class {
    observe() {}
    unobserve() {}
    disconnect() {}
  } as unknown as typeof ResizeObserver;
  Element.prototype.scrollIntoView = vi.fn();
  Element.prototype.scrollTo = vi.fn() as unknown as typeof Element.prototype.scrollTo;
});
afterEach(() => cleanup());
afterAll(() => {
  vi.restoreAllMocks();
  window.localStorage.clear();
});

const section = () => document.querySelector("section[data-library]");
const standIn = () => document.querySelector("[data-scene-stand-in]");

describe("SpiralLibrary — on a phone", () => {
  it("opens on the 2D shelves, says why, and loads no scene", () => {
    render(<SpiralLibrary library={library} />);
    expect(section()?.getAttribute("data-library")).toBe("list");
    expect(section()?.getAttribute("data-library-because")).toBe("phone");
    expect(document.querySelector("[data-library-strips]")).not.toBeNull();
    expect(standIn()).toBeNull();
    expect(screen.getByRole("button", { name: "2D view" }).getAttribute("aria-pressed")).toBe("true");
    expect(vi.mocked(trackEvent)).toHaveBeenCalledWith("library_mode", expect.objectContaining({ renderer: "list", because: "phone" }));
  });

  it("loads the tower when asked, behind the same still picture, and remembers the choice", () => {
    render(<SpiralLibrary library={library} />);
    // The entrance is there in 2D too: the picture, the page's one heading, and no way to walk where there is no tower.
    expect(document.querySelectorAll("h1")).toHaveLength(1);
    expect(document.querySelector("[data-library-poster] img")).not.toBeNull();
    const threeD = screen.getByRole("button", { name: "3D view" }) as HTMLButtonElement;
    expect(threeD.disabled, "this phone can draw the tower").toBe(false);
    fireEvent.click(threeD);
    expect(section()?.getAttribute("data-library")).toBe("loading");
    expect(standIn()).not.toBeNull();
    expect(document.querySelector("[data-library-poster]")?.className).toContain("opacity-100");
    expect(document.querySelectorAll("h1")).toHaveLength(1);
    expect(document.querySelector("[data-library-flat]"), "the rows of covers leave with the 2D view").toBeNull();
    expect(window.localStorage.getItem("vp-library-view")).toBe("3d");
    act(() => scene.props?.onReady());
    act(() => scene.props?.onCoversReady());
    expect(section()?.getAttribute("data-library")).toBe("ready");
  });

  it("does not change its mind when the phone turns: the view stays the one the reader is on", () => {
    render(<SpiralLibrary library={library} />);
    expect(section()?.getAttribute("data-library")).toBe("loading"); // the choice of 3D above, on the same page
    fireEvent.click(screen.getByRole("button", { name: "2D view" }));
    expect(section()?.getAttribute("data-library")).toBe("list");
    expect(window.localStorage.getItem("vp-library-view")).toBe("2d");
  });
});
