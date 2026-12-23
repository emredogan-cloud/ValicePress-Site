// @vitest-environment jsdom
import { existsSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";

import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const quiet = vi.hoisted(() => ({ run: [] as (() => void)[] }));
vi.mock("@/lib/when-quiet", () => ({
  whenQuiet: (run: () => void) => {
    quiet.run.push(run);
    return () => {};
  },
}));
const events = vi.hoisted(() => ({ sent: [] as [string, unknown][] }));
vi.mock("@/lib/analytics", () => ({ trackEvent: (event: string, props: unknown) => events.sent.push([event, props]) }));

import { MailLink } from "@/components/contact/mail-link";
import { TOPICS, Topics } from "@/components/contact/topics";
import { askedEarly } from "@/components/media/early-still.testing";

import { PressFilm } from "./press-film";
import { RoseWindow } from "./rose-window";
import { DRAWING, ROSE_SIZES, ROSE_WIDTHS, roseWindow } from "./rose-window-files";

const PUBLIC = join(process.cwd(), "public");
const weight = (path: string) => statSync(join(PUBLIC, path)).size;

/** The clock the page's animation frames run on. */
let frames: FrameRequestCallback[] = [];
let now = 0;
function pass(ms: number) {
  for (const end = now + ms; now < end; ) {
    now += 16;
    const due = frames;
    frames = [];
    act(() => due.forEach((frame) => frame(now)));
  }
}

function open({ calm }: { calm: boolean }) {
  vi.stubGlobal("matchMedia", () => ({ matches: calm }));
  const { container } = render(<RoseWindow />);
  const stage = container.firstElementChild as HTMLElement;
  const slider = screen.getByRole<HTMLInputElement>("slider");
  return { stage, slider, flat: () => Number(stage.style.getPropertyValue("--c") || Number.NaN) };
}

beforeEach(() => {
  quiet.run = [];
  events.sent = [];
  frames = [];
  now = 1000;
  vi.stubGlobal("requestAnimationFrame", (frame: FrameRequestCallback) => frames.push(frame));
  vi.stubGlobal("cancelAnimationFrame", () => (frames = []));
  vi.stubGlobal(
    "ResizeObserver",
    class {
      observe() {}
      disconnect() {}
    },
  );
  const pen = { clearRect() {}, drawImage() {} };
  vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(pen as unknown as ReturnType<HTMLCanvasElement["getContext"]>);
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("the window under its drawing", () => {
  it("rolls half way back once the page is quiet, by itself and once", () => {
    const { flat } = open({ calm: false });
    expect(frames, "nothing moves while the page loads").toHaveLength(0);
    act(() => quiet.run.forEach((run) => run()));
    pass(900);
    expect(flat()).toBeGreaterThan(100);
    expect(flat()).toBeLessThan(192);
    pass(1400);
    expect(flat()).toBe(100);
    expect(frames, "and then it rests").toHaveLength(0);
  });

  it("follows the hand, and leaves its own movement out once it was touched", () => {
    const { slider, flat } = open({ calm: false });
    fireEvent.input(slider, { target: { value: "0" } });
    expect(slider.getAttribute("aria-valuetext")).toBe("The drawing is rolled up");
    pass(1200);
    expect(flat()).toBe(0);
    act(() => quiet.run.forEach((run) => run()));
    pass(2200);
    expect(flat(), "a visitor's own choice stays").toBe(0);
    fireEvent.input(slider, { target: { value: "210" } });
    expect(slider.getAttribute("aria-valuetext")).toBe("The drawing covers the piece");
  });

  it("with reduced motion it stands still, and still obeys", () => {
    const { slider, flat } = open({ calm: true });
    act(() => quiet.run.forEach((run) => run()));
    expect(frames).toHaveLength(0);
    fireEvent.input(slider, { target: { value: "150" } });
    expect(flat()).toBe(150);
    expect(frames).toHaveLength(0);
    expect(slider.getAttribute("aria-valuetext")).toBe("Rolled back 29%");
  });

  it("says what it is before any script, in both lights, with files that exist", () => {
    const html = renderToStaticMarkup(<RoseWindow />);
    expect(html).toContain('aria-label="Lay the drawing over the piece"');
    expect(html).toContain("3D render.");
    expect(html).toMatch(/<noscript>.*--c:100/);
    for (const light of ["day", "night"] as const) {
      expect(html).toContain(roseWindow(light));
      for (const width of ROSE_WIDTHS) expect(weight(`/images/about/rose-window-${light}-${width}.avif`), `${light} ${width}`).toBeLessThan(90 * 1024);
      expect(existsSync(join(PUBLIC, `/images/about/rose-window-${light}-1120.webp`))).toBe(true);
    }
    expect(readFileSync(join(PUBLIC, DRAWING), "utf8")).toMatch(/^<svg /);
  });

  it("is asked for by the head's own script, in the light it works out, by the same names", () => {
    for (const light of ["day", "night"] as const) {
      expect(askedEarly("/about", light)).toEqual([
        { rel: "preload", as: "image", fetchPriority: "high", type: "image/avif", imageSizes: ROSE_SIZES, imageSrcset: roseWindow(light) },
      ]);
    }
    expect(askedEarly("/contact", "day")).toEqual([]);
  });
});

describe("the film about the press", () => {
  it("is not fetched until somebody asks for it, and is counted when it plays", () => {
    const { container } = render(<PressFilm />);
    expect(container.innerHTML).not.toMatch(/video|mp4|poster/);
    fireEvent.click(screen.getByRole("button", { name: "Watch the film about the press" }));
    const film = container.querySelector("video")!;
    expect(film.getAttribute("aria-label")).toMatch(/No sound/);
    expect(film.hasAttribute("controls")).toBe(true);
    for (const source of film.querySelectorAll("source")) expect(existsSync(join(PUBLIC, source.getAttribute("src")!)), source.src).toBe(true);
    fireEvent.play(film);
    expect(events.sent).toEqual([["brand_film_play", { page: "about" }]]);
  });
});

describe("our address", () => {
  it("is marked so that Cloudflare leaves it alone, and is still an ordinary link", () => {
    const html = renderToStaticMarkup(<MailLink subject={'A "test" & more'} label="Write to us" className="x" />);
    expect(html).toMatch(/<!--email_off--><a href="mailto:hello@valicepress\.com\?subject=A%20%22test%22%20%26%20more" class="x">Write to us<\/a><!--\/email_off-->/);
  });

  it("stands large over three topics, each with its subject", () => {
    render(<Topics level="h2" />);
    expect(screen.getByRole("link", { name: "hello@valicepress.com" }).getAttribute("href")).toBe("mailto:hello@valicepress.com");
    expect(screen.getAllByRole("heading", { level: 2 }).map((h) => h.textContent)).toEqual(TOPICS.map((topic) => topic.title));
    for (const topic of TOPICS) {
      const href = screen.getByRole("link", { name: topic.action }).getAttribute("href")!;
      expect(new URL(href).searchParams.get("subject")).toBe(topic.subject);
    }
  });
});
