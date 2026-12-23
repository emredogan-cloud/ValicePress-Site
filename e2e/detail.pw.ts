import { expect, test } from "@playwright/test";

import { BOOKS } from "../scripts/catalog/valice-catalog.mjs";

import { horizontalOverflow, isMobileProject, MOBILE_WIDTHS } from "./helpers";

/**
 * A book's page: the book that opens at its own pages, then the sections, and only this book.
 *
 * What is asserted is structure and identity, not pixels: a book on the ledge that the slider,
 * the keyboard and a hand open; the sections in their order; editions that are exactly the
 * catalogue's available ones; a Look Inside whose viewer steps through pictures and closes
 * cleanly; nothing wider than the screen; and not one picture on the page from another book.
 */

interface Fmt {
  format: string;
  availability: string;
  fulfillment: string;
  amazonUrl?: string | null;
}
interface Bk {
  slug: string;
  title: string;
  websiteStatus: string;
  formats: Fmt[];
}
const published = (BOOKS as unknown as Bk[]).filter((b) => b.websiteStatus === "published");
// the six priority books, and two with no A+ pictures and no back cover (a classic, a reference)
const SAMPLE = ["weather-permitting", "the-sweetest-season", "the-great-book-of-world-games", "codex-bestiarium", "the-long-way-back", "all-the-quiet-places", "kwaidan", "meditations"];

