#!/usr/bin/env node
/**
 * build-studio-sets.mjs — the pictures on the shelves of /studio: every set as our own
 * renders arrange it, drawn in the light of the product pages, at one known scale.
 *
 *   node scripts/studio/build-studio-sets.mjs --write [--only crown-collection,…]
 *   --sheet <file.png>   nothing is written; one sheet to look at instead
 *   --records <dir>      as in build-studio-models.mjs
 *
 *   public/images/studio/<slug>/set-<hash>-<width>.webp
 *   src/content/studio-sets.json
 */
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import { join } from "node:path";

import { build } from "esbuild";
import { chromium } from "playwright";
import sharp from "sharp";

import { setPieces } from "./models/set-pieces.mjs";
import { SETS } from "./models/sets.mjs";
import { PUBLIC_DIR, REPO_ROOT, recordsRoot } from "./studio-sources.mjs";

const argv = process.argv.slice(2);
const after = (flag) => (argv.includes(flag) ? argv[argv.indexOf(flag) + 1] : null);
const only = after("--only")?.split(",");
const sheet = after("--sheet");
const write = argv.includes("--write");
const root = recordsRoot(argv);
const DATA = join(REPO_ROOT, "src/content/studio-sets.json");
const SCENE = join(REPO_ROOT, "scripts/studio/models/set-scene.ts");
/** Pixels to a millimetre in the three cuts of a picture. */
const SCALES = [1.7, 2.9, 4.4];

const slugs = Object.keys(SETS).filter((s) => !only || only.includes(s));
/** Read again just before writing: another run may have written its own sets meanwhile. */
const saved = () => (existsSync(DATA) ? JSON.parse(readFileSync(DATA, "utf8")).sets : {});
if (!write && !sheet) {
  console.log(`${slugs.length} sets; --write makes them, --sheet <file> shows them`);
  process.exit(0);
}

const scene = await build({ stdin: { contents: `import { drawSet } from ${JSON.stringify(SCENE)}; window.drawSet = drawSet;`, resolveDir: REPO_ROOT, loader: "ts" }, bundle: true, format: "iife", minify: true, write: false });
let load = Buffer.alloc(0);
const server = createServer((q, a) => (q.url === "/" ? a.writeHead(200, { "content-type": "text/html" }).end(`<!doctype html><script>${scene.outputFiles[0].text}</script>`) : a.writeHead(200).end(load)));
await new Promise((ready) => server.listen(0, "127.0.0.1", ready));
const browser = await chromium.launch({ channel: "chromium", args: ["--enable-gpu", "--ignore-gpu-blocklist", "--use-angle=vulkan"] });
const page = await browser.newPage();
page.on("pageerror", (e) => console.error("!", String(e)));
await page.goto(`http://127.0.0.1:${server.address().port}/`);

