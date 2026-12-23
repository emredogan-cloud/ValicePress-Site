import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { createContext, Script } from "node:vm";

import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import type { ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { CHOICE_HOUR, formatHour, hourFor, type LightChoice } from "@/lib/light";
import { STUDIO } from "@/lib/studio";

import { EARLY_STILL_SCRIPT } from "./early-still";
import { Ledge } from "./ledge";
import { LEDGE_ROOMS, onPicture, roomPictures } from "./ledge-rooms";
import { NEW_THINGS, NewThings } from "./new-things";

vi.mock("next/link", () => ({
  // `prefetch` is a next/link prop, not an <a> attribute.
  default: ({ href, children, prefetch, ...rest }: { href: string; children: ReactNode; prefetch?: boolean | null }) => (
    <a href={href} data-prefetch={String(prefetch ?? "auto")} {...rest}>
      {children}
    </a>
  ),
}));
const createScene = vi.hoisted(() => vi.fn());
vi.mock("./ledge-scene", () => ({ createScene }));

const ROOT = path.resolve(__dirname, "../../../..");
const PUBLIC = path.join(ROOT, "public");
const ROUTES = {
  books: { main: { label: "See all 54 books", href: "/books" }, also: { label: "Walk through the 3D library", href: "/library" } },
  objects: { main: { label: "See all 23 designs", href: "/studio" } },
  shirts: { main: { label: "See the 22 shirts", href: "/shirts" } },
};

// ---------------------------------------------------------------------------
// The words: every link leads somewhere, and what they say is so
// ---------------------------------------------------------------------------

describe("the ledge's words", () => {
  const catalogue = readFileSync(path.join(ROOT, "scripts/catalog/valice-catalog.mjs"), "utf8");
  const book = (slug: string) => {
    const from = catalogue.indexOf(`slug: "${slug}"`);
    return from < 0 ? "" : catalogue.slice(from, from + 1500);
  };
  const products = new Map(STUDIO.products.map((p) => [p.slug, p]));
  const capsule = new Set(STUDIO.capsule.designs.map((d) => d.slug));

  it("every thing on the ledge, and every new thing, links to a page that exists, a shirt to its place on the shirts page", () => {
    const links = [...LEDGE_ROOMS.flatMap((r) => r.things), ...NEW_THINGS];
    expect(links.length).toBeGreaterThan(10);
    for (const { name, href } of links) {
      const [page, anchor] = href.split("#");
      if (page === "/shirts") expect(capsule.has(anchor), `${name}: ${href}`).toBe(true);
      else if (page.startsWith("/studio/")) expect(products.has(page.replace("/studio/", "")), `${name}: ${href}`).toBe(true);
      else expect(book(page.replace("/books/", "")), `${name}: ${href}`).toMatch(/websiteStatus: "published"/);
    }
  });

  it("the notes under the names agree with the catalogue and the studio's own data", () => {
    const notes = Object.fromEntries(LEDGE_ROOMS.flatMap((r) => r.things).map((t) => [t.name, t.note]));
    expect([notes["Kwaidan"], book("kwaidan")]).toEqual(["Lafcadio Hearn", expect.stringContaining('"lafcadio-hearn"')]);
    expect([notes["Codex Mythologica"], book("codex-mythologica")]).toEqual(["76 myths", expect.stringContaining("76 Myths")]);
    expect([notes["World Myths"], book("the-great-book-of-world-myths")]).toEqual(["ages 8 to 12", expect.stringContaining("Ages 8–12")]);
    expect([notes["Crown Collection"], products.get("crown-collection")!.tagline]).toEqual(["four vases and a bowl", expect.stringMatching(/^Four .*vases plus a footed bowl/)]);
    expect([notes["Cathedral Light"], products.get("cathedral-light")!.tagline]).toEqual(["LED lantern", expect.stringContaining("LED candles only")]);
    expect([notes["Gallery Frames"], products.get("gothic-gallery-frames")!.summary]).toEqual(["three sizes", expect.stringContaining("set of three")]);
  });

  it("promises nothing the studio page does not: no price, and the shirts are not on sale", () => {
    const words = JSON.stringify([LEDGE_ROOMS, NEW_THINGS]);
    expect(words).not.toMatch(/\$|€|%|free|sale(?! yet)/i);
    expect(LEDGE_ROOMS.find((r) => r.key === "shirts")!.text).toMatch(/not on sale yet/);
  });
});

// ---------------------------------------------------------------------------
// The pictures
// ---------------------------------------------------------------------------

describe("the ledge's pictures", () => {
  it("are all there: both sizes of every map, the stills of both lights, the cut-outs", () => {
    const files = [
      ...[true, false].flatMap((small) => Object.values(roomPictures(small)).flatMap((r) => Object.values(r))),
      ...["day", "night"].flatMap((l) => ["", "-tall", "-lit", "-lit-tall"].map((k) => `/images/home/ledge/${l}${k}.webp`)),
      ...NEW_THINGS.flatMap((t) => [`/images/home/new/${t.picture}-400.webp`, `/images/home/new/${t.picture}-720.webp`]),
    ].filter((f): f is string => f !== null);
    expect(files.length).toBeGreaterThan(40);
    for (const f of files) expect(existsSync(path.join(PUBLIC, f)), f).toBe(true);
  });

  it("puts every name on the ledge's front, inside the picture", () => {
    for (const thing of LEDGE_ROOMS.flatMap((r) => r.things)) {
      const [x, y] = onPicture(thing.x, -2.1, 1.55);
      expect(x, thing.name).toBeGreaterThan(0.4);
      expect(x, thing.name).toBeLessThan(0.95);
      expect(y, thing.name).toBeCloseTo(0.9, 1);
    }
  });

  it("the cut-outs are described by the name beside them, not twice", () => {
    render(<NewThings />);
    const items = within(screen.getByRole("region", { name: "New on the ledge" })).getAllByRole("listitem");
    expect(items).toHaveLength(NEW_THINGS.length);
    for (const li of items) expect(li.querySelector("img")!.getAttribute("alt")).toBe("");
    cleanup();
  });
});

// ---------------------------------------------------------------------------
// The first screen
// ---------------------------------------------------------------------------

describe("<Ledge>", () => {
  const scene = { setHour: vi.fn(), setRoom: vi.fn(async () => {}), lean: vi.fn(), hold: vi.fn(), rest: vi.fn(), destroy: vi.fn() };
  const media: Record<string, boolean> = {};
  const stage = () => document.querySelector("[data-stage]")!.getAttribute("data-stage");
  const quiet = () => act(async () => void (await vi.advanceTimersByTimeAsync(3000)));

  beforeEach(() => {
    vi.useFakeTimers();
    vi.stubGlobal("matchMedia", (query: string) => ({ matches: media[query] ?? false, addEventListener() {}, removeEventListener() {} }));
    window.localStorage.clear();
    createScene.mockReset().mockResolvedValue(scene);
    Object.values(scene).forEach((f) => f.mockClear());
  });
  afterEach(() => {
    cleanup();
    for (const k of Object.keys(media)) delete media[k];
    vi.unstubAllGlobals();
    vi.useRealTimers();
  });

  const line = (name: string) => screen.getByRole("button", { name });

  it("is an accordion with one line always open, and the open line decides what stands on the ledge", async () => {
    render(<Ledge routes={ROUTES} />);
    await quiet();
    expect(line("Objects to print").getAttribute("aria-expanded")).toBe("true");
    const names = () => within(screen.getByRole("list", { name: "On the ledge" })).getAllByRole("link").map((a) => a.getAttribute("href"));
    expect(names()).toContain("/studio/crown-collection");

    fireEvent.click(line("Books to read"));
    expect(["Books to read", "Objects to print", "Shirts to wear"].map((n) => line(n).getAttribute("aria-expanded"))).toEqual(["true", "false", "false"]);
    expect(names()).toEqual(["/books/kwaidan", "/books/codex-mythologica", "/books/the-great-book-of-world-myths"]);
    expect(scene.setRoom).toHaveBeenLastCalledWith("books");

    fireEvent.click(line("Books to read"));
    expect(line("Books to read").getAttribute("aria-expanded"), "pressing the open line keeps it open").toBe("true");
    expect(document.getElementById(line("Books to read").getAttribute("aria-controls")!)!.querySelector('a[href="/library"]')).not.toBeNull();
  });

  it("asks for the scene only once the page is quiet, with the phone's maps on a phone", async () => {
    media["(max-width: 600px)"] = true;
    render(<Ledge routes={ROUTES} />);
    expect(createScene).not.toHaveBeenCalled();
    expect(stage()).toBe("waiting");
    await quiet();
    expect(createScene).toHaveBeenCalledTimes(1);
    expect(createScene.mock.calls[0][0].pictures.objects.colour).toMatch(/-s\.webp$/);
    expect(stage()).toBe("drawn");
  });

  it("the slider moves the scene and the page's light together, and the clock takes it back", async () => {
    render(<Ledge routes={ROUTES} />);
    await quiet();
    const slider = screen.getByRole("slider", { name: "Time of day" });
    fireEvent.change(slider, { target: { value: "21" } });
    expect(scene.setHour).toHaveBeenLastCalledWith(21);
    expect(document.documentElement.getAttribute("data-light")).toBe("night");
    expect(slider.getAttribute("aria-valuetext")).toBe("21:00");
    fireEvent.click(screen.getByRole("button", { name: "Use my clock" }));
    expect(scene.setHour).toHaveBeenLastCalledWith(hourFor("clock"));
  });

  it("holds the light on a thing while its name is pointed at", async () => {
    render(<Ledge routes={ROUTES} />);
    await quiet();
    const name = screen.getByRole("link", { name: /Gallery Frames/ });
    fireEvent.focus(name);
    expect(scene.hold).toHaveBeenLastCalledWith([3.46, 0.1]);
    fireEvent.blur(name);
    expect(scene.hold).toHaveBeenLastCalledWith(null);
  });

  it.each([
    ["the browser has no WebGL", () => void createScene.mockResolvedValue(null), {}],
    ["a picture fails to load", () => void createScene.mockRejectedValue(new Error("404")), {}],
    ["the visitor asked for less data", () => {}, { "(prefers-reduced-data: reduce)": true }],
  ])("shows the lit still, with the objects' own names, when %s", async (_, arrange, query) => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    arrange();
    Object.assign(media, query);
    render(<Ledge routes={ROUTES} />);
    await quiet();
    expect(stage()).toBe("still");
    expect([...document.querySelectorAll("img")].map((i) => i.getAttribute("src"))).toContain("/images/home/ledge/day-lit.webp");
    fireEvent.click(line("Shirts to wear"));
    expect(line("Shirts to wear").getAttribute("aria-expanded")).toBe("true");
    expect(screen.getByRole("link", { name: /Crown Collection/ })).toBeTruthy();
    if (query["(prefers-reduced-data: reduce)" as keyof typeof query]) expect(createScene).not.toHaveBeenCalled();
  });

  it("lets go of the graphics when the visitor leaves, and gives the page its own ground back", async () => {
    const page = document.createElement("div");
    page.className = "light-page";
    document.body.appendChild(page);
    const view = render(<Ledge routes={ROUTES} />, { container: page });
    await quiet();
    act(() => createScene.mock.calls[0][0].onGround([209, 210, 201]));
    expect(page.style.getPropertyValue("--vp-ground")).toBe("209 210 201");
    view.unmount();
    expect(scene.destroy).toHaveBeenCalledTimes(1);
    expect(page.style.getPropertyValue("--vp-ground")).toBe("");
    page.remove();
  });
});

