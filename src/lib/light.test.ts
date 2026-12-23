import { readFileSync } from "node:fs";
import path from "node:path";
import { createContext, Script } from "node:vm";

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { contrast, groundFor, skyAt, windowPath, type Rgb } from "@/components/home/ledge/ledge-light";

import * as light from "./light";
import { CHOICE_HOUR, clockHour, formatHour, hourFor, LIGHT_KEY, LIGHT_SCRIPT, lightAt, NIGHTFALL } from "./light";

/** 23 December 2026 at a given minute of the day, in the local time the visitor's clock shows. */
const at = (minute: number) => new Date(2026, 11, 23, Math.floor(minute / 60), minute % 60);

// ---------------------------------------------------------------------------
// The palette
// ---------------------------------------------------------------------------

const css = readFileSync(path.resolve(__dirname, "../app/light.css"), "utf8");
/** The first block after a selector that opens it. */
const block = (sheet: string, selector: string) => {
  const from = sheet.indexOf(selector);
  expect(from, selector).toBeGreaterThanOrEqual(0);
  return sheet.slice(from, sheet.indexOf("}", from));
};
const day = tokens(block(css, ":root,\n.on-stone {"));
const night = { ...day, ...tokens(block(css, ':root[data-light="night"],\n')) };
/** A product's own page: the glass of the window as the ground. */
const glassDay = { ...day, ...tokens(block(css, ":root:has(.layer-page),\n")) };
const glassNight = { ...glassDay, ...tokens(block(css, ':root[data-light="night"]:has(.layer-page),\n')) };

function tokens(block: string): Record<string, Rgb> {
  return Object.fromEntries([...block.matchAll(/--vp-([a-z-]+): (\d+) (\d+) (\d+);/g)].map((m) => [m[1], [+m[2], +m[3], +m[4]] as Rgb]));
}

/** `color-mix(in srgb, ground, #000 n%)`: the footer. */
const darker = (c: Rgb, by: number) => c.map((v) => v * (1 - by)) as Rgb;
const mix = (a: Rgb, b: Rgb, share: number) => a.map((v, k) => v * (1 - share) + b[k] * share) as Rgb;

