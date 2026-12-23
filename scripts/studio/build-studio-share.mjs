#!/usr/bin/env node
/**
 * build-studio-share.mjs — the picture a shared link shows, 1200 × 630, for /studio, for
 * every product and for /shirts.
 *
 *   npm run dev            # or a production server: the cards are taken from the site itself
 *   node scripts/studio/build-studio-share.mjs --write [--only crown-collection,studio,shirts]
 *   --site <address>       default http://localhost:3000
 *   --sheet <file.png>     nothing is written; one sheet to look at instead
 *
 *   public/images/studio/<slug>/share.jpg
 *   public/images/studio/share.jpg, public/images/studio/shirts/share.jpg
 *
 * A card is the page's own shelf with one thing on it, as large as it fits, its name on
 * the ledge: the same stone, light and letters as the page behind the link.
 */
import { join } from "node:path";
import { writeFileSync } from "node:fs";

import { chromium } from "playwright";
import sharp from "sharp";

import { PUBLIC_DIR, argValue } from "./studio-sources.mjs";
import studio from "../../src/content/studio.json" with { type: "json" };

const argv = process.argv.slice(2);
const write = argv.includes("--write");
const sheet = argValue(argv, "--sheet");
const site = argValue(argv, "--site") ?? "http://localhost:3000";
const only = argValue(argv, "--only")?.split(",");

const CARDS = [
  { key: "studio", page: "/studio", file: "share.jpg", things: ["crown-collection", "gothic-gallery-frames"], name: "Gothic things for your 3D printer" },
  { key: "shirts", page: "/studio", file: "shirts/share.jpg", things: ["the-crowned-rose-capsule", "the-cathedral-moth-capsule", "the-vaulted-mushroom-capsule"], name: "Gothic drawings to wear" },
  ...studio.products.map((p) => ({ key: p.slug, page: `/studio/${p.slug}`, file: `${p.slug}/share.jpg` })),
].filter((c) => !only || only.includes(c.key));
if (!write && !sheet) {
  console.log(`${CARDS.length} cards from ${site}; --write makes them, --sheet <file> shows them`);
  process.exit(0);
}

/** Runs in the page: everything goes but one shelf, and that fills the window. */
function pose({ key, things, name }) {
  const css = document.createElement("style");
  css.textContent = `
    html, body { overflow: hidden !important; }
    #card { position: fixed; inset: 0; z-index: 2147483647; }
    #card [class*=__shelf] { height: 630px; min-height: 0; padding: 0; background-size: 1500px auto; overflow: hidden; }
    #card [class*=__ledge] { background-size: 1500px auto; }
    #card ul { justify-content: center; grid-auto-columns: max-content; padding: 0; }
    #card [class*=__front], #card [class*=__legend] { display: none; }
    #card .say { grid-area: 2 / 1; z-index: 5; display: flex; align-items: flex-end; justify-content: space-between; gap: 40px; padding: 20px 56px 30px; }
    #card .say b { display: block; font: 620 54px/1.06 var(--font-serif); letter-spacing: -0.018em; }
    #card .say span { display: block; margin-top: 7px; font: 400 27px/1.2 var(--font-text); }
    #card .say i { flex: none; font: normal 600 27px/1.2 var(--font-serif); }
    #card .over { position: absolute; z-index: 5; left: 56px; top: 44px; max-width: 14ch; font: 600 74px/1 var(--font-serif); letter-spacing: -0.025em; }
    #card #shirts { height: 100%; margin: 0; background-size: 1500px auto; }
    #card #shirts [class*=__six] { --u: 47px; margin: 0; padding-top: 26px; }
    #card #shirts ul { grid-template-columns: repeat(3, 1fr); padding: 0; }
    #card #shirts h3 { display: none; }`;
  document.head.append(css);
  const card = document.createElement("div");
  card.id = "card";
  card.className = "on-stone text-ink";
  const say = document.createElement("p");
  say.className = "say";

  if (key === "shirts") {
    const rail = document.querySelector("#shirts");
    rail.querySelector("h2").parentElement.remove();
    rail.querySelector("ul").replaceChildren(...things.map((slug) => document.getElementById(slug)));
    say.innerHTML = `<b>${name}</b><i>Valice Studio</i>`;
    say.style.cssText = "position:absolute;inset:auto 0 0";
    card.append(rail, say);
    document.body.append(card);
    return;
  }

  const wall = things ? document.querySelector("#" + things[0]).closest("[class*=__wall]") : document.querySelector("[aria-labelledby=shelf-heading]");
  const slugs = things ?? [key];
  const all = things ? slugs.map((s) => document.getElementById(s)) : [wall.querySelector("a[aria-current]").closest("li")];
  const shelf = all[0].closest("[class*=__shelf]");
  const kind = all[0].querySelector("h3 + span").textContent;
  if (things) {
    // The page's own words, on the wall as they are there; the ledge under them stays plain.
    say.innerHTML = "<b></b><i>Valice Studio</i>";
    say.style.paddingBlock = "18px 22px";
    const over = document.createElement("p");
    over.className = "over";
    over.textContent = name;
    card.append(over);
  } else {
    say.innerHTML = '<span style="margin:0"><b></b><span></span></span><i>Valice Studio</i>';
    say.querySelector("b").textContent = all[0].querySelector("h3").textContent;
    say.querySelector("span span").textContent = kind;
  }

  const list = shelf.querySelector("ul");
  list.replaceChildren(...all);
  const wide = all.reduce((sum, li) => sum + Number(li.style.getPropertyValue("--w")), 24 * (all.length - 1));
  const high = Math.max(...all.map((li) => Number(li.style.getPropertyValue("--high"))));
  // A second beam would be a second sun.
  const beam = wall.querySelector("[class*=__beam]");
  if (beam && !shelf.contains(beam)) shelf.append(beam);
  for (const el of [...wall.children]) el.remove();
  wall.append(shelf);
  card.append(wall);
  document.body.append(card);
  shelf.append(say);
  const front = say.getBoundingClientRect().height;
  const mm = Math.min(1040 / wide, (630 - front - 34) / high, 3.6);
  wall.style.setProperty("--mm", `${mm}px`);
}

