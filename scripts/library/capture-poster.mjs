#!/usr/bin/env node
/**
 * Photograph the live 3D library for its poster — the picture /library shows at
 * once, before the scene can draw (`src/components/spiral-library/library-poster.tsx`).
 *
 *   node scripts/library/capture-poster.mjs                       # a local build on :3210 (scripts/e2e/serve.mjs)
 *   node scripts/library/capture-poster.mjs --url https://valicepress.com --path /library
 *
 * THE POSTER IS THE SCENE, NOT A DRAWING OF IT. A real browser opens the page,
 * the scene draws the top shelf, the script waits until every cover on the
 * tower has arrived, hides the page's own lettering (the heading, the rail,
 * the hints, the shading over the stage — all of it HTML, drawn live over the
 * poster), and photographs the stage: the room and the tower, nothing else.
 *
 * Two framings, because the scene frames itself to its stage:
 *   wide — a 1920 × 920 stage at 1× (a 1080p window; laptops are near the same 2:1),
 *   tall — a 412 × 736 phone stage at 2×, as a phone with a coarse pointer draws it.
 * Written as WebP to `public/images/library/poster-{wide,tall}.webp`, at exactly
 * the sizes `POSTER` in `library-poster.tsx` declares (its test checks), and
 * `src/components/spiral-library/poster-manifest.json` records what the
 * photograph shows: the top shelves and every book on them, so the test can fail
 * a poster that shows a book the store no longer sells.
 *
 * Re-take it when the top shelf changes. The browser carries the internal-traffic
 * cookie, so a capture against the live site records no analytics.
 *
 * The scene lowers its own resolution when frames come slowly, and software
 * WebGL is slow: a framing whose canvas stepped down is taken again (up to three
 * times), so the poster is drawn at the resolution a reader's device would draw
 * it. `--gpu` renders on the machine's GPU instead (as `scripts/perf/library-frames.mjs`).
 *
 * Heavy (WebGL, two page loads): run it through the shared lock on a shared
 * machine.
 */
import fs from "node:fs";
import path from "node:path";

import { chromium } from "playwright";
import sharp from "sharp";

const argv = process.argv.slice(2);
const arg = (name, fallback) => {
  const i = argv.indexOf(`--${name}`);
  return i >= 0 && argv[i + 1] ? argv[i + 1] : fallback;
};
const BASE = arg("url", "http://localhost:3210").replace(/\/$/, "");
const PATH = arg("path", "/library");
const ROOT = process.cwd();
const OUT_DIR = path.join(ROOT, "public/images/library");
const MANIFEST = path.join(ROOT, "src/components/spiral-library/poster-manifest.json");
const QUALITY = Number(arg("quality", 78));