describe("the palette can be read, by day and by night (WCAG AA, 4.5:1)", () => {
  for (const [name, t, plinth] of [["day", day, 0.09], ["night", night, 0.26]] as const) {
    it(`${name}: every text colour on the ground, the panels and the footer`, () => {
      const grounds = { ground: t.ground, surface: t.surface, panel: t.panel, footer: darker(t.ground, plinth) };
      for (const [where, ground] of Object.entries(grounds)) {
        for (const text of ["ink", "ink-mid", "ink-soft", "ink-faint", "glow"]) {
          expect(contrast(t[text], ground), `${name}: ${text} on ${where}`).toBeGreaterThanOrEqual(4.5);
        }
      }
      expect(contrast(t.ink, t.ground), `${name}: body text`).toBeGreaterThanOrEqual(7);
    });

    it(`${name}: text on a button, at rest and under the pointer in every room`, () => {
      for (const fill of ["ink", "glow", "ruby", "mauve"]) expect(contrast(t["on-ink"], t[fill]), `${name}: on-ink on ${fill}`).toBeGreaterThanOrEqual(4.5);
      expect(contrast(t["on-glow"], t.glow), `${name}: on-glow on glow`).toBeGreaterThanOrEqual(4.5);
    });
  }

  for (const [name, t] of [["day", glassDay], ["night", glassNight]] as const) {
    it(`a product's page, ${name}: every text colour on the glass, on the band under it and on the footer`, () => {
      expect(t.ground, "its own ground, not the stone's").not.toEqual(name === "day" ? day.ground : night.ground);
      const grounds = { ground: t.ground, band: mix(t.ground, t["ground-deep"], 0.45), panel: t.panel, footer: darker(t.ground, 0.26) };
      for (const [where, ground] of Object.entries(grounds)) {
        for (const text of ["ink", "ink-mid", "ink-soft", "ink-faint"]) expect(contrast(t[text], ground), `${text} on ${where}`).toBeGreaterThanOrEqual(4.5);
        // Lines, marks and the chosen name's underline: 3:1 is what they need.
        expect(contrast(t.glow, ground), `glow on ${where}`).toBeGreaterThanOrEqual(3);
      }
      expect(contrast(t["on-ink"], t.ink), "the first shop button").toBeGreaterThanOrEqual(7);
    });
  }

  it("the wall of /studio and /shirts: ink on the stone and on the ledge's front, by day and by night", () => {
    const wall = readFileSync(path.resolve(__dirname, "../components/studio/wall/studio-wall.module.css"), "utf8");
    const shirts = readFileSync(path.resolve(__dirname, "../components/shirts/shirts.module.css"), "utf8");
    const stones = (sheet: string, selector: string) =>
      Object.fromEntries([...block(sheet, selector).matchAll(/--(stone|ledge-front): (\d+) (\d+) (\d+);/g)].map((m) => [m[1], [+m[2], +m[3], +m[4]] as Rgb]));
    for (const [t, by] of [[day, stones(wall, ".wall {")], [night, stones(wall, ':root[data-light="night"] .wall {')]] as const) {
      // The texture takes the stone down to about two thirds of this at its deepest joint.
      expect(contrast(t.ink, by.stone)).toBeGreaterThanOrEqual(7);
      expect(contrast(t.ink, by["ledge-front"])).toBeGreaterThanOrEqual(6);
    }
    expect(stones(shirts, ".wall {").stone, "one wall, two pages").toEqual(stones(wall, ".wall {").stone);
    expect(stones(shirts, ':root[data-light="night"] .wall {').stone).toEqual(stones(wall, ':root[data-light="night"] .wall {').stone);
  });

  it("the ground the scene hands to the page keeps text readable at every hour, whatever the stone looks like", () => {
    // Read off the wall at several hours: bright noon, orange sunset, blue dusk.
    for (const stone of [[190, 194, 186], [176, 176, 160], [150, 120, 96], [104, 92, 104]] as Rgb[]) {
      const ground = groundFor(stone, "day");
      expect(contrast(day.ink, ground), String(stone)).toBeGreaterThanOrEqual(8);
      expect(contrast(day["ink-soft"], ground), String(stone)).toBeGreaterThanOrEqual(4.5);
    }
    expect(groundFor([20.4, 27.6, 42], "night")).toEqual([20, 28, 42]);
  });
});

// ---------------------------------------------------------------------------
// Day or night
// ---------------------------------------------------------------------------

const HEAD = new Script(LIGHT_SCRIPT);
const visitor = { minute: 0, stored: null as string | null, blocked: false, shown: null as string | null };
// One small browser; its clock and its storage are turned from here.
const page = createContext({
  Date: class {
    getHours = () => Math.floor(visitor.minute / 60);
    getMinutes = () => visitor.minute % 60;
  },
  localStorage: {
    getItem: () => {
      if (visitor.blocked) throw new Error("blocked");
      return visitor.stored;
    },
  },
  document: { documentElement: { setAttribute: (_: string, value: string) => void (visitor.shown = value) } },
});

/** What the script in <head> shows to a visitor at this minute, with this in storage. */
function head(minute: number, stored: string | null, blocked = false): string | null {
  Object.assign(visitor, { minute, stored, blocked, shown: null });
  HEAD.runInContext(page);
  return visitor.shown;
}