describe("the first screen as the server sends it", () => {
  const html = renderToStaticMarkup(<Ledge routes={ROUTES} />);

  it("says everything without a script: one h1, three h2, all three ways on, the names", () => {
    expect(html.match(/<h1/g)).toHaveLength(1);
    expect(html.match(/<h2/g)).toHaveLength(3);
    for (const href of ["/books", "/library", "/studio", "/shirts", "/studio/cathedral-light"]) expect(html).toContain(`href="${href}"`);
    expect(html, "without scripts every line is open and the slider is away").toMatch(/<noscript>.*grid-template-rows:1fr.*display:none/);
  });

  it("the still is asked for by a script of its own, in the light it works out itself, on the home page only", () => {
    const run = new Script(EARLY_STILL_SCRIPT);
    const asked = (pathname: string, stored: string, tall: boolean) => {
      const root: Record<string, string> = {};
      const links: object[] = [];
      run.runInContext(
        createContext({
          location: { pathname },
          localStorage: { getItem: () => stored },
          matchMedia: () => ({ matches: tall }),
          document: {
            documentElement: { setAttribute: (k: string, v: string) => (root[k] = v), getAttribute: (k: string) => root[k] ?? null },
            createElement: () => ({}),
            head: { appendChild: (link: object) => links.push(link) },
          },
        }),
      );
      return links;
    };
    for (const [stored, tall, file] of [["day", false, "day"], ["day", true, "day-tall"], ["night", false, "night"], ["night", true, "night-tall"]] as const) {
      expect(asked("/", stored, tall)).toEqual([{ rel: "preload", as: "image", fetchPriority: "high", href: `/images/home/ledge/${file}.webp` }]);
      expect(html, "the picture that is then drawn is the one that was asked for").toContain(`/images/home/ledge/${file}.webp`);
      expect(asked("/books", stored, tall)).toEqual([]);
    }
  });

  it("the slider's own script puts it at the visitor's hour before React arrives, by the same rule as the module", () => {
    const script = [...html.matchAll(/<script[^>]*>([\s\S]*?)<\/script>/g)].map((m) => m[1]).find((s) => s.includes("ledge-hour"))!;
    const slider = { value: 0 };
    const shown = { textContent: "" };
    const now = { minute: 0, stored: null as string | null };
    // One small browser for the whole day; its clock and its storage are turned from here.
    const page = createContext({
      Date: class {
        getHours = () => Math.floor(now.minute / 60);
        getMinutes = () => now.minute % 60;
      },
      localStorage: { getItem: () => now.stored },
      document: { getElementById: (id: string) => (id === "ledge-hour" ? slider : shown) },
    });
    const run = new Script(script);
    for (now.stored of [null, "day", "night"]) {
      for (now.minute = 0; now.minute < 1440; now.minute++) {
        run.runInContext(page);
        const hour = hourFor((now.stored ?? "clock") as LightChoice, new Date(2026, 11, 23, Math.floor(now.minute / 60), now.minute % 60));
        if (slider.value !== hour || shown.textContent !== formatHour(hour)) expect([now, slider.value, shown.textContent]).toEqual([now, hour, formatHour(hour)]);
      }
    }
    expect(slider.value).toBe(CHOICE_HOUR.night);
  });
});
