#!/usr/bin/env node
/**
 * build-studio-shirts.mjs — the pictures of /shirts: every drawing on our own shirt model,
 * and what the page needs to turn the two-sided ones.
 *
 *   node scripts/studio/build-studio-shirts.mjs --write [--only the-crowned-rose-capsule,…]
 *   --sheet <file.png>   nothing is written; one sheet to look at instead
 *   --records <dir>      as in build-studio-models.mjs
 *
 *   public/models/shirt-<hash>.bin                             the shirt (`models/shirt.mjs`)
 *   public/images/studio/shirts/<slug>/<side>-<cloth>-<hash>-<w>.webp   the still, on a clear ground
 *   public/images/studio/shirts/<slug>/<side>-art-<hash>.webp   the drawing alone, for the turning shirt
 *   src/content/studio-shirts.json
 *
 * The drawings are the print files themselves (4500 × 5400 px, 15 × 18 inches); the inks
 * are counted in them. The stills are drawn by the page's own scene (`shirt-scene.ts`).
 */
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import { join } from "node:path";

import { build } from "esbuild";
import { chromium } from "playwright";
import sharp from "sharp";

import { packShirt } from "./models/shirt.mjs";
import { PUBLIC_DIR, REPO_ROOT, readCapsule, readMerch, recordsRoot } from "./studio-sources.mjs";

const argv = process.argv.slice(2);
const after = (flag) => (argv.includes(flag) ? argv[argv.indexOf(flag) + 1] : null);
const only = after("--only")?.split(",");
const sheet = after("--sheet");
const write = argv.includes("--write");
const root = recordsRoot(argv);
const DATA = join(REPO_ROOT, "src/content/studio-shirts.json");
const MERCH = join(root, "Amazon-Merch-on-Demand");

const CLOTH = { Black: "#25272d", Navy: "#223150", "Dark Heather": "#4a4c52" };
/** The shirt a drawing is shown on first; black where nothing is said. */
const SHOWN = {
  "the-cat-at-vespers-capsule": "Navy",
  "the-readers-nave-capsule": "Navy",
  "rose-window-no-01": "Navy",
  "the-gothic-herbarium": "Dark Heather",
  "the-quiet-cathedral": "Navy",
  "celestial-lancet": "Navy",
  "keeper-of-the-parapet": "Dark Heather",
  "the-scriptorium": "Navy",
};
/** The inks of the capsule, as the drawings have them, and what one calls them. */
const INKS = {
  "#EFE6D0": "Cream", "#C9A45C": "Ochre", "#DDBB78": "Light ochre", "#C94055": "Rose red", "#D0404F": "Apple red", "#6FA58A": "Green", "#DE6E7D": "Light rose",
  "#2D7076": "Deep teal", "#468D8F": "Teal", "#97507C": "Plum", "#C03A4A": "Ribbon red", "#7E9E6B": "Ivy green", "#688A5C": "Moss green",
};
const WIDTHS = { capsule: [440, 760, 1180], apparel: [300, 520, 860] };

const folder = (dir, slug, inside) => {
  const name = readdirSync(join(MERCH, dir)).find((d) => existsSync(join(MERCH, dir, d, inside(slug))));
  if (!name) throw new Error(`${slug}: no print file under ${dir}`);
  return join(MERCH, dir, name, inside(slug));
};
const jobs = [
  ...readCapsule(root).designs.map(({ slug, shirtColours: colours }) => ({ slug, colours, kind: "capsule", sides: { back: folder("kapsul-1", slug, (s) => `print/${s}-back.png`), front: folder("kapsul-1", slug, (s) => `print/${s}-front.png`) } })),
  ...readMerch(root).map(({ slug, shirtColours: colours }) => ({ slug, colours, kind: "apparel", sides: { front: folder("gothic-forms-vol1", slug, (s) => `exports/${s}-standard-tee.png`) } })),
].filter((j) => !only || only.includes(j.slug));
if (!write && !sheet) {
  for (const j of jobs) console.log(`  ${j.slug}: ${Object.keys(j.sides).join(", ")}, ${SHOWN[j.slug] ?? "Black"}`);
  process.exit(0);
}

const hash = (b) => createHash("sha256").update(b).digest("hex").slice(0, 8);