const FRAMINGS = [
  { name: "wide", viewport: { width: 1920, height: 920 + 64 }, deviceScaleFactor: 1, isMobile: false, hasTouch: false },
  { name: "tall", viewport: { width: 412, height: 736 + 64 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true },
];

/**
 * Everything but the room and the scene: the stage's lettering and shading (the
 * live page draws them over the poster), and whatever the site keeps fixed over
 * the page (the header's edge, the assistant's launcher). Visibility, not
 * display, so nothing moves: hidden everywhere, then shown again for the stage's
 * backdrop (its first child) and the canvas.
 */
const STAGE = "section[data-library] .sticky";
const HIDE_LETTERING = `
  body * { visibility: hidden !important; }
  ${STAGE}, ${STAGE} > :first-child, ${STAGE} > :first-child *, ${STAGE} > :has(canvas), ${STAGE} > :has(canvas) * {
    visibility: visible !important;
  }
  [data-library-poster], [data-library-poster] * { display: none !important; }
`;

const GPU = argv.includes("--gpu");
const browser = await chromium.launch({
  args: GPU ? ["--enable-gpu", "--use-angle=vulkan", "--enable-features=Vulkan", "--ignore-gpu-blocklist"] : ["--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"],
});
let shelves = null;
try {
  for (const f of FRAMINGS) for (let attempt = 1; attempt <= 3; attempt++) {
    const context = await browser.newContext({
      viewport: f.viewport,
      deviceScaleFactor: f.deviceScaleFactor,
      isMobile: f.isMobile,
      hasTouch: f.hasTouch,
      reducedMotion: "reduce",
      locale: "en-US",
    });
    // The site discards analytics from a browser that carries this cookie (`@/lib/internal-traffic`).
    await context.addCookies([{ name: "vp_internal", value: "1", url: BASE }]);
    // Asked for the 3D view, as a reader who pressed "3D view" would be: a phone otherwise opens on the cover strips.
    await context.addInitScript(() => {
      try {
        window.localStorage.setItem("vp-library-view", "3d");
      } catch {
        // storage blocked: the default view
      }
    });
    const page = await context.newPage();
    const errors = [];
    page.on("pageerror", (e) => errors.push(String(e)));
    await page.goto(`${BASE}${PATH}?library-stats`, { waitUntil: "domcontentloaded", timeout: 120_000 });
    await page.waitForFunction(() => document.querySelector("section[data-library]")?.getAttribute("data-library") === "ready", null, {
      timeout: 180_000,
    });
    // Every cover on the tower, not only the front ones: the shelves below are in the picture too. A cover
    // that never arrives (no file, a failed fetch) must not hold the capture forever: ten quiet seconds end it.
    const total = await page.locator(".library-index a").count();
    let loaded = -1;
    let quietSince = Date.now();
    for (const started = Date.now(); Date.now() - started < 180_000; await page.waitForTimeout(500)) {
      const now = await page.evaluate(() => window.__libraryStats?.coversLoaded ?? 0);
      if (now !== loaded) {
        loaded = now;
        quietSince = Date.now();
      }
      if (loaded >= total || Date.now() - quietSince > 10_000) break;
    }
    const dpr = await page.evaluate(() => ({ dpr: window.__libraryStats?.dpr, steps: window.__libraryStats?.dprSteps }));
    console.log(`${f.name}: ${loaded}/${total} covers; canvas DPR ${dpr.dpr}${dpr.steps?.length ? ` (stepped down: ${dpr.steps.join(" → ")})` : ""}`);
    if (dpr.steps?.length && attempt < 3) {
      console.log(`${f.name}: the canvas lowered its resolution — taking it again (attempt ${attempt + 1})`);
      await context.close();
      continue;
    }
    await page.addStyleTag({ content: HIDE_LETTERING });
    // Two frames for the style to apply, and a beat for the last texture to reach the screen.
    await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
    await page.waitForTimeout(800);
    const stage = page.locator(STAGE).first();
    const png = await stage.screenshot({ type: "png", animations: "disabled" });
    const file = path.join(OUT_DIR, `poster-${f.name}.webp`);
    fs.mkdirSync(OUT_DIR, { recursive: true });
    const info = await sharp(png).webp({ quality: QUALITY, effort: 6, smartSubsample: true }).toFile(file);
    console.log(`${f.name}: ${info.width} × ${info.height}, ${Math.round(info.size / 1024)} kB → ${path.relative(ROOT, file)}`);
    if (errors.length) console.warn(`  page errors: ${errors.join(" | ")}`);

    if (!shelves) {
      shelves = await page.evaluate(() =>
        [...document.querySelectorAll(".library-index > div")].slice(0, 3).map((div) => {
          const h2 = div.querySelector("h2");
          return {
            slug: (h2?.id ?? "").replace(/^library-shelf-/, ""),
            name: (h2?.textContent ?? "").split(",")[0].trim(),
            books: [...div.querySelectorAll('a[href^="/books/"]')].map((a) => a.getAttribute("href").replace("/books/", "")),
          };
        }),
      );
    }
    await context.close();
    break;
  }
} finally {
  await browser.close();
}

const manifest = {
  capturedAt: new Date().toISOString(),
  source: `${new URL(BASE).origin}${PATH}`,
  shelves,
};
fs.writeFileSync(MANIFEST, `${JSON.stringify(manifest, null, 2)}\n`);
console.log(`manifest → ${path.relative(ROOT, MANIFEST)} (${shelves.map((s) => `${s.name}: ${s.books.length}`).join(", ")})`);