const made = {};
const tiles = [];
let ledge;
for (const slug of slugs) {
  const from = Date.now();
  const { pieces, triangles, size } = await setPieces(root, slug, SETS[slug], sheet ? { budget: 8000, rays: 10 } : {});
  const read = ((Date.now() - from) / 1000).toFixed(1);
  // One block of bytes: for each piece its corners, its points, its sky.
  load = Buffer.concat(pieces.flatMap((q) => [q.mesh.i, q.mesh.p, q.sky, q.on].filter(Boolean).map((x) => Buffer.from(x.buffer, x.byteOffset, x.byteLength))));
  const px = SCALES[2];
  const drawn = await page.evaluate(
    async ({ list, px }) => {
      const bytes = await (await fetch("/set.bin")).arrayBuffer();
      let at = 0;
      const next = (Kind, n) => new Kind(bytes, (at += n * 4) - n * 4, n);
      return window.drawSet(list.map(({ i, p, on, ...rest }) => ({ ...rest, corners: next(Uint32Array, i), points: next(Float32Array, p), sky: next(Float32Array, p / 3), on: on ? next(Float32Array, on) : undefined })), px);
    },
    { list: pieces.map((q) => ({ i: q.mesh.i.length, p: q.mesh.p.length, on: q.on?.length, colour: q.colour, silk: q.silk, glows: q.glows, picture: q.picture })), px },
  );
  const png = Buffer.from(drawn.png, "base64");
  const { data: raw, info } = await sharp(png).raw().toBuffer({ resolveWithObject: true });
  let [x0, y0, x1, y1] = [info.width, info.height, 0, 0];
  for (let y = 0; y < info.height; y++)
    for (let x = 0; x < info.width; x++)
      if (raw[(y * info.width + x) * 4 + 3] > 3) [x0, x1, y0, y1] = [Math.min(x0, x), Math.max(x1, x), Math.min(y0, y), Math.max(y1, y)];
  if (x1 <= x0) throw new Error(`${slug}: an empty picture`);
  [x0, y0, x1, y1] = [Math.max(0, x0 - 6), Math.max(0, y0 - 6), Math.min(info.width, x1 + 7), Math.min(info.height, y1 + 7)];
  const cut = await sharp(png).extract({ left: x0, top: y0, width: x1 - x0, height: y1 - y0 }).png().toBuffer();
  const round = (v) => Math.round(v * 10) / 10;
  // All in millimetres, along the picture's own plane.
  const [left, top] = [drawn.picture[0] + x0 / px, drawn.picture[3] - y0 / px];
  const bottom = drawn.picture[3] - y1 / px;
  ledge = round(drawn.wall - drawn.front);
  const it = {
    width: round((x1 - x0) / px),
    height: round((y1 - y0) / px),
    // How far the picture's lower edge lies above the front edge of the ledge.
    above: round(bottom - drawn.front),
    // The set without its shadow: from where to where, from the picture's left, and how high above the ledge's front edge.
    from: round(drawn.set[0] - left),
    to: round(drawn.set[2] - left),
    high: round(drawn.set[3] - drawn.front),
  };
  if (top - bottom <= 0) throw new Error(slug);
  const line = `  ${slug}: ${pieces.length} pieces, ${Math.round(triangles / 1000)}k triangles, ${size.join(" × ")} mm, ${round(it.to - it.from)} wide, ${read} + ${((Date.now() - from) / 1000 - read).toFixed(1)} s`;
  if (sheet) {
    tiles.push({ slug, cut, it });
    console.log(line);
    continue;
  }
  const dir = join(PUBLIC_DIR, "images/studio", slug);
  mkdirSync(dir, { recursive: true });
  const mark = createHash("sha256").update(cut).digest("hex").slice(0, 8);
  for (const f of readdirSync(dir)) if (/^set-[0-9a-f]{8}-\d+\.webp$/.test(f)) rmSync(join(dir, f));
  const widths = [];
  const kb = [];
  for (const scale of SCALES) {
    const width = Math.min(x1 - x0, Math.round(it.width * scale));
    const webp = await sharp(cut).resize({ width }).webp({ quality: 80, alphaQuality: 78, effort: 6 }).toBuffer();
    writeFileSync(join(dir, `set-${mark}-${width}.webp`), webp);
    widths.push(width);
    kb.push(Math.round(webp.length / 1024));
  }
  made[slug] = { src: `/images/studio/${slug}/set-${mark}`, widths, ...it };
  console.log(`${line}, ${widths.join("/")} px, ${kb.join("/")} KB`);
}
await browser.close();
server.close();

if (sheet) {
  // As on the page: the ledge, the wall, the sets at one scale.
  const [scale, W, H, n] = [1.05, 640, 460, 4];
  const rows = Math.ceil(tiles.length / n);
  const strips = Array.from({ length: rows }, (_, k) => ({ input: { create: { width: W * n, height: Math.round(ledge * scale), channels: 3, background: "#c3c7ba" } }, left: 0, top: (k + 1) * H - 40 - Math.round(ledge * scale) }));
  const fronts = Array.from({ length: rows }, (_, k) => ({ input: { create: { width: W * n, height: 40, channels: 3, background: "#9ba193" } }, left: 0, top: (k + 1) * H - 40 }));
  const parts = [];
  for (const [k, { cut, it }] of tiles.entries()) {
    const small = await sharp(cut).resize({ width: Math.round(it.width * scale) }).png().toBuffer({ resolveWithObject: true });
    parts.push({ input: small.data, left: Math.round((k % n) * W + 14 - it.from * scale) + 14, top: Math.max(0, Math.round((Math.floor(k / n) + 1) * H - 40 - it.above * scale - small.info.height)) });
  }
  await sharp({ create: { width: W * n, height: H * rows, channels: 3, background: "#aeb3a6" } }).composite([...strips, ...fronts, ...parts]).png().toFile(sheet);
  process.exit(0);
}
const all = { ...saved(), ...made };
writeFileSync(DATA, `${JSON.stringify({ ledge, sets: Object.fromEntries(Object.keys(SETS).filter((s) => all[s]).map((s) => [s, all[s]])) }, null, 2)}\n`);
console.log(`wrote ${DATA}`);