/** The drawing at 800 px across: more than the largest shirt on the page shows of it. Its colours run on under the clear parts, so no dark line shows where it is made small. */
async function drawing(file) {
  const { data, info } = await sharp(file).resize({ width: 800 }).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const [w, h] = [info.width, info.height];
  const known = new Uint8Array(w * h);
  for (let k = 0; k < w * h; k++) if (data[k * 4 + 3] > 24) known[k] = 1;
  let ring = [];
  for (let k = 0; k < w * h; k++) if (known[k]) ring.push(k);
  for (let round = 0; round < 12; round++) {
    const next = [];
    for (const k of ring)
      for (const d of [-1, 1, -w, w]) {
        const at = k + d;
        if (at < 0 || at >= w * h || known[at] || (Math.abs(d) === 1 && ((at / w) | 0) !== ((k / w) | 0))) continue;
        known[at] = 1;
        for (let c = 0; c < 3; c++) data[at * 4 + c] = data[k * 4 + c];
        next.push(at);
      }
    ring = next;
  }
  return sharp(data, { raw: { width: w, height: h, channels: 4 } }).webp({ quality: 74, alphaQuality: 76, effort: 6, exact: true, smartSubsample: true }).toBuffer();
}

/** Which inks a drawing uses, most of it first; under one part in two hundred is an edge, not an ink. */
async function inksOf(files) {
  const count = new Map();
  for (const file of files) {
    const { data } = await sharp(file).raw().toBuffer({ resolveWithObject: true });
    for (let k = 0; k < data.length; k += 4) if (data[k + 3] === 255) count.set((data[k] << 16) | (data[k + 1] << 8) | data[k + 2], (count.get((data[k] << 16) | (data[k + 1] << 8) | data[k + 2]) ?? 0) + 1);
  }
  const all = [...count.values()].reduce((a, b) => a + b, 0);
  return Object.entries(INKS)
    .map(([hex, name]) => ({ name, colour: hex.toLowerCase(), share: (count.get(parseInt(hex.slice(1), 16)) ?? 0) / all }))
    .filter((ink) => ink.share > 0.005)
    .sort((a, b) => b.share - a.share);
}

const { bytes, points, faces } = packShirt(root);
console.log(`the shirt: ${points} points, ${faces} triangles, ${Math.round(bytes.length / 1024)} KB`);

const scene = await build({
  stdin: { contents: `import { createShirtScene, WINDOW } from ${JSON.stringify(join(REPO_ROOT, "src/components/shirts/shirt-scene.ts"))}; Object.assign(window, { createShirtScene, WINDOW });`, resolveDir: REPO_ROOT, loader: "ts" },
  bundle: true,
  format: "iife",
  minify: true,
  write: false,
  tsconfig: join(REPO_ROOT, "tsconfig.json"),
});
const files = new Map([["/shirt.bin", bytes]]);
const server = createServer((q, a) => {
  if (q.url === "/favicon.ico") return a.writeHead(204).end();
  if (q.url === "/") return a.writeHead(200, { "content-type": "text/html" }).end(`<!doctype html><canvas id=c></canvas><script>${scene.outputFiles[0].text}</script>`);
  const file = files.get(q.url);
  return file ? a.writeHead(200, { "content-type": q.url.endsWith(".webp") ? "image/webp" : "application/octet-stream" }).end(file) : a.writeHead(404).end();
});
await new Promise((ready) => server.listen(0, "127.0.0.1", ready));
const browser = await chromium.launch({ channel: "chromium", args: ["--enable-gpu", "--ignore-gpu-blocklist", "--use-angle=vulkan"] });
const page = await browser.newPage();
page.on("pageerror", (e) => console.error("!", String(e)));
page.on("console", (m) => m.type() === "error" && console.error("!", m.text().slice(0, 400)));
await page.goto(`http://127.0.0.1:${server.address().port}/`);
const [W, frame] = await page.evaluate(async () => {
  const canvas = document.getElementById("c");
  window.shirt = await window.createShirtScene({ canvas, mesh: "/shirt.bin", still: true, pixelRatio: 1, keep: true });
  const wide = 1770;
  window.shirt.resize(wide, Math.round((wide * window.WINDOW.height) / window.WINDOW.width));
  return [wide, window.WINDOW];
});

