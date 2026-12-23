import { expect, test, type Page } from "@playwright/test";

import { clippedContent, expectTouchTarget, horizontalOverflow, isMobileProject } from "./helpers";

/**
 * /studio, a product's page and /shirts at the sizes people actually have: nothing leaves
 * the window, no words stand on other words, and what a hand or a keyboard can reach
 * works. Where the browser has no WebGL the same pages show stills, so no test here
 * asks for a scene; the ones that use it say so.
 */
const SIZES: ReadonlyArray<readonly [number, number]> = [
  [320, 640],
  [360, 740],
  [393, 852],
  [640, 900],
  [768, 1024],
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
/** One of each kind: a set with many pieces, a small one, a print, prints as files, a mug. */
const PRODUCTS = ["crown-collection", "eternal-rose", "gothic-wedding-collection", "rose-window", "cathedral-botanicals", "monogram-mug"];

interface Rect {
  what: string;
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}

/**
 * Where the letters of the elements are, in the document. What a row to swipe has pushed
 * out of sight counts too. A line's own box is a fifth taller above and below than its
 * letters, most of all in Texturina, whose large headings are set close.
 */
function glyphs(page: Page, selector: string): Promise<Rect[]> {
  return page.evaluate((sel) => {
    const out: { what: string; x0: number; y0: number; x1: number; y1: number }[] = [];
    for (const el of Array.from(document.querySelectorAll<HTMLElement>(sel))) {
      if (!el.checkVisibility({ visibilityProperty: true })) continue;
      const range = document.createRange();
      range.selectNodeContents(el);
      const lines = Array.from(range.getClientRects()).filter((r) => r.width > 1 && r.height > 1);
      if (!lines.length) continue;
      out.push({
        what: (el.textContent ?? "").trim().slice(0, 40),
        x0: Math.min(...lines.map((r) => r.left)),
        y0: Math.min(...lines.map((r) => r.top + r.height * 0.2)) + scrollY,
        x1: Math.max(...lines.map((r) => r.right)),
        y1: Math.max(...lines.map((r) => r.bottom - r.height * 0.2)) + scrollY,
      });
    }
    return out;
  }, selector);
}

/** Pairs of words that stand on each other. */
function collisions(list: Rect[], slack = 2): string[] {
  const out: string[] = [];
  list.forEach((a, k) => {
    for (const b of list.slice(k + 1)) {
      if (a.x0 < b.x1 - slack && a.x1 > b.x0 + slack && a.y0 < b.y1 - slack && a.y1 > b.y0 + slack) out.push(`${a.what} | ${b.what}`);
    }
  });
  return out;
}

const words = (list: string[]) => list.filter((what) => !what.startsWith("img"));

async function open(page: Page, path: string) {
  await page.goto(path, { waitUntil: "load" });
  await page.evaluate(() => document.fonts.ready);
}

test("the pages at every size: nothing leaves the window, and no words stand on other words", async ({ page }, info) => {
  test.setTimeout(240_000);
  // The scenes are not part of the layout, and drawing them for every size would be most of the running time.
  await page.route(/\/models\/.*\.bin$/, (route) => route.abort());
  for (const [path, text] of [
    ["/studio", "main h1, main h2, main h3, main h3 + span, main p"],
    ["/shirts", "main h1, main h2, main h3, main h4, main article p, main section > div > p"],
    ...PRODUCTS.map((slug) => [`/studio/${slug}`, "main h1, main h2, main h3, main h3 + span, main p:not([aria-hidden] *, [aria-hidden]), main a[target='_blank'], main label > span"]),
  ]) {
    await open(page, path);
    for (const [width, height] of SIZES) {
      if (isMobileProject(info) && width > 1100) continue;
      await page.setViewportSize({ width, height });
      const where = `${path} at ${width}x${height}`;
      // A new size takes a few frames to reach the media queries and everything measured in them.
      await expect.poll(() => horizontalOverflow(page), where).toBeLessThanOrEqual(0);
      await page.waitForTimeout(150);
      expect(words(await clippedContent(page)), where).toEqual([]);
      expect(collisions(await glyphs(page, text)), where).toEqual([]);
    }
  }
});

test("the wall: every set stands with its picture on the ledge, and opens its own page", async ({ page }) => {
  await open(page, "/studio");
  const sets = await page.evaluate(async () => {
    const out: { id: string; loaded: boolean; foot: number }[] = [];
    for (const li of Array.from(document.querySelectorAll<HTMLElement>("main li[id]"))) {
      const img = li.querySelector<HTMLImageElement>('a[href^="/studio/"] img[src*="/set-"]');
      if (!img) continue;
      img.loading = "eager";
      await img.decode().catch(() => {});
      const stand = img.closest("picture")!.parentElement!.getBoundingClientRect();
      const name = li.querySelector("h3")!.getBoundingClientRect();
      out.push({ id: li.id, loaded: img.naturalWidth > 20, foot: name.top - stand.bottom });
    }
    return out;
  });
  expect(sets.length).toBeGreaterThan(25);
  for (const s of sets) {
    expect(s.loaded, `${s.id}: its picture`).toBe(true);
    // The front edge of the ledge, then the marks, then the name.
    expect(s.foot, `${s.id}: its name is under it`).toBeGreaterThan(8);
    expect(s.foot, `${s.id}: its name is under it`).toBeLessThan(60);
  }
  await page.locator("#crown-collection a").first().click();
  await expect(page).toHaveURL(/\/studio\/crown-collection$/);
  await expect(page.locator("h1")).toHaveText("Crown Collection");
});

test("a product: the shops are on the first screen of a desktop, and a phone finds them above the words", async ({ page }, info) => {
  for (const slug of PRODUCTS) {
    await open(page, `/studio/${slug}`);
    const shop = page.locator('main a[target="_blank"]').first();
    await expectTouchTarget(shop, `${slug}: the first shop`);
    const box = (await shop.boundingBox())!;
    const height = page.viewportSize()!.height;
    if (isMobileProject(info)) {
      const tagline = (await glyphs(page, "main section:first-of-type p")).find((r) => r.y0 > box.y + box.height);
      expect(tagline, `${slug}: the words come after the shops`).toBeTruthy();
    } else {
      expect(box.y + box.height, `${slug}: the first shop`).toBeLessThan(height);
    }
  }
});

test("a product by keyboard: choose a piece, pull it apart, and the words follow", async ({ page }, info) => {
  test.skip(isMobileProject(info), "a keyboard");
  await open(page, "/studio/crown-collection");
  const first = page.getByRole("radio", { name: "Monument" });
  await first.focus();
  await page.keyboard.press("ArrowRight");
  await expect(page.getByRole("radio", { name: "Spire" })).toBeChecked();
  await expect(page.locator("[aria-live]").filter({ hasText: "layers of 0.2 mm" })).toContainText(/^Spire/);
  const stage = page.locator("[data-stage]");
  await expect(stage).toHaveAttribute("data-stage", /drawn|none/, { timeout: 25_000 });
  if ((await stage.getAttribute("data-stage")) === "none") return; // No WebGL here: there is nothing to pull.
  const slider = page.getByRole("slider", { name: "Pull it apart" });
  await slider.focus();
  for (let k = 0; k < 5; k++) await page.keyboard.press("PageUp");
  await expect(slider).toHaveValue("50");
});

test("a product on a slow line: another piece chosen while the first is still coming is the one that is drawn", async ({ page }) => {
  let letGo!: () => void;
  const held = new Promise<void>((done) => (letGo = done));
  let first = true;
  await page.route(/\/models\/studio\/.*\.bin$/, async (route) => {
    if (first) {
      first = false;
      await held;
    }
    await route.continue().catch(() => {}); // It was called off meanwhile.
  });
  await open(page, "/studio/crown-collection");
  const stage = page.locator("[data-stage]");
  await expect.poll(async () => (first ? await stage.getAttribute("data-stage") : "asked"), { timeout: 25_000 }).not.toBe("waiting");
  if (first) return; // No WebGL here: no part is ever asked for.
  await page.locator("label").filter({ hasText: /^Chalice$/ }).click();
  await expect(stage).toHaveAttribute("data-stage", "drawn", { timeout: 15_000 });
  letGo();
  await expect(page.getByText("could not be drawn in 3D")).toHaveCount(0);
  await expect(stage).toHaveAttribute("data-stage", "drawn");
});

test("the rows of shirts can be swiped with a finger that starts on a shirt", async ({ page, browserName }, info) => {
  test.skip(!isMobileProject(info) || browserName !== "chromium", "touch");
  await open(page, "/shirts");
  const row = page.locator("main ul").filter({ has: page.locator('img[src*="/front-"]') }).filter({ hasNot: page.locator("fieldset") }).first();
  await row.scrollIntoViewIfNeeded();
  const scroller = await row.evaluateHandle((ul) => {
    let e: Element | null = ul;
    while (e && !(e.scrollWidth > e.clientWidth + 20 && /auto|scroll/.test(getComputedStyle(e).overflowX))) e = e.parentElement;
    return e;
  });
  expect(await scroller.evaluate((e) => e?.scrollLeft)).toBe(0);
  const box = (await row.locator("img").first().boundingBox())!;
  const cdp = await page.context().newCDPSession(page);
  const [x, y] = [box.x + box.width / 2, box.y + box.height / 2];
  await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x, y }] });
  for (let k = 1; k <= 12; k++) {
    await cdp.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [{ x: x - k * 14, y }] });
    await page.waitForTimeout(16);
  }
  await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
  await expect.poll(() => scroller.evaluate((e) => e?.scrollLeft ?? 0)).toBeGreaterThan(80);
});