const browser = await chromium.launch({ channel: "chromium" });
const context = await browser.newContext({ viewport: { width: 1200, height: 630 }, deviceScaleFactor: 2, reducedMotion: "reduce", colorScheme: "light" });
await context.addInitScript(() => localStorage.setItem("valice-light", "day"));
// Without its scripts the page stays as the server sent it, and as `pose` leaves it.
await context.route(/\.js(\?|$)/, (route) => route.abort());

const made = [];
async function make(card) {
  const page = await context.newPage();
  const answer = await page.goto(site + card.page, { waitUntil: "load", timeout: 60_000 });
  if (!answer?.ok()) throw new Error(`${card.page}: ${answer?.status()}`);
  await page.evaluate(pose, card);
  // The largest cut of every picture, whatever the browser would have chosen before the card was made.
  await page.evaluate(async () => {
    const images = [...document.querySelectorAll("#card img")];
    for (const img of images) {
      img.loading = "eager";
      img.sizes = "3000px";
    }
    await document.fonts.ready;
    await Promise.all(images.map((img) => img.decode()));
  });
  await page.waitForTimeout(400);
  const png = await page.screenshot({ type: "png" });
  await page.close();
  const jpeg = await sharp(png).resize(1200, 630).jpeg({ quality: 84, mozjpeg: true }).toBuffer();
  made.push({ ...card, jpeg });
  if (write) writeFileSync(join(PUBLIC_DIR, "images/studio", card.file), jpeg);
  console.log(`  ${card.key}: ${Math.round(jpeg.length / 1024)} KB`);
}
// One after the other: pages that are drawn at the same time get into each other's pictures.
for (const card of CARDS) await make(card);
await browser.close();

if (sheet) {
  const across = 4;
  const [w, h] = [480, 252];
  made.sort((a, b) => CARDS.findIndex((c) => c.key === a.key) - CARDS.findIndex((c) => c.key === b.key));
  const tiles = await Promise.all(made.map(async ({ jpeg }, k) => ({ input: await sharp(jpeg).resize(w, h).toBuffer(), left: (k % across) * (w + 8), top: Math.floor(k / across) * (h + 8) })));
  await sharp({ create: { width: across * (w + 8), height: Math.ceil(made.length / across) * (h + 8), channels: 3, background: "#fff" } }).composite(tiles).png().toFile(sheet);
  console.log(`wrote ${sheet}`);
}
