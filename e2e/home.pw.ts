import { expect, test, type Page } from "@playwright/test";

import { clippedContent, horizontalOverflow, isMobileProject } from "./helpers";

/**
 * The home page's first screen, "the ledge", at the sizes people actually have.
 *
 * What is asserted is geometry, because that is what breaks: the names stand under
 * the things in a picture that is cropped differently at every size, the words stand
 * on the wall beside them, and the slider stands on the ledge's front. None of them
 * may touch another, leave the screen, or hide behind the header.
 */

const SIZES: ReadonlyArray<readonly [number, number]> = [
  [320, 640],
  [360, 740],
  [375, 667],
  [390, 844],
  [393, 852],
  [412, 915],
  [640, 900],
  [768, 1024],
  [820, 1180],
  [844, 390],
  [932, 430],
  [1024, 768],
  [1180, 820],
  [1280, 720],
  [1366, 768],
  [1440, 900],
  [1920, 1080],
  [2560, 1440],
];

interface Rect {
  what: string;
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}

const touch = (a: Rect, b: Rect, slack = 1) => a.x0 < b.x1 - slack && a.x1 > b.x0 + slack && a.y0 < b.y1 - slack && a.y1 > b.y0 + slack;

/** Where the glyphs are (not the block's full width), one rectangle for each element. */
function glyphs(page: Page, selector: string): Promise<Rect[]> {
  return page.evaluate((sel) => {
    const out: { what: string; x0: number; y0: number; x1: number; y1: number }[] = [];
    for (const el of Array.from(document.querySelectorAll<HTMLElement>(sel))) {
      if (el.offsetParent === null || getComputedStyle(el).visibility === "hidden") continue;
      const range = document.createRange();
      range.selectNodeContents(el);
      const lines = Array.from(range.getClientRects()).filter((r) => r.width > 1 && r.height > 1);
      if (lines.length)
        out.push({
          what: (el.textContent ?? "").trim().slice(0, 40),
          x0: Math.min(...lines.map((r) => r.left)),
          y0: Math.min(...lines.map((r) => r.top)),
          x1: Math.max(...lines.map((r) => r.right)),
          y1: Math.max(...lines.map((r) => r.bottom)),
        });
    }
    return out;
  }, selector);
}

for (const [w, h] of SIZES) {
  test(`the first screen at ${w}x${h}: everything is on it, and nothing stands on anything else`, async ({ page }) => {
    // The scene's own pictures are never answered: the layout does not depend on them, and drawing them
    // seventeen times without a graphics card would be most of this file's running time.
    await page.route(/\/home\/ledge\/(books|objects|shirts)-/, () => {});
    await page.setViewportSize({ width: w, height: h });
    await page.goto("/", { waitUntil: "load" });
    await page.evaluate(() => document.fonts?.ready);

    // 1. the page is not wider than the window, and nothing in it is cut off
    expect(await horizontalOverflow(page), `overflow at ${w}px`).toBeLessThanOrEqual(0);
    expect(await clippedContent(page), `content cut off by the screen's edge at ${w}px`).toEqual([]);

    // 2. every control in the header is on the screen, with a gutter
    const header = await page.evaluate(() => {
      const bar = document.querySelector("header")!;
      const controls = Array.from(bar.querySelectorAll<HTMLElement>("a, button"))
        .filter((e) => e.offsetParent !== null)
        .map((e) => {
          const r = e.getBoundingClientRect();
          return { what: (e.getAttribute("aria-label") ?? e.textContent ?? "").trim().slice(0, 24), x0: r.left, x1: r.right };
        });
      return { bottom: bar.getBoundingClientRect().bottom, controls };
    });
    expect(header.bottom, "a visible header was found").toBeGreaterThan(40);
    // The brand, the cart and the menu are always there.
    expect(header.controls.length).toBeGreaterThanOrEqual(3);
    // The account control is reserved at the width of the production one, so this is the widest header.
    expect(Math.min(...header.controls.map((c) => c.x0)), `left gutter of the header at ${w}px`).toBeGreaterThanOrEqual(12);
    expect(w - Math.max(...header.controls.map((c) => c.x1)), `right gutter of the header at ${w}px`).toBeGreaterThanOrEqual(12);

    // 3. in every room: the words, the names and the slider keep out of each other's way
    for (const line of ["Books to read", "Shirts to wear", "Objects to print"]) {
      await page.getByRole("button", { name: line }).click();
      await expect(page.getByRole("button", { name: line })).toHaveAttribute("aria-expanded", "true");
      await page.waitForTimeout(80); // reduced motion: the panel is open at once
      await page.evaluate(() => window.scrollTo(0, 0)); // a phone on its side scrolls to the line it presses
      const foot = await page.evaluate(() => document.querySelector("[data-stage]")!.getBoundingClientRect().bottom);
      const names = await glyphs(page, '[aria-label="On the ledge"] a');
      const words = await glyphs(page, "[data-stage] h2 button, [data-stage] [data-open=true] p");
      const clock = await glyphs(page, 'label[for="ledge-hour"], #ledge-hour-shown, #ledge-hour-shown + button');
      expect(names.length, "names on the ledge").toBeGreaterThanOrEqual(2);
      expect(words.length, "words beside it").toBeGreaterThanOrEqual(5);
      expect(clock.length, "the slider's words").toBeGreaterThanOrEqual(2); // on a small landscape screen its label is for screen readers only
      for (const r of [...names, ...words, ...clock]) {
        expect(r.x0, `"${r.what}" left edge at ${w}px`).toBeGreaterThanOrEqual(4);
        expect(r.x1, `"${r.what}" right edge at ${w}px`).toBeLessThanOrEqual(w - 4);
        expect(r.y0, `"${r.what}" is under the header at ${w}x${h}`).toBeGreaterThanOrEqual(header.bottom - 1);
        expect(r.y1, `"${r.what}" is cut off at the ledge's foot at ${w}x${h}`).toBeLessThanOrEqual(foot);
      }
      // The words among themselves are in the page's flow; the names and the slider are placed on the picture.
      const pairs = [...names.flatMap((n, i) => [...names.slice(i + 1), ...words, ...clock].map((o) => [n, o] as const)), ...clock.flatMap((c) => words.map((o) => [c, o] as const))];
      for (const [a, b] of pairs) expect(touch(a, b), `"${a.what}" and "${b.what}" touch at ${w}x${h}, ${line}`).toBe(false);
    }

    // 4. what a finger must hit is big enough to hit
    for (const c of await page.locator('[data-stage] h2 button, [data-stage] [data-open=true] a, #ledge-hour').all()) {
      const box = (await c.boundingBox())!;
      expect(box.height, `${await c.evaluate((e) => (e.textContent || e.id).trim())}: height`).toBeGreaterThanOrEqual(24);
      expect(box.y + box.height, "the slider and the links are whole").toBeLessThanOrEqual(await page.evaluate(() => document.querySelector("[data-stage]")!.getBoundingClientRect().bottom));
    }
  });
}