test("a shirt: its other side, its other cloth, and the drawing on a sheet that Escape closes", async ({ page }, info) => {
  await open(page, "/shirts");
  const shirt = page.locator("article").first();
  const choose = (name: string) => shirt.locator("label").filter({ hasText: new RegExp(`^${name}$`) }).click();
  await choose("Front");
  await expect(shirt.getByRole("radio", { name: "Front" })).toBeChecked();
  const cloth = shirt.getByRole("radio", { checked: false }).last();
  const name = await cloth.getAttribute("value");
  await choose(name!);
  await expect(shirt.locator(`img[src*="${name!.toLowerCase().replace(/ /g, "-")}"]`).first()).toBeAttached();

  const opener = shirt.getByRole("button", { name: /See the drawing/ });
  await opener.focus();
  await page.keyboard.press("Enter");
  const sheet = page.getByRole("dialog", { name: /, the drawing$/ });
  await expect(sheet).toBeVisible();
  await expect(sheet.getByRole("button", { name: "Close" })).toBeFocused();
  await expect.poll(() => sheet.locator("img").evaluateAll((l) => (l as HTMLImageElement[]).every((i) => i.naturalWidth > 100))).toBe(true);
  if (isMobileProject(info)) await sheet.getByRole("button", { name: "Close" }).tap();
  else await page.keyboard.press("Escape");
  await expect(sheet).toBeHidden();
  await expect(opener).toBeFocused();
});

