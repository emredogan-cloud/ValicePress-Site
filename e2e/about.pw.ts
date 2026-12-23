import { readdirSync } from "node:fs";
import path from "node:path";

import { expect, test, type Page } from "@playwright/test";

import { BOOKS, CATEGORIES } from "../scripts/catalog/valice-catalog.mjs";
import { SOCIAL_URLS } from "../src/lib/social";

import { clippedContent, horizontalOverflow, isMobileProject, MOBILE_WIDTHS } from "./helpers";

/**
 * /about and /contact: what we make, how, and how to write to us.
 *
 * What is asserted: the window and its drawing lie line on line and the sheet follows the hand, a finger and
 * the keyboard; the film is not fetched before it is asked for; the founder's words are the stored ones; our
 * address is an ordinary mail link; and — the audit — EVERY link on the page (header, body, footer) is
 * internal and answers, a mailto to the press's own address, or one of the four social profiles, opened safely.
 */

const PUBLIC_EMAIL = "hello@valicepress.com";
interface Book {
  slug: string;
  websiteStatus: string;
  providerPriceId?: string | null;
}
const published = (BOOKS as Book[]).filter((b) => b.websiteStatus === "published");
const publishedSlugs = new Set(published.map((b) => b.slug));
const categorySlugs = new Set((CATEGORIES as Array<{ slug: string }>).map((c) => c.slug));
const authorSlugs = new Set(readdirSync(path.resolve(__dirname, "../src/content/authors")).filter((f) => f.endsWith(".json")).map((f) => f.replace(/\.json$/, "")));
for (const s of ["emre-dogan", "harper-hayes", "quinn-gallagher"]) authorSlugs.add(s);
const local = !process.env.E2E_BASE_URL;

const slider = (page: Page) => page.getByRole("slider", { name: "Lay the drawing over the piece" });
/** How much of the sheet lies flat, in millimetres. */
const flat = (page: Page) => slider(page).evaluate((hand) => Number(getComputedStyle(hand.parentElement!).getPropertyValue("--c")));

test.describe("/about — the piece under its drawing", () => {
  test("opens with what we make, the window of this light and the drawing over it, line on line", async ({ page }) => {
    const asked: string[] = [];
    page.on("request", (r) => {
      if (r.url().includes("/images/about/rose-window-")) asked.push(new URL(r.url()).pathname);
    });
    const res = await page.goto("/about", { waitUntil: "load" });
    expect(res?.status()).toBe(200);
    await expect(page.locator("h1")).toHaveText("Books, and things for the rooms you read them in");
    const light = await page.locator("html").getAttribute("data-light");
    await expect.poll(() => page.locator(`picture[data-for="${light}"] img`).evaluate((i: HTMLImageElement) => i.complete && i.naturalWidth > 0)).toBe(true);
    await page.waitForTimeout(400);
    const pictures = asked.filter((p) => !p.endsWith(".svg"));
    expect(pictures, "one picture, once, and none for the other light").toHaveLength(1);
    expect(pictures[0]).toContain(`-${light}-`);

    // The middle of the rose in the picture and in the drawing is one point of the page.
    const at = await page.evaluate((light) => {
      const picture = document.querySelector(`picture[data-for="${light}"] img`)!.getBoundingClientRect();
      const sheet = document.querySelector('img[src$="rose-window-drawing.svg"]')!.getBoundingClientRect();
      const mm = picture.width / 272;
      return { mm, dx: picture.left + 136 * mm - (sheet.left + 105 * (sheet.width / 210)), dy: picture.top + 140 * mm - (sheet.top + 137 * (sheet.height / 297)) };
    }, light);
    expect(Math.abs(at.dx) / at.mm, "mm apart across").toBeLessThan(0.7);
    expect(Math.abs(at.dy) / at.mm, "mm apart down").toBeLessThan(0.7);
  });

  test("the sheet follows the keyboard, and says where it is", async ({ page }, testInfo) => {
    test.skip(isMobileProject(testInfo), "a hardware keyboard");
    await page.goto("/about", { waitUntil: "load" });
    await slider(page).focus();
    await page.keyboard.press("Home");
    await expect.poll(() => flat(page)).toBeCloseTo(0, 0);
    await expect(slider(page)).toHaveAttribute("aria-valuetext", "The drawing is rolled up");
    await page.keyboard.press("End");
    await expect.poll(() => flat(page)).toBeCloseTo(210, 0);
    await expect(slider(page)).toHaveAttribute("aria-valuetext", "The drawing covers the piece");
  });

  test("the sheet goes where the pointer pulls it", async ({ page }, testInfo) => {
    test.skip(isMobileProject(testInfo), "a pointer; the finger has a test of its own");
    await page.goto("/about", { waitUntil: "load" });
    await expect.poll(() => flat(page)).toBeCloseTo(100, 0);
    const box = (await slider(page).boundingBox())!;
    // The thumb is 44 px wide and its middle is where the roll is.
    const x = (mm: number) => box.x + 22 + (mm / 210) * (box.width - 44);
    const y = box.y + box.height * 0.6;
    await page.mouse.move(x(100), y);
    await page.mouse.down();
    await page.mouse.move(x(60), y, { steps: 5 });
    await page.mouse.move(x(30), y, { steps: 5 });
    await page.mouse.up();
    await expect.poll(() => flat(page).then((c) => Math.abs(c - 30))).toBeLessThan(3);
  });

  test("on a phone a finger pulls the sheet sideways, and the page still scrolls up and down on it", async ({ page }, testInfo) => {
    test.skip(!isMobileProject(testInfo), "a finger");
    await page.goto("/about", { waitUntil: "load" });
    await slider(page).scrollIntoViewIfNeeded();
    await page.waitForTimeout(300);
    const box = (await slider(page).boundingBox())!;
    const cdp = await page.context().newCDPSession(page);
    const touch = (type: "touchStart" | "touchMove" | "touchEnd", x: number, y: number) =>
      cdp.send("Input.dispatchTouchEvent", { type, touchPoints: type === "touchEnd" ? [] : [{ x, y }] });
    const x = (mm: number) => box.x + 22 + (mm / 210) * (box.width - 44);
    const y = Math.max(box.y, 80) + 160;
    await touch("touchStart", x(100), y);
    for (const mm of [90, 75, 60, 45]) await touch("touchMove", x(mm), y);
    await touch("touchEnd", 0, 0);
    await expect.poll(() => flat(page).then((c) => Math.abs(c - 45))).toBeLessThan(4);

    const before = await page.evaluate(() => window.scrollY);
    await touch("touchStart", x(120), y + 80);
    for (let i = 1; i <= 8; i++) {
      await touch("touchMove", x(120), y + 80 - i * 20);
      await page.waitForTimeout(16);
    }
    await touch("touchEnd", 0, 0);
    await expect.poll(() => page.evaluate(() => window.scrollY)).toBeGreaterThan(before + 60);
  });
});

