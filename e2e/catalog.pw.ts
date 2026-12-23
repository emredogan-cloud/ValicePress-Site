import { expect, test, type Page } from "@playwright/test";

import { BOOKS } from "../scripts/catalog/valice-catalog.mjs";

import { firstBook, horizontalOverflow, isMobileProject, MOBILE_WIDTHS, press, STANDING_BOOK } from "./helpers";

/**
 * The catalogue as the browser sees it: the priority books stand on the first
 * shelves of /books, every published book stands somewhere, a kind's page holds
 * its own books and no other, each book's quick look and page offer exactly its
 * own Amazon formats, and no page carries another book's data.
 *
 * Expected values come from the catalogue file — the single source of truth — not
 * from literals typed here, so a catalogue edit that changes a link is tested
 * against itself, and a page that disagrees with the catalogue fails.
 */

interface Fmt {
  format: string;
  availability: string;
  fulfillment: string;
  amazonAsin?: string | null;
  amazonUrl?: string | null;
}
interface Bk {
  slug: string;
  title: string;
  websiteStatus: string;
  authors: string[];
  categories: string[];
  formats: Fmt[];
}
const books = BOOKS as unknown as Bk[];
const bySlug = (slug: string) => books.find((b) => b.slug === slug)!;
/** The catalogue's staged drafts: records that exist but must not be on the storefront. */
const DRAFTS = books.filter((b) => b.websiteStatus !== "published").map((b) => b.slug);

/** Pinned books that are published, in pin order (Ridge Runner was a staged draft until 2026-12-21). */
const PINNED_LIVE = [
  "weather-permitting",
  "ridge-runner",
  "the-sweetest-season",
  "the-great-book-of-world-games",
  "codex-bestiarium",
  "the-long-way-back",
  "all-the-quiet-places",
];
/** Amazon URLs the catalogue says this book has, whatever their fulfilment. */
const amazonUrlsOf = (b: Bk) =>
  b.formats.filter((f) => f.availability === "available" && f.amazonUrl).map((f) => f.amazonUrl as string);

const FORMAT_LABEL: Record<string, RegExp> = {
  paperback: /Paperback/i,
  hardcover: /Hardcover/i,
  large_print: /Large Print/i,
};

const PUBLISHED = books.filter((b) => b.websiteStatus === "published");

async function standing(page: Page, within = ""): Promise<string[]> {
  await firstBook(page).waitFor();
  return page.$$eval(`${within} ${STANDING_BOOK}`.trim(), (as) => as.map((a) => (a.getAttribute("href") ?? "").replace("/books/", "")));
}

test.describe("the bookshelves", () => {
  test("open with the priority books: on the first shelf, or on a series' own shelf right below it", async ({ page }) => {
    await page.goto("/books");
    expect((await standing(page))[0]).toBe(PINNED_LIVE[0]);
    const top = await page.$$eval("main section[id]", (rooms) => rooms.slice(0, 3).flatMap((r) => [...r.querySelectorAll("a[data-opens-in-place]")].map((a) => (a.getAttribute("href") ?? "").replace("/books/", ""))));
    for (const slug of PINNED_LIVE) expect(top, slug).toContain(slug);
  });

  test("hold every published book, and no staged draft", async ({ page }) => {
    await page.goto("/books");
    const all = new Set(await standing(page));
    expect([...all].sort()).toEqual(PUBLISHED.map((b) => b.slug).sort());
    for (const slug of DRAFTS) expect(all.has(slug), slug).toBe(false);
  });

  test("a kind of book has a page of its own, reached from the row of kinds, with its books and no others", async ({ page }) => {
    await page.goto("/books");
    await page.getByRole("navigation", { name: "Kinds of book" }).getByRole("link", { name: "Romance" }).click();
    await expect(page).toHaveURL(/\/categories\/romance$/);
    await expect(page.getByRole("link", { name: "Romance", exact: true })).toHaveAttribute("aria-current", "page");
    expect((await standing(page)).sort()).toEqual(PUBLISHED.filter((b) => b.categories.includes("romance")).map((b) => b.slug).sort());
  });

  test("the pages they replaced lead here", async ({ request }) => {
    for (const [from, to] of [["/ebooks", "/books?fmt=ebook"], ["/categories", "/books"], ["/genres", "/books"]] as const) {
      const res = await request.get(from, { maxRedirects: 0 });
      expect(res.status(), from).toBe(308);
      expect(res.headers().location, from).toBe(to);
    }
  });

  test("nothing is wider than a phone", async ({ page }, testInfo) => {
    test.skip(!isMobileProject(testInfo), "phone widths are exercised in the mobile project");
    for (const route of ["/books", "/categories/games-and-play"]) {
      await page.goto(route, { waitUntil: "domcontentloaded" });
      for (const w of MOBILE_WIDTHS) {
        await page.setViewportSize({ width: w, height: 800 });
        await page.waitForTimeout(150);
        expect(await horizontalOverflow(page), `${route} at ${w}px`).toBeLessThanOrEqual(0);
      }
    }
  });
});