/**
 * What the first screen asks for, and when. Its largest paint is a still picture of the wall
 * (16 to 30 KB); the scene's code and its pictures come only when the page has loaded.
 */
test.describe("the first screen's downloads", () => {
  test("one still before the page has loaded; the scene's pictures only after it, small ones on a phone", async ({ page }, testInfo) => {
    const asked: { file: string; loaded: boolean }[] = [];
    let loaded = false;
    page.on("load", () => (loaded = true));
    page.on("request", (r) => {
      const file = r.url().split("/images/home/ledge/")[1];
      if (file) asked.push({ file: file.split("?")[0], loaded });
    });
    await page.goto("/", { waitUntil: "load" });
    await expect(page.locator("[data-stage]")).not.toHaveAttribute("data-stage", "waiting", { timeout: 20_000 });
    const stills = asked.filter((a) => /^(day|night)(-tall)?\.webp$/.test(a.file)).map((a) => a.file);
    expect(new Set(stills).size, `one of the four stills: ${stills}`).toBe(1);
    const maps = asked.filter((a) => /^(books|objects|shirts)-/.test(a.file));
    expect(maps.filter((m) => !m.loaded).map((m) => m.file), "maps asked for before the page had loaded").toEqual([]);
    if (maps.length && isMobileProject(testInfo)) expect(maps.every((m) => !/-(colour|normal|window)\.webp$/.test(m.file)), `a phone gets the small maps: ${maps.map((m) => m.file)}`).toBe(true);
  });

  test("the still is asked for while the style sheets are still on their way", async ({ page }) => {
    let asked = () => {};
    const still = new Promise<void>((resolve) => (asked = resolve));
    page.on("request", (r) => /\/ledge\/(day|night)(-tall)?\.webp/.test(r.url()) && asked());
    let waited = true;
    await page.route("**/*.css", async (route) => {
      await Promise.race([still.then(() => (waited = false)), new Promise((resolve) => setTimeout(resolve, 4_000))]);
      await route.continue();
    });
    await page.goto("/", { waitUntil: "load" });
    expect(waited, "the still waited for a style sheet").toBe(false);
  });

  test("nothing moves while the page comes in (layout shift)", async ({ page }) => {
    await page.addInitScript(() => {
      const w = window as unknown as { __shift: number };
      w.__shift = 0;
      try {
        new PerformanceObserver((list) => {
          for (const e of list.getEntries() as unknown as { value: number; hadRecentInput: boolean }[]) if (!e.hadRecentInput) w.__shift += e.value;
        }).observe({ type: "layout-shift", buffered: true });
      } catch {}
    });
    await page.goto("/", { waitUntil: "load" });
    await expect(page.locator("[data-stage]")).not.toHaveAttribute("data-stage", "waiting", { timeout: 20_000 });
    await page.waitForTimeout(600);
    expect(await page.evaluate(() => (window as unknown as { __shift: number }).__shift)).toBeLessThan(0.02);
  });
});

