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
 * pins the root of it (a canvas that has left the page is not a lost GPU);
 * these pin what the island decides, and when.
 *
 * Since 2026-12-22 the mode is chosen once per page, and a real failure is
 * said, not hidden: the 2D shelves with a line saying the 3D library stopped,
 * and "Retry 3D". It holds for the page — the library does not try a failing
 * scene again on its own — and the reader can try again at any time.
 *
 * In their own file on purpose: the facts about the device are read once per
 * page, and this page has WebGL 2 (`spiral-library.test.tsx`'s does not).
 */

interface SceneProps {
  onFailure: (reason: string) => void;
  onReady: () => void;
  onCoversReady: () => void;
  progress: { current: number };
}
const scene = vi.hoisted(() => ({ props: null as null | SceneProps }));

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
    function SceneStandIn(props: SceneProps) {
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
const poster = () => document.querySelector("[data-library-poster]");
const standIn = () => document.querySelector("[data-scene-stand-in]");
const button = (name: "3D view" | "2D view") => screen.getByRole("button", { name }) as HTMLButtonElement;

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

  it("gives way to the 2D shelves when the scene fails — saying so, with Retry 3D — and stays there for the page", () => {
    render(<SpiralLibrary library={library} />);
    act(() => scene.props?.onFailure("context-lost"));
    expect(mode()).toBe("list");
    expect(document.querySelector("section")?.getAttribute("data-library-reason")).toBe("context-lost");
    expect(document.querySelector("section")?.getAttribute("data-library-because")).toBe("failed");
    expect(standIn()).toBeNull();
    const notice = screen.getByRole("status");
    expect(notice.textContent).toContain("The 3D library stopped working in this browser");
    expect(screen.getByRole("button", { name: "Retry 3D" })).toBeTruthy();

    cleanup(); // to another page…
    render(<SpiralLibrary library={library} />); // …and back, without a reload
    expect(mode(), "a failing scene is not tried again behind the reader's back").toBe("list");
    expect(screen.getByRole("button", { name: "Retry 3D" })).toBeTruthy();
    expect(button("3D view").disabled, "the device can draw; only this attempt failed").toBe(false);
    // Tidy for the tests that follow, as a reader would: the scene again.
    fireEvent.click(screen.getByRole("button", { name: "Retry 3D" }));
    expect(mode()).toBe("loading");
  });

  it("after a failure, Retry 3D starts a new scene, from the poster", () => {
    render(<SpiralLibrary library={library} />);
    act(() => scene.props?.onFailure("threw: Error boom"));
    expect(mode()).toBe("list");
    fireEvent.click(screen.getByRole("button", { name: "Retry 3D" }));
    expect(mode()).toBe("loading");
    expect(standIn()).not.toBeNull();
    expect(poster()?.className).toContain("opacity-100");
    expect(screen.queryByRole("button", { name: "Retry 3D" })).toBeNull();
  });

  it("after a failure, the 3D view button tries the scene again too", () => {
    render(<SpiralLibrary library={library} />);
    act(() => scene.props?.onFailure("context-lost"));
    fireEvent.click(button("3D view"));
    expect(mode()).toBe("loading");
    expect(standIn()).not.toBeNull();
  });

  it("List and back again, on the same visit, without a reload", () => {
    render(<SpiralLibrary library={library} />);
    fireEvent.click(button("2D view"));
    expect(mode()).toBe("list");
    expect(standIn()).toBeNull();
    expect(button("3D view").disabled).toBe(false);
    fireEvent.click(button("3D view"));
    expect(mode()).toBe("loading");
    expect(standIn()).not.toBeNull();
  });

  it("does not switch to the list mid-visit, or on the next one, because the connection estimate wavered", () => {
    render(<SpiralLibrary library={library} />);
    expect(mode()).toBe("loading");
    connection.effectiveType = "3g";
    // Anything that makes the island read its mode again: here, the view switch's own notification.
    fireEvent.click(button("2D view"));
    fireEvent.click(button("3D view"));
    expect(mode()).toBe("loading");

    cleanup();
    render(<SpiralLibrary library={library} />);
    expect(mode()).toBe("loading");
    connection.effectiveType = "4g";
  });
});

/**
 * The poster stands in for the scene until the scene can show the same thing.
 * A first frame comes before any cover has arrived; crossfading into a ring of
 * blank panels would show the reader a worse picture than the one they had. So
 * the hand-over waits for the front covers — or, if they do not come, five
 * seconds after the first frame.
 */
describe("SpiralLibrary — the poster, then the scene", () => {
  it("keeps the poster through the scene's first frame, and hands over once the front covers are in", () => {
    render(<SpiralLibrary library={library} />);
    expect(mode()).toBe("loading");
    expect(poster()?.className).toContain("opacity-100");
    act(() => scene.props?.onReady());
    expect(mode(), "a first frame is not yet the picture the poster shows").toBe("loading");
    expect(poster()?.className).toContain("opacity-100");
    act(() => scene.props?.onCoversReady());
    expect(mode()).toBe("ready");
    // Reduced motion (this page's matchMedia matches nothing… except as the island reads it): a cut, or a fade.
    expect(poster() === null || poster()!.className.includes("opacity-0")).toBe(true);
  });

  it("hands over anyway when the covers do not come, five seconds after the first frame", () => {
    vi.useFakeTimers();
    try {
      render(<SpiralLibrary library={library} />);
      act(() => scene.props?.onReady());
      act(() => void vi.advanceTimersByTime(4900));
      expect(mode()).toBe("loading");
      act(() => void vi.advanceTimersByTime(200));
      expect(mode()).toBe("ready");
    } finally {
      vi.useRealTimers();
    }
  });

  it("a scene asked for again starts from the poster", () => {
    render(<SpiralLibrary library={library} />);
    act(() => scene.props?.onReady());
    act(() => scene.props?.onCoversReady());
    expect(mode()).toBe("ready");
    fireEvent.click(button("2D view"));
    fireEvent.click(button("3D view"));
    expect(mode()).toBe("loading");
    expect(poster()?.className).toContain("opacity-100");
  });
});