test("links to the page as it was before still arrive", async ({ page }) => {
  for (const [hash, near] of [
    ["the-vaulted-mushroom-capsule", "The Vaulted Mushroom"],
    ["the-garden-in-stone", "Shirts"],
    ["art", "Light and prints"],
    ["designs", "Gifts and weddings"],
    ["crown-ring-box", "Crown Ring Box"],
  ]) {
    await open(page, `/studio#${hash}`);
    const heading = page.getByRole("heading", { name: near, exact: true }).first();
    await expect(heading, `#${hash}`).toBeInViewport({ timeout: 5000 });
  }
});

test("with JavaScript off, the pages still show everything there is to read and to follow", async ({ browser, baseURL }) => {
  const context = await browser.newContext({ javaScriptEnabled: false, baseURL, storageState: test.info().project.use.storageState });
  const page = await context.newPage();
  await page.goto("/studio/crown-collection");
  await expect(page.locator("h1")).toHaveText("Crown Collection");
  await expect(page.locator('main img[src*="/part-"]').first()).toBeVisible();
  await expect(page.getByRole("slider")).toBeHidden();
  await expect(page.locator('main a[target="_blank"]').first()).toBeVisible();
  await page.goto("/shirts");
  await expect(page.locator("article").first().locator("img").first()).toBeVisible();
  await context.close();
});
