import { expect, test } from "@playwright/test";

import { STUDIO } from "../src/lib/studio";
import { printedForYou, printFiles, shopsFor } from "../src/lib/where-to-buy";

import { clippedContent, horizontalOverflow, isMobileProject, MOBILE_WIDTHS } from "./helpers";

/**
 * /where-to-buy: every shop that sells something of ours, on one page. What is asserted: every live listing is
 * there with its exact address; the choice of a shop works before any script has run; a click out is counted by
 * product and shop; no price stands on the page; and the way to a book is one step.
 */
const files = printFiles();

test.describe("/where-to-buy", () => {
  test("links every live listing once, each in a new tab, and shows no price", async ({ page }) => {
    const res = await page.goto("/where-to-buy");
    expect(res?.status()).toBe(200);
    await expect(page.locator("h1")).toHaveText("Where to buy");
    const out = await page.locator("main li[data-shops] a[target='_blank']").evaluateAll((as) => as.map((a) => ({ href: a.getAttribute("href")!, rel: a.getAttribute("rel") ?? "" })));
    expect(out.map((l) => l.href).sort()).toEqual(STUDIO.products.flatMap((p) => p.links.map((l) => l.url)).sort());
    for (const l of out) expect(l.rel, l.href).toContain("noopener");
    expect(await page.locator("main").innerText()).not.toMatch(/[$€£]\s?\d/);
  });

  test("a shop can be chosen without any script: only what it sells stays, with the way to our page there", async ({ browser, baseURL }) => {
    const page = await (await browser.newContext({ javaScriptEnabled: false, baseURL, storageState: test.info().project.use.storageState })).newPage();
    await page.goto("/where-to-buy");
    const things = page.locator("#files li[data-shops]");
    await expect(things).toHaveCount(files.length);
    for (const shop of shopsFor(files)) {
      await page.locator("#files label", { hasText: shop.name }).click();
      await expect(page.locator("#files li[data-shops]:visible"), shop.name).toHaveCount(shop.count);
      await expect(page.locator(`#files a[href="${shop.url}"]`)).toBeVisible();
      await expect(page.locator("#files input:checked")).toHaveValue(shop.platform);
    }
    await page.locator("#files label", { hasText: "Every shop" }).click();
    await expect(page.locator("#files li[data-shops]:visible")).toHaveCount(files.length);
    // The printed things below are not files: the choice leaves them alone.
    await expect(page.locator("#printed li[data-shops]:visible")).toHaveCount(printedForYou().length);
    await page.context().close();
  });

  test("a click out is counted: which product, which shop, nothing about the reader", async ({ page }) => {
    const sent: Array<{ event: string; props: unknown; path: string }> = [];
    await page.route("**/api/events", async (route) => {
      sent.push(JSON.parse(route.request().postData() ?? "{}"));
      await route.fulfill({ status: 204 });
    });
    await page.context().route(/etsy\.com|cults3d\.com|gumroad\.com|thangs\.com/, (route) => route.fulfill({ contentType: "text/html", body: "shop" }));
    await page.goto("/where-to-buy", { waitUntil: "load" });
    const link = page.getByRole("link", { name: "Gumroad: Crown Ring Box (opens in a new tab)" });
    await link.scrollIntoViewIfNeeded();
    const [tab] = await Promise.all([page.context().waitForEvent("page"), link.click()]);
    await tab.close();
    await expect.poll(() => sent.filter((e) => e.event === "studio_outbound")).toEqual([
      { event: "studio_outbound", props: { product: "crown-ring-box", platform: "gumroad", group: "designs", kind: "digital" }, path: "/where-to-buy" },
    ]);
  });

  test("finds a book by its name", async ({ page }) => {
    await page.goto("/where-to-buy");
    await page.getByRole("searchbox", { name: "Title or author" }).fill("korean games");
    await page.getByRole("button", { name: "Find the book" }).click();
    await expect(page).toHaveURL(/\/search\?q=korean(\+|%20)games/);
    await expect(page.locator("main a[href='/books/korean-games']").first()).toBeVisible();
  });

  test("is not wider than the screen, and every way out is big enough for a finger", async ({ page }, testInfo) => {
    test.setTimeout(120_000);
    const widths = isMobileProject(testInfo) ? MOBILE_WIDTHS : ([1024, 1440] as const);
    await page.goto("/where-to-buy", { waitUntil: "domcontentloaded" });
    for (const w of widths) {
      await page.setViewportSize({ width: w, height: 800 });
      await page.waitForTimeout(150);
      expect(await horizontalOverflow(page), `at ${w}px`).toBeLessThanOrEqual(0);
      expect(await clippedContent(page), `at ${w}px: content cut off by the screen's edge`).toEqual([]);
      const low = await page.locator("main li[data-shops] a[target='_blank'], #files label").evaluateAll((all) => all.filter((a) => a.getBoundingClientRect().height < 43.5).map((a) => a.textContent));
      expect(low, `at ${w}px`).toEqual([]);
    }
  });
});