describe("day or night", () => {
  it("the script in <head> and the module agree at every minute of the day", () => {
    for (let m = 0; m < 1440; m++) expect(head(m, null), formatHour(m / 60)).toBe(lightAt(hourFor("clock", at(m))));
  });

  it("is night from 18:22 until 5 in the morning", () => {
    const by = (h: number, m = 0) => lightAt(hourFor("clock", at(h * 60 + m)));
    expect([by(4, 59), by(5), by(12), by(18, 21), by(18, 22), by(23), by(0)]).toEqual(["night", "day", "day", "day", "night", "night", "night"]);
  });

  it("a choice made with the switch wins over the clock; anything else in storage is ignored", () => {
    expect(head(180, "day")).toBe("day");
    expect(head(720, "night")).toBe("night");
    expect(head(720, "purple")).toBe("day");
    expect(head(180, "day", true), "storage blocked: the clock").toBe("night");
    expect([lightAt(CHOICE_HOUR.day), lightAt(CHOICE_HOUR.night)]).toEqual(["day", "night"]);
  });

  it("the scene's hour stays between 7 and 22, and the small hours keep the evening", () => {
    expect([3, 4.99, 5, 6.5, 7, 13.25, 22, 23.9].map((h) => hourFor("clock", at(Math.round(h * 60))))).toEqual([22, 22, 7, 7, 7, 13.25, 22, 22]);
    expect(clockHour(at(630))).toBe(10.5);
    expect([7, 10.4, 20.6, 9 + 59.6 / 60].map(formatHour)).toEqual(["7:00", "10:24", "20:36", "10:00"]);
  });

  it("the window's light crosses the wall from right to left and is gone from the sky by nightfall", () => {
    const xs = [7, 10, 13, 16, 19].map((h) => windowPath(h)[0]);
    expect([...xs].sort((a, b) => b - a)).toEqual(xs);
    const warmth = (h: number) => skyAt(h).sun[0] - skyAt(h).sun[2];
    expect(warmth(12), "warm sun").toBeGreaterThan(0);
    expect(warmth(NIGHTFALL + 1.7), "blue moon").toBeLessThan(0);
    expect(skyAt(12).candle).toBe(0);
    expect(skyAt(21).candle).toBeGreaterThan(1);
  });
});

// ---------------------------------------------------------------------------
// The store
// ---------------------------------------------------------------------------

describe("the light store", () => {
  let store: typeof light;
  const shown = () => document.documentElement.getAttribute("data-light");

  beforeEach(async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(at(600)); // 10:00
    window.localStorage.clear();
    document.documentElement.removeAttribute("data-light");
    vi.resetModules();
    store = await import("./light");
  });
  afterEach(() => vi.useRealTimers());

  it("follows the clock: the page turns to night at dusk, and back in the morning", () => {
    const heard = vi.fn();
    const stop = store.subscribeLight(heard);
    store.followClock();
    expect(shown()).toBe("day");
    vi.setSystemTime(at(19 * 60));
    store.followClock();
    expect(shown()).toBe("night");
    expect(heard).toHaveBeenCalled();
    expect(store.readLight()).toEqual({ choice: "clock", hour: 19, byHand: false });
    stop();
  });

  it("keeps a choice, and forgets it when the clock is asked for", () => {
    store.chooseLight("night");
    expect([shown(), window.localStorage.getItem(LIGHT_KEY), store.readLight().hour]).toEqual(["night", "night", CHOICE_HOUR.night]);
    store.followClock();
    expect(shown(), "the clock does not overrule a choice").toBe("night");
    store.chooseLight("clock");
    expect([shown(), window.localStorage.getItem(LIGHT_KEY), store.readLight().hour]).toEqual(["day", null, 10]);
  });

  it("the slider's hour turns the page with it, is not stored, and holds until the switch or the clock is used", () => {
    store.showHour(21);
    expect([shown(), window.localStorage.getItem(LIGHT_KEY), store.readLight().byHand]).toEqual(["night", null, true]);
    store.followClock();
    expect(store.readLight().hour).toBe(21);
    store.chooseLight("clock");
    expect(store.readLight()).toEqual({ choice: "clock", hour: 10, byHand: false });
  });

  it("hears a choice made in another tab", () => {
    const stop = store.subscribeLight(() => {});
    store.followClock();
    window.localStorage.setItem(LIGHT_KEY, "night");
    window.dispatchEvent(new StorageEvent("storage", { key: LIGHT_KEY, newValue: "night" }));
    expect(shown()).toBe("night");
    stop();
  });
});
