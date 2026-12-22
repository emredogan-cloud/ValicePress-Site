import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/analytics", () => ({ trackEvent: vi.fn() }));
vi.mock("@/lib/connection", () => ({ connectionIsExpensive: vi.fn(() => false) }));

import { trackEvent } from "@/lib/analytics";
import { connectionIsExpensive } from "@/lib/connection";
import type { StudioProduct } from "@/lib/studio";

import { StudioCard } from "./studio-card";

/**
 * The studio card's two promises:
 *
 *  - it is a real disclosure: a button that says whether its panel is open and
 *    which panel it controls; Escape (from anywhere in the card) and the Close
 *    button shut it and hand focus back to that button;
 *  - its hover loop costs nothing until it is wanted: no <video> until a mouse
 *    or pen comes over the card (or, on a device that cannot hover, until the
 *    card is opened), play only near the screen, pause and rewind on leave, and
 *    no video at all under reduced motion or Save-Data.
 */

const PRODUCT: StudioProduct = {
  slug: "eternal-rose",
  code: "VP016",
  group: "designs",
  name: "Eternal Rose",
  tagline: "A Gothic rose that holds one real stem.",
  summary: "A sculptural rose on a Gothic stand.",
  includes: ["5 STL files.", "A one-page print guide (PDF)."],
  notes: ["Keep the water in the glass tube."],
  slicer: "Slicer-verified in PrusaSlicer 2.8 and Bambu Studio 2.9.",
  images: [
    {
      kind: "render",
      alt: "Eternal Rose, 3D render",
      src: "/images/studio/eternal-rose/hero-1600.webp",
      small: "/images/studio/eternal-rose/hero-800.webp",
      width: 1600,
      height: 1200,
    },
    {
      kind: "ai-mockup",
      alt: "Eternal Rose on a mantel, AI-generated mockup",
      src: "/images/studio/eternal-rose/scene-1600.webp",
      small: "/images/studio/eternal-rose/scene-800.webp",
      width: 1600,
      height: 1200,
    },
  ],
  video: { src: "/video/studio/eternal-rose.mp4", poster: "/images/studio/eternal-rose/loop-poster.webp", width: 640, height: 480 },
  links: [
    { platform: "etsy", url: "https://www.etsy.com/listing/4644000001", kind: "digital" },
    { platform: "gumroad", url: "https://valicestudio.gumroad.com/l/eternal-rose", kind: "digital" },
  ],
};

type IOCallback = (entries: Array<{ isIntersecting: boolean }>) => void;
let observers: IOCallback[] = [];
let mediaMatches: Record<string, boolean> = {};
let play: ReturnType<typeof vi.spyOn>;
let pause: ReturnType<typeof vi.spyOn>;