test.describe("detail pages — each book shows only itself", () => {
  for (const slug of PINNED_LIVE) {
    test(`/books/${slug}: title, cover, author and exactly its own Amazon links`, async ({ page }) => {
      const b = bySlug(slug);
      const res = await page.goto(`/books/${slug}`);
      expect(res?.status()).toBe(200);
      await expect(page.locator("h1").first()).toContainText(b.title);

      // The cover is this book's file (next/image rewrites the src, so read the original out of it).
      const cover = page.locator(`img[src*="${slug}"]`).first();
      await expect(cover, "cover image").toBeVisible();
      const src = decodeURIComponent((await cover.getAttribute("src")) ?? "");
      expect(src).toContain(`/images/books/${slug}`);

      // Exactly the catalogue's Amazon URLs for this book, no more, no fewer.
      const hrefs = await page.$$eval('a[href*="amazon.com"]', (as) => [...new Set(as.map((a) => a.getAttribute("href") as string))]);
      const asinOf = (u: string) => new URL(u).pathname.replace("/dp/", "");
      expect(hrefs.map(asinOf).sort(), `${slug}: Amazon links on the page`).toEqual(amazonUrlsOf(b).map(asinOf).sort());

      // …and no ASIN that belongs to any OTHER book.
      const others = new Set(books.filter((x) => x.slug !== slug).flatMap((x) => x.formats.map((f) => f.amazonAsin).filter(Boolean) as string[]));
      for (const h of hrefs) expect(others.has(asinOf(h)), `${slug} links ${h}, which belongs to another book`).toBe(false);

      // No other book's cover is anywhere on the page's own hero.
      const html = await page.content();
      for (const slugOther of PINNED_LIVE.filter((s) => s !== slug)) {
        expect(html.includes(`/images/books/back/${slugOther}`), `${slug} carries ${slugOther}'s back cover`).toBe(false);
      }
    });
  }

  // A real 404, not a 200 that reads "Book not found": a `loading.js` over the book pages makes them stream,
  // and a streamed page cannot change its status (it did, 2026-12-20 to 12-22; see navigation-pending.tsx).
  test("a staged draft, and a slug no book has, have no public page", async ({ page }) => {
    for (const slug of [...DRAFTS, "no-such-book-anywhere"]) {
      const res = await page.goto(`/books/${slug}`);
      expect(res?.status(), slug).toBe(404);
    }
  });
});

test.describe("quick view — the formats of THAT book", () => {
  for (const slug of PINNED_LIVE) {
    test(`${slug}: one row per real edition, each leading to its own Amazon page`, async ({ page }, testInfo) => {
      const b = bySlug(slug);
      await page.goto("/books");
      const standingBook = page.locator(`main section a[data-opens-in-place][href="/books/${slug}"]`).first();
      await standingBook.scrollIntoViewIfNeeded();
      await press(standingBook, testInfo);
      const dialog = page.getByRole("dialog", { name: b.title });
      await expect(dialog).toBeVisible();

      const available = b.formats.filter((f) => f.availability === "available");
      const group = dialog.getByRole("group", { name: "Editions" });
      const chips = group.getByRole("button");
      // A Kindle chip is shown when the ebook is Amazon's or the direct row carries a Kindle ASIN;
      // the number of chips is the number of distinct editions a reader can obtain.
      const wantChips = new Set<string>();
      for (const f of available) {
        if (f.format === "ebook") {
          if (f.fulfillment === "direct") wantChips.add("pdf");
          if (f.amazonUrl) wantChips.add("kindle");
        } else wantChips.add(f.format);
      }
      await expect(chips).toHaveCount(wantChips.size);

      // Every chip that goes to Amazon must go to the URL the catalogue holds for that format.
      // An ebook row that is sold HERE and also carries a Kindle ASIN is shown as TWO
      // chips — "PDF" (bought here) and "Kindle" (on Amazon) — and only the Kindle one
      // leads to Amazon.
      const amazonRows = available.filter((f) => f.amazonUrl);
      for (const f of amazonRows) {
        const label = f.format === "ebook" ? /^Kindle/i : FORMAT_LABEL[f.format];
        const chip = chips.filter({ hasText: label }).first();
        await chip.click();
        const buy = dialog.getByRole("link", { name: /Buy on Amazon/ });
        await expect(buy, `${slug}/${f.format}`).toHaveAttribute("href", f.amazonUrl as string);
      }
    });
  }
});

/**
 * What a visitor asks of the shelves is kept in the address, and the page used to write
 * the address ~300 ms after mounting even when nothing had changed: a `router.replace`
 * to the page it was already on. That is a server round trip for nothing, and
 * when the visitor left while it was in flight Next fell back to a browser
 * navigation to /books — in Firefox, a hard navigation to /cart ended on /books.
 *
 * The router is made cold and slow here (prefetches fail, every other RSC
 * response is held), because on a warm router the replace is answered from
 * cache and nothing shows; that is the difference between a fast laptop and a
 * phone on a bad connection.
 */
