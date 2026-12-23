/**
 * /shirts as the server sends it, and the one 3D shirt that goes from place to place.
 * The scene is a stand-in: jsdom has no WebGL.
 */
import { act, cleanup, fireEvent, render, within } from "@testing-library/react";
import type { ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { STUDIO } from "@/lib/studio";
import { SHIRT_CLOTH } from "@/lib/studio-shirts";

vi.mock("next/link", () => ({
  // `prefetch` is a next/link prop, not an <a> attribute.
  default: ({ href, children, prefetch, ...rest }: { href: string; children: ReactNode; prefetch?: boolean | null }) => (
    <a href={href} data-prefetch={String(prefetch ?? "auto")} {...rest}>
      {children}
    </a>
  ),
}));
vi.mock("@/components/home/cinematic-header", () => ({ CinematicHeader: () => null }));
vi.mock("@/components/home/home-footer", () => ({ HomeFooter: () => null }));
vi.mock("@/lib/analytics", () => ({ trackEvent: vi.fn() }));
const createShirtScene = vi.hoisted(() => vi.fn());
vi.mock("./shirt-scene", () => ({ createShirtScene }));

import ShirtsPage, { metadata } from "@/app/shirts/page";

const { apparel, capsule } = STUDIO;
const scene = {
  wear: vi.fn(async () => true),
  face: vi.fn(),
  drag: vi.fn(),
  letGo: vi.fn(),
  cloth: vi.fn(),
  only: vi.fn(),
  rest: vi.fn(),
  resize: vi.fn(),
  destroy: vi.fn(),
};
const media: Record<string, boolean> = {};
/** Everything a page watches is in sight at once. */
class Seen {
  constructor(private tell: (entries: { isIntersecting: boolean }[]) => void) {}
  observe() {
    this.tell([{ isIntersecting: true }]);
  }
  disconnect() {}
}
const settle = (ms = 3000) => act(async () => void (await vi.advanceTimersByTimeAsync(ms)));
/** By its address: three drawings of the capsule share their name with a one-sided one. */
const shirt = (slug: string) => within(document.getElementById(slug)!);
const canvases = () => [...document.querySelectorAll("canvas")];

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
  vi.stubGlobal("IntersectionObserver", Seen);
  vi.stubGlobal("ResizeObserver", Seen);
  vi.stubGlobal("matchMedia", (query: string) => ({ matches: media[query] ?? false, addEventListener() {}, removeEventListener() {} }));
  createShirtScene.mockReset().mockResolvedValue(scene);
  Object.values(scene).forEach((f) => f.mockClear());
});
afterEach(() => {
  cleanup();
  for (const k of Object.keys(media)) delete media[k];
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

describe("/shirts as the server sends it", () => {
  const html = renderToStaticMarkup(<ShirtsPage />);
  const page = document.createElement("div");
  page.innerHTML = html;

  it("hangs every design up under its own name, the two-sided ones first", () => {
    expect(page.querySelectorAll("h1")).toHaveLength(1);
    const shown = [...page.querySelectorAll("article")].map((a) => a.id);
    expect(shown.slice(0, capsule.designs.length)).toEqual(capsule.designs.map((d) => d.slug));
    expect([...shown].sort()).toEqual([...capsule.designs, ...apparel].map((d) => d.slug).sort());
    for (const d of [...capsule.designs, ...apparel]) expect(html, d.slug).toContain(d.name.replace(/'/g, "&#x27;"));
  });

  it("sells nothing: no price, no shop, no date, and says that nothing is on sale yet", () => {
    const words = page.textContent!;
    expect(words).toMatch(/None is on sale yet/);
    expect(words).toMatch(/not on Amazon yet, so there is nothing to buy and no date/);
    expect(words).not.toMatch(/[$€£]\s?\d|buy now|add to cart|pre-?order|coming soon/i);
    expect([...page.querySelectorAll("a")].map((a) => a.getAttribute("href")).filter((h) => /^https?:|amazon|etsy/i.test(h ?? ""))).toEqual([]);
  });

  it("says how the drawings were made, and that the shirts are mockups", () => {
    expect(page.textContent).toMatch(/digital mockups, not photographs/);
    expect(page.textContent!.toLowerCase()).toContain(capsule.made.toLowerCase().slice(1));
    expect(JSON.stringify(metadata.openGraph?.images)).toContain("/images/studio/shirts/share.jpg");
  });

  it("asks for an address with the form of the home page, marked with where it came from", () => {
    const form = page.querySelector("#letter form")!;
    expect(form.querySelector('input[type="email"]')).not.toBeNull();
    expect(page.querySelector('a[href="#letter"]')).not.toBeNull();
  });

  it("gives every drawing a sheet of its own that opens without script", () => {
    const openers = [...page.querySelectorAll("button[popovertarget]:not([popovertargetaction])")];
    expect(openers).toHaveLength(capsule.designs.length + apparel.length);
    for (const b of openers) {
      const sheet = [...page.querySelectorAll("[popover]")].find((s) => s.id === b.getAttribute("popovertarget"))!;
      expect(sheet, b.textContent!).toBeTruthy();
      for (const img of sheet.querySelectorAll("img")) expect([img.getAttribute("loading"), Boolean(img.getAttribute("alt"))]).toEqual(["lazy", true]);
    }
  });
});

describe("a shirt in hand", () => {
  it("the first one turns round and back once, by itself, when the page is quiet", async () => {
    render(<ShirtsPage />);
    expect(createShirtScene).not.toHaveBeenCalled();
    await settle(2600);
    expect(scene.face).toHaveBeenLastCalledWith("front");
    await settle(2400);
    expect(scene.face).toHaveBeenLastCalledWith("back");
    expect(canvases()).toHaveLength(1);
  });

  it("nothing moves by itself for a visitor who asked for less motion, and nothing is fetched where data is saved", async () => {
    media["(prefers-reduced-motion: reduce)"] = true;
    render(<ShirtsPage />);
    await settle(6000);
    expect(createShirtScene).toHaveBeenCalledTimes(1);
    expect(scene.face).not.toHaveBeenCalled();
    cleanup();

    createShirtScene.mockClear();
    media["(prefers-reduced-data: reduce)"] = true;
    render(<ShirtsPage />);
    await settle(6000);
    expect(createShirtScene).not.toHaveBeenCalled();
  });

  it("there is one canvas for the whole rail: it moves to the shirt one reaches for", async () => {
    render(<ShirtsPage />);
    const [one, two] = capsule.designs;
    fireEvent.click(shirt(one.slug).getByRole("radio", { name: "Front" }));
    await settle();
    fireEvent.click(shirt(two.slug).getByRole("radio", { name: "Front" }));
    await settle();
    expect(canvases()).toHaveLength(1);
    expect(document.getElementById(two.slug)!.contains(canvases()[0])).toBe(true);
    expect(document.getElementById(one.slug)!.querySelector("[data-live]"), "the first one is a still again").toBeNull();
    expect(createShirtScene).toHaveBeenCalledTimes(1);
  });

  it("changes its cloth, and shows one ink alone until it is pressed again", async () => {
    render(<ShirtsPage />);
    const design = capsule.designs[0];
    const it_ = shirt(design.slug);
    const other = design.colours.find((c) => !(it_.getByRole("radio", { name: c }) as HTMLInputElement).checked)!;
    fireEvent.click(it_.getByRole("radio", { name: other }));
    await settle();
    expect(scene.cloth).toHaveBeenLastCalledWith(SHIRT_CLOTH[other]);

    const ink = within(it_.getByRole("group", { name: /^One ink of/ })).getAllByRole("button")[0];
    fireEvent.click(ink);
    await settle();
    expect(ink.getAttribute("aria-pressed")).toBe("true");
    expect(scene.only.mock.calls.at(-1)![0]).toMatch(/^#/);
    fireEvent.click(ink);
    await settle();
    expect(ink.getAttribute("aria-pressed")).toBe("false");
    expect(scene.only).toHaveBeenLastCalledWith(null);
  });

  it("without WebGL the stills do the turning, and the inks are out of reach", async () => {
    createShirtScene.mockResolvedValue(null);
    render(<ShirtsPage />);
    await settle();
    const design = capsule.designs[0];
    const it_ = shirt(design.slug);
    fireEvent.click(it_.getByRole("radio", { name: "Front" }));
    await settle();
    expect((it_.getByRole("radio", { name: "Front" }) as HTMLInputElement).checked).toBe(true);
    expect(canvases()).toHaveLength(0);
    expect(document.querySelector("[data-flat]")).not.toBeNull();
    for (const b of within(it_.getByRole("group", { name: /^One ink of/ })).getAllByRole("button")) expect((b as HTMLButtonElement).disabled).toBe(true);
  });

  it("lets the graphics go when the visitor leaves", async () => {
    const { unmount } = render(<ShirtsPage />);
    await settle();
    unmount();
    expect(scene.destroy).toHaveBeenCalledTimes(1);
  });
});
