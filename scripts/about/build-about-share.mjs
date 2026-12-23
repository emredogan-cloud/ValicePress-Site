/**
 * The picture a shared link to /about shows, 1200 × 630: the page's own first screen, with
 * the window beside the title.
 *
 *   npm run dev            # or a production server: the card is taken from the site itself
 *   node scripts/about/build-about-share.mjs [--site http://localhost:3000] [--sheet <file.png>]
 *
 * Without --sheet it writes public/images/about/share.jpg.
 */
import { writeFileSync } from "node:fs";

import { chromium } from "playwright";
import sharp from "sharp";

const after = (flag, otherwise) => (process.argv.includes(flag) ? process.argv[process.argv.indexOf(flag) + 1] : otherwise);
const site = after("--site", "http://localhost:3000");
const sheet = after("--sheet", null);

const browser = await chromium.launch({ channel: "chromium" });
// Reduced motion: the sheet is found half rolled back.
const context = await browser.newContext({ viewport: { width: 1200, height: 630 }, deviceScaleFactor: 2, reducedMotion: "reduce", colorScheme: "light" });
await context.addInitScript(() => localStorage.setItem("valice-light", "day"));
await context.route("**/api/popup", (route) => route.fulfill({ contentType: "application/json", body: '{"eligible":false}' }));
const page = await context.newPage();
await page.goto(`${site}/about`, { waitUntil: "load" });
await page.addStyleTag({
  content: `
    html, body { overflow: hidden !important; }
    header, footer, main > :not([class*=_hero]), #app-root > :not(.light-page) { display: none !important; }
    [class*=_hero] { --mm: 2.02px !important; display: block !important; position: fixed !important; inset: 0; z-index: 2147483647; min-height: 0 !important; padding: 0 !important; }
    [class*=_words] { position: absolute; left: 58px; top: 0; bottom: 0; width: 540px; display: flex; flex-direction: column; justify-content: center; }
    [class*=_words] h1 { max-width: none !important; font-size: 68px !important; line-height: 1.02 !important; }
    [class*=_words] p { margin-top: 26px; font-size: 27px !important; line-height: 1.3 !important; }
    [class*=_figure] { position: absolute; right: 26px; top: 8px; margin: 0; }
    figcaption { display: none !important; }`,
});
await page.evaluate(async () => {
  document.querySelector("main p").textContent = "Valice Press and Valice Studio";
  for (const img of document.querySelectorAll("main figure img")) img.sizes = "3000px";
  for (const source of document.querySelectorAll("main figure source")) source.sizes = "3000px";
  await document.fonts.ready;
});
await page.waitForTimeout(1500);
const png = await page.screenshot({ type: "png" });
await browser.close();
if (sheet) writeFileSync(sheet, png);
else {
  const jpeg = await sharp(png).resize(1200, 630).jpeg({ quality: 84, mozjpeg: true }).toBuffer();
  writeFileSync("public/images/about/share.jpg", jpeg);
  console.log(`public/images/about/share.jpg: ${Math.round(jpeg.length / 1024)} KB`);
}