test.describe("the shelves leave the address alone until the visitor asks for something", () => {
  async function coldSlowRouter(page: Page, holdMs: number) {
    await page.route(/[?&]_rsc=/, (route) => {
      if (route.request().headers()["next-router-prefetch"]) return route.abort().catch(() => {});
      setTimeout(() => route.continue().catch(() => {}), holdMs);
    });
  }
  /** What the page asks the server for about itself. */
  function ownRequests(page: Page, route: string): string[] {
    const own: string[] = [];
    page.on("request", (r) => {
      const u = new URL(r.url());
      if (u.searchParams.has("_rsc") && u.pathname === route && !r.headers()["next-router-prefetch"]) own.push(r.url());
    });
    return own;
  }

  for (const route of ["/books", "/categories/romance"]) {
    test(`${route}: a plain visit asks the server for nothing of its own`, async ({ page }) => {
      await coldSlowRouter(page, 1500);
      const own = ownRequests(page, route);
      await page.goto(route);
      await firstBook(page).waitFor();
      await page.waitForTimeout(1200); // past the 300 ms debounce, with room for a slow hydration
      expect(own, "the page re-requested itself").toEqual([]);
    });
  }

  test("leaving /books straight after it loads goes where the visitor asked, and stays there", async ({ page }) => {
    await coldSlowRouter(page, 1500);
    await page.goto("/books");
    await firstBook(page).waitFor();
    await page.waitForTimeout(800);
    await page.goto("/cart"); // before the fix this rejected with NS_BINDING_ABORTED in Firefox
    await expect(page).toHaveURL(/\/cart$/);
    await page.waitForTimeout(1600); // long enough for a late fallback navigation to land
    expect(new URL(page.url()).pathname).toBe("/cart");
  });

  test("a format chosen reaches the address and leaves it, without asking the server", async ({ page }) => {
    const own = ownRequests(page, "/books");
    await page.goto("/books");
    await firstBook(page).waitFor();
    const soldAs = page.getByRole("combobox", { name: "Sold as" });
    await soldAs.selectOption("hardcover");
    await expect(page).toHaveURL(/[?&]fmt=hardcover(&|$)/);
    const hardcovers = PUBLISHED.filter((b) => b.formats.some((f) => f.format === "hardcover" && f.availability === "available"));
    expect((await standing(page)).sort()).toEqual(hardcovers.map((b) => b.slug).sort());
    await soldAs.selectOption("");
    await expect.poll(() => new URL(page.url()).search).toBe("");
    expect(own).toEqual([]);
  });

  test("an address that asks for something shows it, and words find a book by its author", async ({ page }) => {
    await page.goto("/books?q=quinn+tide");
    await expect(page.getByRole("search", { name: "These shelves" }).getByRole("status")).toHaveText(/^\d+ books?$/);
    expect(await standing(page)).toContain("the-house-at-low-tide");
    await page.getByRole("searchbox", { name: "Title or author" }).fill("no book has this name");
    await expect(page.getByText("No book on these shelves fits that.")).toBeVisible();
    await page.getByRole("button", { name: "Show every book" }).click();
    await expect.poll(async () => new Set(await standing(page)).size).toBe(PUBLISHED.length);
  });
});

/** The cover opens under a pointer and under the keyboard, and stays shut for a visitor who asked for less motion. */
test.describe("a standing book", () => {
  const turned = (page: Page) =>
    page.locator(STANDING_BOOK).first().evaluate((a) => {
      const cover = [...a.querySelectorAll<HTMLElement>("*")].find((e) => /_cover/.test(e.className?.toString() ?? ""));
      return cover ? getComputedStyle(cover).transform : null;
    });

  test("opens when it is reached for", async ({ page }, testInfo) => {
    test.skip(isMobileProject(testInfo), "a finger opens the quick look at once");
    await page.emulateMedia({ reducedMotion: "no-preference" }); // the suite's own default is "reduce"
    await page.goto("/books");
    const shut = await turned(page);
    await firstBook(page).hover();
    await expect.poll(() => turned(page)).not.toBe(shut);
    await page.mouse.move(4, 4);
    await expect.poll(() => turned(page)).toBe(shut);
    await page.getByRole("searchbox", { name: "Title or author" }).focus();
    await page.keyboard.press("Tab"); // from the last field to the first book
    await expect(firstBook(page)).toBeFocused();
    await expect.poll(() => turned(page)).not.toBe(shut);
  });

  test("stays shut with reduced motion", async ({ page }, testInfo) => {
    test.skip(isMobileProject(testInfo), "as above");
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.goto("/books");
    const shut = await turned(page);
    await firstBook(page).hover();
    await page.waitForTimeout(500);
    expect(await turned(page)).toBe(shut);
  });
});
