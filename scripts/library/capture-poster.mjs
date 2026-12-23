#!/usr/bin/env node
/**
 * Photograph the live library from the nave's door for its still picture: what /library
 * shows at once, before the scene can draw, and over the title of the 2D view
 * (`src/components/spiral-library/library-poster.tsx`).
 *
 *   node scripts/library/capture-poster.mjs --gpu                 # a local build on :3210 (scripts/e2e/serve.mjs)
 *   node scripts/library/capture-poster.mjs --gpu --url https://valicepress.com
 *
 * THE PICTURE IS THE SCENE, NOT A DRAWING OF IT. A real browser opens the page, the script
 * waits until the hall stands and every cover on the tower has arrived, hides everything
 * but the canvas, and photographs the stage at twice the size it is kept in.
 *
 * Two framings, wide and tall, each at exactly the shape `POSTER` in `library-poster.tsx`
 * declares (its test checks) and through the lens `DOOR_VIEW` in `library-geometry.ts`
 * gives that shape: AVIF at the widths `POSTER` lists, and one WebP. The middle of the wide
 * one is also the picture a shared link shows (`share.jpg`).
 *
 * `poster-manifest.json` records what the photograph shows: the shelves that can be seen
 * from the door and every book on them, so the test can fail a picture that shows a book
 * the store no longer sells. Re-take it when the top shelves change.
 *
 * The browser carries the internal-traffic cookie, so a capture against the live site
 * records no analytics. Heavy (WebGL, two page loads): one at a time on a shared machine.
 * Without `--gpu` it draws in software, slowly.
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
const OUT = path.join(ROOT, "public/images/library");
const MANIFEST = path.join(ROOT, "src/components/spiral-library/poster-manifest.json");

/** The header above the stage, with the line under it (`STAGE_HEIGHT_CSS` in `library-geometry.ts`). */
const HEADER = 73;
/** `quality`: AVIF's, chosen by eye: the vault's soft shade shows bands below it. */
const FRAMINGS = [
  { name: "wide", width: 1920, height: 920, cuts: [960, 1440, 1920], webp: 1440, quality: 50 },
  { name: "tall", width: 824, height: 1240, cuts: [540, 824], webp: 540, quality: 48 },
];
/** The shelves that can be seen from the door, over the rail of the round hall and through it. */
const SEEN = 4;

const browser = await chromium.launch(
  argv.includes("--gpu")
    ? { channel: "chromium", args: ["--enable-gpu", "--use-angle=vulkan", "--ignore-gpu-blocklist"] }
    : { args: ["--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] },
);
let shelves = null;
try {
  for (const f of FRAMINGS) {
    // A desktop's browser for both: the picture is taken at the fine quality, with the floor's mirror.
    const context = await browser.newContext({
      viewport: { width: f.width, height: f.height + HEADER },
      deviceScaleFactor: 2,
      reducedMotion: "reduce",
      locale: "en-US",
    });
    // The site discards analytics from a browser that carries this cookie (`@/lib/internal-traffic`).
    await context.addCookies([{ name: "vp_internal", value: "1", url: BASE }]);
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
    // Everything but the canvas goes before the scene draws: a canvas whose surroundings change after its last frame can come out empty.
    await page.addStyleTag({ content: "body * { visibility: hidden !important; } section[data-library] canvas { visibility: visible !important; }" });
    await page.waitForFunction(() => document.querySelector("section[data-library]")?.getAttribute("data-library") === "ready", null, {
      timeout: 180_000,
    });
    // Every cover on the tower. One that never arrives must not hold the capture forever: ten quiet seconds end it.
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
    const dpr = await page.evaluate(() => window.__libraryStats?.dpr);
    console.log(`${f.name}: ${loaded}/${total} covers; the canvas draws ${dpr} pixels to a point`);
    await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
    await page.waitForTimeout(800);
    const box = await page.locator("[data-library-track] > [data-place]").boundingBox();
    if (Math.round(box.width) !== f.width || Math.round(box.height) !== f.height) throw new Error(`${f.name}: the stage is ${box.width} × ${box.height}, not ${f.width} × ${f.height}`);
    const png = await page.screenshot({ type: "png", animations: "disabled", clip: box });
    const { channels } = await sharp(png).stats();
    if (Math.max(...channels.map((c) => c.stdev)) < 12) throw new Error(`${f.name}: the picture is all but one colour: the canvas was not in it`);
    fs.mkdirSync(OUT, { recursive: true });
    const size = (width) => ({ width, height: Math.round((width * f.height) / f.width), kernel: "lanczos3" });
    for (const w of f.cuts) {
      const info = await sharp(png).resize(size(w)).avif({ quality: f.quality, effort: 7, chromaSubsampling: "4:4:4" }).toFile(path.join(OUT, `nave-${f.name}-${w}.avif`));
      console.log(`  ${w} × ${info.height}: ${Math.round(info.size / 1024)} kB`);
    }
    const webp = await sharp(png).resize(size(f.webp)).webp({ quality: 76, effort: 6, smartSubsample: true }).toFile(path.join(OUT, `nave-${f.name}.webp`));
    console.log(`  WebP ${webp.width} × ${webp.height}: ${Math.round(webp.size / 1024)} kB`);
    if (f.name === "wide") {
      // What a link to /library shows where it is shared: the middle of the same photograph.
      const share = await sharp(png).resize({ width: 1200, height: 630, fit: "cover", kernel: "lanczos3" }).jpeg({ quality: 80, mozjpeg: true }).toFile(path.join(OUT, "share.jpg"));
      console.log(`  share card 1200 × 630: ${Math.round(share.size / 1024)} kB`);
    }
    if (argv.includes("--png")) await sharp(png).toFile(arg("png", ".") + `/nave-${f.name}.png`);
    if (errors.length) console.warn(`  page errors: ${errors.join(" | ")}`);

    shelves ??= await page.evaluate(
      (seen) =>
        [...document.querySelectorAll(".library-index > div")].slice(0, seen).map((div) => {
          const h2 = div.querySelector("h2");
          return {
            slug: (h2?.id ?? "").replace(/^library-shelf-/, ""),
            name: (h2?.textContent ?? "").split(",")[0].trim(),
            books: [...div.querySelectorAll('a[href^="/books/"]')].map((a) => a.getAttribute("href").replace("/books/", "")),
          };
        }),
      SEEN,
    );
    await context.close();
  }
} finally {
  await browser.close();
}

const manifest = { capturedAt: new Date().toISOString(), source: `${new URL(BASE).origin}${PATH}`, shelves };
fs.writeFileSync(MANIFEST, `${JSON.stringify(manifest, null, 2)}\n`);
console.log(`manifest → ${path.relative(ROOT, MANIFEST)} (${shelves.map((s) => `${s.name}: ${s.books.length}`).join(", ")})`);