test.describe("/about — what it says", () => {
  test("shows three of our books, each leading to its page", async ({ page }) => {
    await page.goto("/about");
    const shelf = page.locator("section", { has: page.getByRole("heading", { name: "How we make a book", level: 2 }) });
    for (const slug of ["how-the-world-began", "words-from-the-gods", "games-ancient-and-oriental"]) {
      expect(publishedSlugs.has(slug), slug).toBe(true);
      await expect(shelf.locator(`a[href="/books/${slug}"]`).first(), slug).toBeAttached();
    }
  });

  test("the founder's biography is the stored text, and nothing of the old page's story is left", async ({ page }) => {
    await page.goto("/about");
    const text = await page.locator("main").innerText();
    expect(text).toContain("Emre Doğan writes about the stories that cultures tell themselves");
    for (const stale of ["A bookstore that doesn't lock you out", "first-party bookshop", "Watermark-free", "emre30283"]) expect(text, stale).not.toContain(stale);
  });

  test("says how many books are sold here only as the catalogue has it", async ({ page }) => {
    test.skip(!local, "compared with the catalogue file");
    await page.goto("/about");
    const n = published.filter((b) => b.providerPriceId).length;
    const selling = page.locator("section", { has: page.getByRole("heading", { name: "How we sell", level: 2 }) });
    if (n > 0) await expect(selling).toContainText(`${n} titles are also sold here`);
    else await expect(selling).not.toContainText("sold here");
  });

  test("the film is not fetched, and takes no room, until somebody asks for it", async ({ page }) => {
    const film: string[] = [];
    page.on("request", (r) => {
      if (r.url().includes("/video/valice-brand-film")) film.push(new URL(r.url()).pathname);
    });
    await page.goto("/about", { waitUntil: "load" });
    const button = page.getByRole("button", { name: "Watch the film about the press" });
    await button.scrollIntoViewIfNeeded();
    await page.waitForTimeout(800);
    expect(film).toEqual([]);
    await button.click();
    await expect(page.locator("main video")).toBeVisible();
    await expect.poll(() => film.some((p) => p.endsWith(".mp4"))).toBe(true);
  });
});