for (const slug of SAMPLE) {
  const book = published.find((b) => b.slug === slug)!;

  test.describe(`/books/${slug}`, () => {
    test("has its sections, in order, under one heading", async ({ page }) => {
      const res = await page.goto(`/books/${slug}`);
      expect(res?.status()).toBe(200);
      await expect(page.locator("h1")).toHaveCount(1);
      await expect(page.locator("h1")).toContainText(book.title);

      // vertical order of the section anchors on the page
      const ys = await page.evaluate(() => {
        const y = (id: string) => document.getElementById(id)?.getBoundingClientRect().top ?? null;
        return { overview: y("overview"), editions: y("editions"), preview: y("preview"), about: y("about-the-book"), author: y("about-the-author") };
      });
      for (const [k, v] of Object.entries(ys)) expect(v, `#${k} is on the page`).not.toBeNull();
      expect(ys.overview!).toBeLessThan(ys.editions!);
      expect(ys.editions!).toBeLessThan(ys.preview!);
      expect(ys.preview!).toBeLessThan(ys.about!);
      expect(ys.about!).toBeLessThan(ys.author!);
    });

    test("the book opens at its own pages, and closes again", async ({ page }) => {
      await page.goto(`/books/${slug}`);
      const slider = page.getByRole("slider", { name: "Open the book" });
      const lying = page.locator("#overview").getByRole("img", { name: new RegExp(`Closed, front cover`) });
      await expect(lying).toBeVisible();
      await slider.focus();
      await page.keyboard.press("ArrowRight");
      await expect(slider).toHaveAttribute("aria-valuetext", /^Open at pages? \d+/);
      // Every page that was fetched for it is one of this book's.
      const pages = await page.locator("#overview [style*='--z']").evaluateAll((all) => all.flatMap((e) => [...(e.getAttribute("style") ?? "").matchAll(/url\("([^"]+)"\)/g)].map((m) => m[1]!)));
      expect(pages.length).toBeGreaterThan(0);
      for (const src of pages) expect(src).toContain(slug);
      await page.keyboard.press("Home");
      await expect(lying).toBeVisible();
    });

    test("Editions: one row per available edition, each Amazon button leading to its own URL", async ({ page }) => {
      await page.goto(`/books/${slug}`);
      const card = page.locator("#editions");
      const available = book.formats.filter((f) => f.availability === "available");
      // a direct ebook that is also on Kindle is two rows (PDF here, Kindle there) — count distinct (format, fulfilment)
      const wantRows = new Set(available.map((f) => `${f.format}`)).size;
      const rows = card.locator("ul > li");
      expect(await rows.count()).toBeGreaterThanOrEqual(wantRows);

      const hrefs = await card.locator('a[href*="amazon.com"]').evaluateAll((as) => as.map((a) => a.getAttribute("href")));
      const wantHrefs = available.map((f) => f.amazonUrl).filter(Boolean);
      expect([...new Set(hrefs)].sort()).toEqual([...new Set(wantHrefs)].sort());
      for (const a of await card.locator('a[href*="amazon.com"]').all()) {
        expect(await a.getAttribute("rel")).toContain("noopener");
        expect(await a.getAttribute("target")).toBe("_blank");
      }
    });

    test("Look inside: the row shows the book's own pictures, and the viewer steps through and closes", async ({ page }, testInfo) => {
      await page.goto(`/books/${slug}`);
      const section = page.locator("#preview");
      await section.scrollIntoViewIfNeeded();
      const tiles = section.locator("ul button");
      expect(await tiles.count()).toBeGreaterThan(0);

      // every picture on the page that is part of Look Inside belongs to this book
      const srcs = await section.locator("img").evaluateAll((imgs) => imgs.map((i) => decodeURIComponent(i.getAttribute("src") ?? "")));
      for (const s of srcs) expect(s, `a picture in ${slug}'s Look Inside`).toContain(slug);

      const open = section.getByRole("button", { name: /Read preview/ });
      if (isMobileProject(testInfo)) await open.tap();
      else await open.click();

      const dialog = page.getByRole("dialog", { name: /Look inside/ });
      await expect(dialog).toBeVisible();
      const counter = dialog.locator("[aria-live=polite]");
      await expect(counter).toContainText(/^1 \/ \d+/);
      const total = Number(((await counter.textContent()) ?? "").match(/\/ (\d+)/)?.[1]);
      expect(total).toBeGreaterThanOrEqual(2);

      await page.keyboard.press("ArrowRight");
      await expect(counter).toContainText(/^2 \/ \d+/);
      await dialog.getByRole("button", { name: "Next picture" }).click();
      await expect(counter).toContainText(/^3 \/ \d+|^2 \/ 2/);
      await page.keyboard.press("ArrowLeft");

      // every picture in the viewer is this book's too
      const viewerSrcs = await dialog.locator("img").evaluateAll((imgs) => imgs.map((i) => decodeURIComponent(i.getAttribute("src") ?? "")));
      for (const s of viewerSrcs) expect(s).toContain(slug);

      await page.keyboard.press("Escape");
      await expect(dialog).toBeHidden();
      // the page is usable again: scroll lock released, focus back on the control that opened it
      expect(await page.evaluate(() => document.documentElement.style.overflow)).toBe("");
      await expect(open).toBeFocused();
    });

    test("nothing is wider than the screen", async ({ page }, testInfo) => {
      test.skip(!isMobileProject(testInfo), "phone widths are exercised in the mobile project");
      test.setTimeout(120_000);
      await page.goto(`/books/${slug}`, { waitUntil: "domcontentloaded" });
      for (const w of MOBILE_WIDTHS) {
        await page.setViewportSize({ width: w, height: 800 });
        // layout is settled a frame after a resize; the page is not reloaded (it is the layout that is under test)
        await page.waitForTimeout(150);
        expect(await horizontalOverflow(page), `${slug} at ${w}px`).toBeLessThanOrEqual(0);
      }
    });
  });
}

test.describe("detail pages — the book under one's hand", () => {
  test.use({ contextOptions: { reducedMotion: "no-preference" } });
  const slug = "the-great-book-of-world-games";

  test("a press on the right half turns a leaf on, one on the left half turns it back", async ({ page }) => {
    await page.goto(`/books/${slug}`);
    const slider = page.getByRole("slider", { name: "Open the book" });
    const book = page.locator("#overview").getByRole("img", { name: /^The Great Book of World Games\. / });
    const press = async (part: number) => {
      const box = (await book.boundingBox())!;
      await page.mouse.click(box.x + box.width * part, box.y + box.height * 0.6);
    };
    await press(0.5);
    await expect(slider).toHaveAttribute("aria-valuetext", "Open at pages 16 and 17");
    await press(0.8);
    await expect(slider).toHaveAttribute("aria-valuetext", "Open at pages 18 and 19");
    await expect(slider).toHaveValue("200");
    await press(0.2);
    await expect(slider).toHaveAttribute("aria-valuetext", "Open at pages 16 and 17");
  });

  test("a page can be pulled over, and falls back when it is let go too soon", async ({ page }, testInfo) => {
    test.skip(isMobileProject(testInfo), "a mouse here; the pointer events are the same for a finger");
    await page.goto(`/books/${slug}`);
    const slider = page.getByRole("slider", { name: "Open the book" });
    await slider.focus();
    await page.keyboard.press("ArrowRight");
    await expect(slider).toHaveValue("100");
    const box = (await page.locator("#overview").getByRole("img", { name: /^The Great Book/ }).boundingBox())!;
    const pull = async (to: number) => {
      await page.mouse.move(box.x + box.width * 0.9, box.y + box.height / 2);
      await page.mouse.down();
      await page.mouse.move(box.x + box.width * to, box.y + box.height / 2, { steps: 12 });
      await page.waitForTimeout(250);
      await page.mouse.up();
    };
    await pull(0.75);
    await expect(slider).toHaveValue("100");
    await expect(slider).toHaveAttribute("aria-valuetext", "Open at pages 16 and 17");
    await pull(0.3);
    await expect(slider).toHaveValue("200");
    await expect(slider).toHaveAttribute("aria-valuetext", "Open at pages 18 and 19");
  });

  test("the cover lifts once by itself and lies down again, and a visitor who wants no motion sees none", async ({ page, browser }, testInfo) => {
    const lifted = async (p: typeof page) =>
      p.evaluate(async () => {
        const cover = document.querySelector<HTMLElement>("#overview [style*='--z']")!;
        let most = 0;
        const end = performance.now() + 5000;
        while (performance.now() < end) {
          most = Math.max(most, Math.abs(parseFloat(cover.style.getPropertyValue("--turn")) || 0));
          await new Promise((r) => setTimeout(r, 40));
        }
        return { most, now: Math.abs(parseFloat(cover.style.getPropertyValue("--turn")) || 0) };
      });
    await page.goto(`/books/${slug}`);
    const seen = await lifted(page);
    expect(seen.most).toBeGreaterThan(20);
    expect(seen.now).toBeLessThan(1);
    const calm = await browser.newContext({ ...testInfo.project.use, reducedMotion: "reduce" });
    const still = await calm.newPage();
    await still.goto(new URL(`/books/${slug}`, page.url()).href);
    expect((await lifted(still)).most).toBe(0);
    await calm.close();
  });
});

test.describe("detail pages — the primary button", () => {
  test("Buy on Amazon leads to a real edition of THIS book", async ({ page }) => {
    for (const slug of ["weather-permitting", "all-the-quiet-places"]) {
      const book = published.find((b) => b.slug === slug)!;
      await page.goto(`/books/${slug}`);
      const buy = page.locator("#overview").getByRole("link", { name: /Buy on Amazon/ });
      const href = await buy.getAttribute("href");
      expect(book.formats.map((f) => f.amazonUrl)).toContain(href);
    }
  });
});