const made = {};
const tiles = [];
for (const job of jobs) {
  const cloth = SHOWN[job.slug] ?? "Black";
  if (!job.colours.includes(cloth)) throw new Error(`${job.slug} is not prepared for ${cloth}`);
  const dir = join(PUBLIC_DIR, "images/studio/shirts", job.slug);
  if (write) {
    mkdirSync(dir, { recursive: true });
    for (const f of readdirSync(dir)) rmSync(join(dir, f));
  }
  const art = {};
  for (const [side, file] of Object.entries(job.sides)) files.set(`/${job.slug}/${side}.webp`, (art[side] = await drawing(file)));
  const sides = {};
  const kb = [];
  // A shirt one can turn has a still in every cloth; the others hang in one.
  const cloths = job.kind === "capsule" && !sheet ? [cloth, ...job.colours.filter((c) => c !== cloth)] : [cloth];
  for (const [side, cloth] of Object.keys(job.sides).flatMap((s) => cloths.map((c) => [s, c]))) {
    const png = Buffer.from(
      await page.evaluate(
        async ({ cloth, side, both, at }) => {
          await window.shirt.wear(`/${at}/front.webp`, both ? `/${at}/back.webp` : null, cloth, side);
          window.shirt.face(side, true);
          const from = document.getElementById("c");
          const flat = new OffscreenCanvas(from.width, from.height);
          flat.getContext("2d").drawImage(from, 0, 0);
          const blob = await flat.convertToBlob({ type: "image/png" });
          const b = new Uint8Array(await blob.arrayBuffer());
          let s = "";
          for (let k = 0; k < b.length; k += 32768) s += String.fromCharCode(...b.subarray(k, k + 32768));
          return btoa(s);
        },
        { cloth: CLOTH[cloth], side, both: Boolean(job.sides.back), at: job.slug },
      ),
      "base64",
    );
    if (sheet) {
      tiles.push(png);
      continue;
    }
    const name = `${side}-${cloth.toLowerCase().replaceAll(" ", "-")}-${hash(png)}`;
    for (const width of WIDTHS[job.kind]) {
      const webp = await sharp(png).resize({ width }).webp({ quality: 80, alphaQuality: 78, effort: 6 }).toBuffer();
      writeFileSync(join(dir, `${name}-${width}.webp`), webp);
      kb.push(Math.round(webp.length / 1024));
    }
    (sides[side] ??= { still: {} }).still[cloth] = `/images/studio/shirts/${job.slug}/${name}`;
    if (job.kind === "capsule" && !sides[side].art) {
      const name = `${side}-art-${hash(art[side])}.webp`;
      writeFileSync(join(dir, name), art[side]);
      sides[side].art = `/images/studio/shirts/${job.slug}/${name}`;
      kb.push(`art ${Math.round(art[side].length / 1024)}`);
    }
  }
  if (sheet) continue;
  made[job.slug] = { cloth, widths: WIDTHS[job.kind], ...(job.kind === "capsule" ? { inks: (await inksOf(Object.values(job.sides))).map(({ name, colour }) => ({ name, colour })) } : {}), sides };
  console.log(`  ${job.slug}: ${cloth}, ${made[job.slug].inks?.map((i) => i.name).join(", ") ?? "front only"}, ${kb.join("/")} KB`);
}
await browser.close();
server.close();

if (sheet) {
  const [n, w] = [Math.min(6, tiles.length), tiles.length < 5 ? 620 : 400];
  const h = Math.round((w * frame.height) / frame.width);
  const parts = await Promise.all(tiles.map(async (t, k) => ({ input: await sharp(t).resize({ width: w }).png().toBuffer(), left: (k % n) * w, top: Math.floor(k / n) * h })));
  await sharp({ create: { width: n * w, height: Math.ceil(tiles.length / n) * h, channels: 3, background: "#b2b6ab" } }).composite(parts).png().toFile(sheet);
  process.exit(0);
}
const models = join(PUBLIC_DIR, "models");
const name = `shirt-${hash(bytes)}.bin`;
for (const f of readdirSync(models)) if (/^shirt-[0-9a-f]{8}\.bin$/.test(f) && f !== name) rmSync(join(models, f));
writeFileSync(join(models, name), bytes);
const old = existsSync(DATA) ? JSON.parse(readFileSync(DATA, "utf8")).shirts : {};
writeFileSync(DATA, `${JSON.stringify({ mesh: `/models/${name}`, picture: frame, cloths: CLOTH, shirts: { ...old, ...made } }, null, 2)}\n`);
console.log(`wrote ${DATA}, the stills are ${W} px across before they are cut`);