test.describe("our address", () => {
  for (const [route, h1] of [
    ["/about", "Books, and things for the rooms you read them in"],
    ["/contact", "Write to us"],
  ] as const) {
    test(`${route}: one address, as an ordinary mail link, and three topics with their subjects`, async ({ page }) => {
      await page.goto(route);
      await expect(page.locator("h1")).toHaveText(h1);
      const mail = await page.locator("a[href^='mailto:']").evaluateAll((as) => as.map((a) => ({ href: a.getAttribute("href")!, text: a.textContent })));
      expect(mail[0]).toEqual({ href: `mailto:${PUBLIC_EMAIL}`, text: PUBLIC_EMAIL });
      expect(mail).toHaveLength(4);
      for (const { href } of mail.slice(1)) expect(href.startsWith(`mailto:${PUBLIC_EMAIL}?subject=`), href).toBe(true);
      // Cloudflare rewrites an address it finds; between its own comments it does not.
      expect(await page.locator("main a[href*='email-protection']").count()).toBe(0);
    });
  }

  test("neither page is wider than the screen", async ({ page }, testInfo) => {
    test.setTimeout(120_000);
    const widths = isMobileProject(testInfo) ? MOBILE_WIDTHS : ([1024, 1440] as const);
    for (const route of ["/about", "/contact"]) {
      await page.goto(route, { waitUntil: "domcontentloaded" });
      for (const w of widths) {
        await page.setViewportSize({ width: w, height: 800 });
        await page.waitForTimeout(150);
        expect(await horizontalOverflow(page), `${route} at ${w}px`).toBeLessThanOrEqual(0);
        expect(await clippedContent(page), `${route} at ${w}px: content cut off by the screen's edge`).toEqual([]);
      }
    }
  });
});

test.describe("/about — link audit", () => {
  test("every link on the page is real: routes answer, books exist, the only addresses are the press's own", async ({ page, request }) => {
    await page.goto("/about");
    const links = await page.locator("a[href]").evaluateAll((as) =>
      as.map((a) => ({ href: a.getAttribute("href")!, text: (a.textContent || a.getAttribute("aria-label") || "").replace(/\s+/g, " ").trim().slice(0, 50), target: a.getAttribute("target"), rel: a.getAttribute("rel") ?? "" })),
    );
    expect(links.length).toBeGreaterThan(35);

    const internal = new Set<string>();
    const external = new Map<string, { target: string | null; rel: string }>();
    for (const l of links) {
      if (l.href.startsWith("#")) {
        expect(await page.locator(l.href).count(), `fragment ${l.href} (${l.text}) has no target`).toBeGreaterThan(0);
      } else if (l.href.startsWith("mailto:")) expect(l.href.startsWith(`mailto:${PUBLIC_EMAIL}`), l.href).toBe(true);
      else if (/^https?:\/\//.test(l.href)) external.set(l.href, { target: l.target, rel: l.rel });
      else internal.add(l.href.split("#")[0]);
    }

    // outbound: exactly the four profiles, each opened in a new tab without leaking the opener
    expect([...external.keys()].sort()).toEqual([...SOCIAL_URLS].sort());
    for (const [href, a] of external) {
      expect(a.target, href).toBe("_blank");
      expect(a.rel, href).toContain("noopener");
    }

    // inside the site: each path answers; the shapes of the dynamic ones are checked against the catalogue
    const protectedPrefix = /^\/account(\/|$)/; // behind sign-in: a redirect is the correct answer
    for (const href of internal) {
      const p = href.replace(/\?.*$/, "");
      if (p.startsWith("/books/")) expect(publishedSlugs.has(p.split("/")[2]), `${href}: not a published book`).toBe(true);
      if (p.startsWith("/categories/")) expect(categorySlugs.has(p.split("/")[2]), `${href}: not a category`).toBe(true);
      if (p.startsWith("/authors/")) expect(authorSlugs.has(p.split("/")[2]), `${href}: not an author`).toBe(true);
      // A page behind sign-in is asked for as a browser opens it: to anything else Clerk answers 404. (Not the
      // others: the site counts page loads, and this loop would run into its limit.)
      const guarded = protectedPrefix.test(p);
      const res = await request.get(href, { maxRedirects: 0, ...(guarded && { headers: { Accept: "text/html", "Sec-Fetch-Dest": "document", "Sec-Fetch-Mode": "navigate" } }) });
      if (guarded) expect([200, 302, 303, 307, 308], `${href} (protected)`).toContain(res.status());
      else expect(res.status(), href).toBe(200);
    }

    for (const must of ["/books", "/where-to-buy", "/studio/cathedral-suncatchers", "/authors/emre-dogan", "/library", "/authors", "/bonus", "/contact", "/terms", "/privacy", "/refund", "/kvkk"]) {
      expect(internal.has(must), `/about does not link to ${must}`).toBe(true);
    }
  });

  test("the bonus scenes the footer names are real pages", async ({ request }) => {
    for (const [p, title] of [["/bonus", "The First Frost"], ["/weather-permitting-bonus", "The Second Chair"], ["/long-way-back-bonus", "The Ocean"]] as const) {
      const res = await request.get(p);
      expect(res.status(), p).toBe(200);
      expect(await res.text(), p).toContain(title);
    }
  });
});