beforeEach(() => {
  observers = [];
  mediaMatches = {};
  class FakeIO {
    constructor(cb: IOCallback) {
      observers.push(cb);
    }
    observe() {}
    unobserve() {}
    disconnect() {}
  }
  vi.stubGlobal("IntersectionObserver", FakeIO);
  vi.stubGlobal("matchMedia", (query: string) => ({
    matches: Boolean(mediaMatches[query]),
    media: query,
    addEventListener() {},
    removeEventListener() {},
  }));
  // jsdom plays no media.
  play = vi.spyOn(HTMLMediaElement.prototype, "play").mockImplementation(() => Promise.resolve());
  pause = vi.spyOn(HTMLMediaElement.prototype, "pause").mockImplementation(() => {});
  vi.mocked(connectionIsExpensive).mockReturnValue(false);
  vi.mocked(trackEvent).mockClear();
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

const nearScreen = (yes = true) => act(() => observers.forEach((cb) => cb([{ isIntersecting: yes }])));

function setup() {
  const view = render(<StudioCard product={PRODUCT} />);
  const card = view.container.querySelector("article")!;
  const toggle = screen.getByRole("button", { name: /details and shops for eternal rose/i });
  const panel = document.getElementById(toggle.getAttribute("aria-controls")!)!;
  return { ...view, card, toggle, panel, video: () => view.container.querySelector("video") };
}

describe("<StudioCard> — the disclosure", () => {
  it("is a button that controls a hidden panel and says whether it is open", () => {
    const { toggle, panel } = setup();
    expect(toggle.getAttribute("aria-expanded")).toBe("false");
    expect(panel).not.toBeNull();
    expect(panel.hidden, "closed: its pictures are not fetched and its links are not tabbable").toBe(true);

    toggle.focus();
    fireEvent.click(toggle);
    expect(toggle.getAttribute("aria-expanded")).toBe("true");
    expect(panel.hidden).toBe(false);
    expect(document.activeElement, "opening keeps focus on the button; the panel follows it").toBe(toggle);
    expect(panel.textContent).toContain("In the download");
    expect(panel.textContent).toContain("5 STL files.");
    expect(panel.textContent).toContain("Designed with AI-assisted parametric CAD under our creative direction.");
    expect(panel.querySelector("img")?.getAttribute("alt")).toBe("Eternal Rose on a mantel, AI-generated mockup");
    expect(panel.textContent, "every picture says what it is").toContain("AI-generated mockup");

    fireEvent.click(toggle);
    expect(toggle.getAttribute("aria-expanded")).toBe("false");
    expect(panel.hidden).toBe(true);
  });

  it("closes on Escape from anywhere inside the card and gives focus back to its button", () => {
    const { toggle, panel } = setup();
    fireEvent.click(toggle);
    const link = screen.getByRole("link", { name: /gumroad/i });
    link.focus();
    fireEvent.keyDown(link, { key: "Escape" });
    expect(toggle.getAttribute("aria-expanded")).toBe("false");
    expect(panel.hidden).toBe(true);
    expect(document.activeElement).toBe(toggle);
  });

  it("closes from its own Close button, focus back on the toggle", () => {
    const { toggle, panel } = setup();
    fireEvent.click(toggle);
    fireEvent.click(screen.getByRole("button", { name: /close eternal rose details/i }));
    expect(panel.hidden).toBe(true);
    expect(document.activeElement).toBe(toggle);
  });

  it("labels the main picture as a render", () => {
    const { card } = setup();
    expect(card.querySelector("img")?.getAttribute("alt")).toBe("Eternal Rose, 3D render");
    expect(card.textContent).toContain("Render");
  });
});

describe("<StudioCard> — the hover loop", () => {
  it("puts no video in the page until a mouse comes over the card", () => {
    const { card, video } = setup();
    nearScreen();
    expect(video(), "nothing to fetch yet").toBeNull();

    fireEvent.pointerEnter(card, { pointerType: "mouse" });
    const v = video()!;
    expect(v).not.toBeNull();
    expect(v.getAttribute("src")).toBe("/video/studio/eternal-rose.mp4");
    expect(v.getAttribute("preload")).toBe("none");
    expect(v.muted).toBe(true);
    expect(v.hasAttribute("loop")).toBe(true);
    expect(v.hasAttribute("playsinline")).toBe(true);
    expect(play).toHaveBeenCalled();
  });

  it("pauses and rewinds when the pointer leaves", () => {
    const { card, video } = setup();
    nearScreen();
    fireEvent.pointerEnter(card, { pointerType: "mouse" });
    const v = video()!;
    v.currentTime = 2.5;
    pause.mockClear();
    fireEvent.pointerLeave(card, { pointerType: "mouse" });
    expect(pause).toHaveBeenCalled();
    expect(v.currentTime).toBe(0);
  });

  it("does not play while the card is away from the screen, and stops when it scrolls away", () => {
    const { card } = setup();
    nearScreen(false);
    fireEvent.pointerEnter(card, { pointerType: "mouse" });
    expect(play).not.toHaveBeenCalled();
    nearScreen(true);
    expect(play).toHaveBeenCalledTimes(1);
    pause.mockClear();
    nearScreen(false);
    expect(pause).toHaveBeenCalled();
  });

  it("on a device that cannot hover, a tap is not a hover: the loop plays once the card is opened", () => {
    mediaMatches["(hover: none)"] = true;
    const { card, toggle, video } = setup();
    nearScreen();
    fireEvent.pointerEnter(card, { pointerType: "touch" });
    expect(video()).toBeNull();

    fireEvent.click(toggle);
    expect(video()).not.toBeNull();
    expect(play).toHaveBeenCalled();

    pause.mockClear();
    fireEvent.click(toggle);
    expect(pause, "closing stops it").toHaveBeenCalled();
  });

  it("shows only the still picture when reduced motion is asked for", () => {
    mediaMatches["(prefers-reduced-motion: reduce)"] = true;
    const { card, toggle, video } = setup();
    nearScreen();
    fireEvent.pointerEnter(card, { pointerType: "mouse" });
    fireEvent.click(toggle);
    expect(video()).toBeNull();
    expect(play).not.toHaveBeenCalled();
  });

  it("shows only the still picture under Save-Data or a slow connection", () => {
    vi.mocked(connectionIsExpensive).mockReturnValue(true);
    const { card, video } = setup();
    nearScreen();
    fireEvent.pointerEnter(card, { pointerType: "mouse" });
    expect(video()).toBeNull();
  });
});

describe("<StudioCard> — the shop links", () => {
  it("open the exact listing in a new tab and record which product and platform", () => {
    const { toggle } = setup();
    fireEvent.click(toggle);
    const etsy = screen.getByRole("link", { name: /etsy: eternal rose/i });
    expect(etsy.getAttribute("href")).toBe("https://www.etsy.com/listing/4644000001");
    expect(etsy.getAttribute("target")).toBe("_blank");
    expect(etsy.getAttribute("rel")).toBe("noopener");
    expect(etsy.getAttribute("aria-label")).toBe("Etsy: Eternal Rose (opens in a new tab)");
    expect(etsy.textContent, "the words on the button start its name").toBe("Etsy");

    etsy.addEventListener("click", (e) => e.preventDefault()); // jsdom does not open tabs
    fireEvent.click(etsy);
    expect(trackEvent).toHaveBeenCalledWith("studio_outbound", {
      product: "eternal-rose",
      platform: "etsy",
      group: "designs",
      kind: "digital",
    });

    const gumroad = screen.getByRole("link", { name: /gumroad: eternal rose/i });
    fireEvent(gumroad, new MouseEvent("auxclick", { bubbles: true, button: 1 }));
    expect(trackEvent).toHaveBeenLastCalledWith("studio_outbound", expect.objectContaining({ platform: "gumroad" }));
    expect(trackEvent).toHaveBeenCalledTimes(2);
  });
});