test.describe("day and night", () => {
  for (const choice of ["day", "night"] as const) {
    test(`a visitor who chose ${choice} gets it before the first paint, with that light's still`, async ({ page }) => {
      await page.addInitScript((c) => {
        try {
          localStorage.setItem("valice-light", c);
        } catch {}
        // The attribute at the moment <body> begins: before anything can be painted.
        new MutationObserver((_, o) => {
          if (!document.body) return;
          (window as unknown as { __atBody: string | null }).__atBody = document.documentElement.getAttribute("data-light");
          o.disconnect();
        }).observe(document, { childList: true, subtree: true });
      }, choice);
      await page.goto("/", { waitUntil: "load" });
      expect(await page.evaluate(() => (window as unknown as { __atBody: string | null }).__atBody)).toBe(choice);
      const still = await page.evaluate(() => Array.from(document.querySelectorAll<HTMLImageElement>("[data-stage] picture img")).filter((i) => i.currentSrc && i.offsetParent !== null).map((i) => i.currentSrc.split("/").pop()));
      expect(still.join()).toMatch(new RegExp(`^${choice}(-tall)?\\.webp$`));
    });
  }

  test("the header's switch turns the page, and the choice is still there on the next page", async ({ page }, testInfo) => {
    test.skip(isMobileProject(testInfo), "on a phone the switch is in the menu");
    await page.addInitScript(() => {
      try {
        if (!localStorage.getItem("valice-light")) localStorage.setItem("valice-light", "day");
      } catch {}
    });
    await page.goto("/", { waitUntil: "load" });
    const ground = () => page.evaluate(() => getComputedStyle(document.querySelector(".light-page")!).backgroundColor);
    const before = await ground();
    await page.locator("header [data-light-control]").first().click();
    await expect(page.locator("html")).toHaveAttribute("data-light", "night");
    await expect.poll(ground).not.toBe(before);
    await page.goto("/", { waitUntil: "load" });
    await expect(page.locator("html")).toHaveAttribute("data-light", "night");
  });
});

/**
 * What lies below the first screen, and when it is asked for.
 *
 * The shelf's twelve covers (~550 kB) are far below it, and on a slow link Chrome widens `loading="lazy"` far enough
 * to fetch them beside the first picture. They are asked for when they are about to be SEEN (`<ImageDeferrer>`), and
 * so is the brand film's poster (173 kB) on the About page (`<AmbientVideo>`), which is a thing a browser test can
 * see: the requests.
 */
test.describe("home — the pictures below the fold are asked for when they are about to be seen", () => {
  test("a phone requests none of them at load, and gets them, decoded, when it scrolls to the shelf", async ({ page }, testInfo) => {
    test.skip(!isMobileProject(testInfo), "on a desktop screen the shelf is already within reach of the first screen");
    const covers: string[] = [];
    page.on("request", (r) => {
      if (r.url().includes("/images/books/thumb/")) covers.push(r.url());
    });
    await page.goto("/", { waitUntil: "load" });
    await page.waitForTimeout(1500);
    expect(covers, "the shelf's covers before the shelf is near").toEqual([]);

    await page.locator("#shelf-heading").scrollIntoViewIfNeeded();
    await expect.poll(() => covers.length, { timeout: 15_000, message: "covers requested once the shelf is on the screen" }).toBeGreaterThan(1);
    await expect
      .poll(
        () =>
          page.evaluate(() => {
            const vw = innerWidth;
            return Array.from(document.querySelectorAll<HTMLImageElement>('section[aria-labelledby="shelf-heading"] ul:not([aria-hidden]) img'))
              .filter((i) => {
                const r = i.getBoundingClientRect();
                return r.right > 0 && r.left < vw;
              })
              .every((i) => i.complete && i.naturalWidth > 100);
          }),
        { timeout: 15_000, message: "every cover on the screen has decoded" },
      )
      .toBe(true);
  });

  test("the shelf's covers arrive on every screen once it is near", async ({ page }) => {
    test.setTimeout(90_000);
    await page.goto("/", { waitUntil: "load" });
    await page.locator("#shelf-heading").scrollIntoViewIfNeeded();
    await expect
      .poll(() => page.evaluate(() => Array.from(document.querySelectorAll<HTMLImageElement>('section[aria-labelledby="shelf-heading"] ul:not([aria-hidden]) img')).filter((i) => i.naturalWidth > 100).length), { timeout: 20_000 })
      .toBeGreaterThan(2);
  });

  test("with JavaScript off, the real files are in the page", async ({ browser, baseURL }) => {
    const ctx = await browser.newContext({ javaScriptEnabled: false, baseURL });
    const page = await ctx.newPage();
    await page.goto("/", { waitUntil: "load" });
    // A browser with scripting off parses <noscript> children as live elements.
    const live = await page.locator('section[aria-labelledby="shelf-heading"] ul:not([aria-hidden]) img[src*="/images/books/thumb/"]').count();
    expect(live, "real cover <img>s are live when scripting is off").toBeGreaterThan(2);
    // ...and the first screen says everything: all three lines are open, and the slider, which could do nothing, is away.
    for (const href of ["/books", "/studio#designs", "/studio#capsule"]) await expect(page.locator(`[data-stage] p a[href="${href}"]`)).toBeVisible();
    await expect(page.locator("#ledge-hour")).toBeHidden();
    await ctx.close();
  });
});