describe("SpiralLibrary — the walk up the nave, and a scroll that comes to rest between two shelves", () => {
  // A laid-out page, which jsdom does not have: a 3000px track whose 800px stage is
  // pinned at the top. The walk from the door takes 1000px of its scroll, and the
  // descent from one shelf to the next (of two) the 1200px that are left; and a
  // window that can be scrolled.
  let y = 0;
  const scrollTo = vi.fn((options: ScrollToOptions) => {
    y = options.top ?? y;
  });
  const measured = (el: HTMLElement) => ("libraryTrack" in el.dataset ? 3000 : "place" in el.dataset ? 800 : "libraryWalk" in el.dataset ? 1000 : 0);

  beforeAll(() => {
    vi.spyOn(HTMLElement.prototype, "offsetHeight", "get").mockImplementation(function (this: HTMLElement) {
      return measured(this);
    });
    Object.defineProperty(window, "scrollY", { configurable: true, get: () => y });
    window.scrollTo = scrollTo as unknown as typeof window.scrollTo;
  });
  afterAll(() => {
    Reflect.deleteProperty(window, "scrollY");
  });

  const visit = () => {
    vi.useFakeTimers();
    // This page's observer reports at once: the island measures the track as soon as it watches it.
    globalThis.ResizeObserver = class {
      constructor(private readonly report: ResizeObserverCallback) {}
      observe() {
        this.report([], this as unknown as ResizeObserver);
      }
      unobserve() {}
      disconnect() {}
    } as unknown as typeof ResizeObserver;
    y = 0;
    scrollTo.mockClear();
    render(<SpiralLibrary library={library} />);
    act(() => scene.props?.onReady());
  };
  const scrollBy = (to: number) =>
    act(() => {
      y = to;
      window.dispatchEvent(new Event("scroll"));
    });
  const rest = () => act(() => vi.advanceTimersByTime(200));

  afterEach(() => {
    vi.useRealTimers();
  });

  const place = () => document.querySelector("[data-place]")?.getAttribute("data-place");
  const front = () => document.querySelector('nav[aria-label="Shelves"] a[aria-current="location"]')?.textContent;

  it("opens at the door, where no shelf is in front, and walks the still picture nearer until the scene is there", () => {
    visit();
    expect(scene.props?.progress.current).toBe(-1);
    expect(place()).toBe("door");
    expect(front()).toBeUndefined();
    const picture = document.querySelector<HTMLElement>("[data-library-poster] img")!;
    expect(picture.style.transform).toBe("scale(1.000)");
    scrollBy(500);
    expect(scene.props?.progress.current).toBe(-0.5);
    expect(place()).toBe("way");
    expect(picture.style.transform).toBe("scale(1.500)");
  });

  it("lets the reader stand in the nave, and takes the last steps for them", () => {
    visit();
    scrollBy(500);
    rest();
    expect(scene.props?.progress.current).toBe(-0.5);
    expect(scrollTo).not.toHaveBeenCalled();
    scrollBy(930);
    expect(place()).toBe("shelves");
    expect(front()).toContain("Romance");
    rest();
    expect(scene.props?.progress.current).toBe(0);
    expect(scrollTo).toHaveBeenCalledWith({ top: 1000, behavior: "instant" });
  });

  it("walks to the shelves on the button, by scrolling the page", () => {
    visit();
    fireEvent.click(screen.getByRole("button", { name: "Walk to the shelves" }));
    expect(scrollTo).toHaveBeenCalledWith({ top: 1000, behavior: "smooth" });
  });

  it("settles the camera on the nearer shelf, and puts the page on that shelf's stop", () => {
    visit();
    scrollBy(1700);
    expect(scene.props?.progress.current).toBeCloseTo(700 / 1200);
    expect(scrollTo).not.toHaveBeenCalled(); // not while the scroll is moving
    rest();
    expect(scene.props?.progress.current).toBe(1);
    expect(scrollTo).toHaveBeenCalledWith({ top: 2200, behavior: "instant" });
  });

  it("leaves the page where a finger holds it — the camera still settles", () => {
    visit();
    act(() => window.dispatchEvent(new Event("touchstart")));
    scrollBy(1400);
    rest();
    expect(scene.props?.progress.current).toBe(0);
    expect(scrollTo).not.toHaveBeenCalled();
    // Lifted, a scroll that comes to rest is put on its stop again.
    act(() => window.dispatchEvent(Object.assign(new Event("touchend"), { touches: [] })));
    scrollBy(1500);
    rest();
    expect(scrollTo).toHaveBeenCalledWith({ top: 1000, behavior: "instant" });
  });
});
