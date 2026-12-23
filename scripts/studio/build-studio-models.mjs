#!/usr/bin/env node
/**
 * build-studio-models.mjs — the turning parts of the product pages, from the files we sell.
 *
 *   node scripts/studio/build-studio-models.mjs                    # dry run: what would be made, and what is missing
 *   node scripts/studio/build-studio-models.mjs --write            # everything
 *   node scripts/studio/build-studio-models.mjs --write --only crown-collection,eternal-rose
 *   --stills-only     keep the meshes, draw the pictures again (after a change to the scene)
 *   --records <dir>   the studio's records folder (default: $STUDIO_RECORDS_DIR or ~/Downloads/3B-SALES)
 *
 * For every part in `models/parts.mjs`:
 *   public/models/studio/<slug>/<part>-<hash>.bin          the thinned mesh (`models/mesh.mjs`)
 *   public/images/studio/<slug>/part-<part>-<hash>-<n>.webp  the still a page shows first, on a clear ground,
 *                                                          drawn by the page's own scene in a headless browser
 *   src/content/studio-models.json                         names, sizes, colour heights, layers, weights, times
 *
 * Sizes are measured in the STL. Layers are the height at 0.2 mm. Weights and times come
 * from the print guide's table (`kaynak/rehber.json`), colour heights from the plan of the
 * project files (`kaynak/renk_plani.json`); a part whose row or plan is missing stops the run.
 */
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import { join } from "node:path";

import { build } from "esbuild";
import { chromium } from "playwright";
import sharp from "sharp";

import { box, pack, readStl, skySeen, splitLong, thin } from "./models/mesh.mjs";
import { FILAMENT, MODELS, VERSION_NAME } from "./models/parts.mjs";
import { PUBLIC_DIR, REPO_ROOT, recordsRoot } from "./studio-sources.mjs";

const argv = process.argv.slice(2);
const write = argv.includes("--write");
const stillsOnly = argv.includes("--stills-only");
const only = argv.includes("--only") ? argv[argv.indexOf("--only") + 1].split(",") : null;
const root = recordsRoot(argv);
const DATA = join(REPO_ROOT, "src/content/studio-models.json");
const SCENE = join(REPO_ROOT, "src/components/studio/layers/layer-scene.ts");

const LAYER = 0.2;
/** The side of the picture's square, in pixels, for each cut of a still. */
const SIDES = [480, 860, 1360];

const problems = [];
const old = existsSync(DATA) ? JSON.parse(readFileSync(DATA, "utf8")) : {};
const hash = (b) => createHash("sha256").update(b).digest("hex").slice(0, 8);
const id = (name) => name.toLowerCase().replace(/×/g, "x").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
const tidy = (text) => text.replaceAll(" · ", ", ").replace(/\s+/g, " ").trim();

/** "183 g · 14.7 h", "90 g · 7.9 h ea", "294 g · 27.5 h (A1: …)" → what one piece takes. */
function weightAndTime(row, part, where) {
  if (part.says) {
    for (const said of part.says)
      for (const number of said?.match(/[\d.]+/g) ?? []) if (row && !row[3].includes(number)) problems.push(`${where}: "${number}" is not in the guide's row`);
    return part.says;
  }
  const m = /^([\d.]+) g · ([\d.]+) h(?: (?:each|ea|\(.*\)))?$/.exec(row[3]);
  if (!m) problems.push(`${where}: cannot read "${row[3]}"`);
  return m ? [`${m[1]} g`, `${m[2]} h`] : [null, null];
}

function versions(folder, part, where) {
  const file = join(folder, "kaynak/renk_plani.json");
  if (!existsSync(file)) return [{ name: VERSION_NAME.Ivory, bands: [[0, FILAMENT.ivory]] }];
  const plan = JSON.parse(readFileSync(file, "utf8"));
  const entry = plan.parcalar.find((p) => JSON.stringify([p.stl, p.ad, p.dosya]).includes(part.file));
  if (!entry) {
    problems.push(`${where}: not in the colour plan`);
    return [];
  }
  const names = Object.keys(VERSION_NAME);
  return Object.entries(entry.secenekler)
    .sort(([a], [b]) => (b === part.opens) - (a === part.opens) || names.indexOf(a) - names.indexOf(b))
    .map(([key, bands]) => {
      if (!VERSION_NAME[key]) problems.push(`${where}: colour version ${key} has no name`);
      return {
        name: VERSION_NAME[key],
        bands: bands.map((b) => (Array.isArray(b) ? b : [0, b])).map(([mm, colour]) => {
          if (!FILAMENT[colour]) problems.push(`${where}: colour ${colour} is unknown`);
          return [mm, FILAMENT[colour]];
        }),
      };
    });
}

const jobs = [];
const data = only || stillsOnly ? { ...old } : {};
for (const model of MODELS) {
  if (only && !only.includes(model.slug)) continue;
  const name = readdirSync(join(root, "tasarimlar")).find((d) => d.startsWith(`${model.code}_`));
  const folder = join(root, "tasarimlar", name ?? model.code);
  const guide = join(folder, "kaynak/rehber.json");
  const table = existsSync(guide) ? JSON.parse(readFileSync(guide, "utf8")).tablo : null;
  const parts = model.parts.map((part) => {
    const where = `${model.slug}/${part.file}`;
    const stl = join(folder, "cikti", `${model.prefix}${part.file}.stl`);
    if (!existsSync(stl)) {
      problems.push(`${where}: no STL`);
      return null;
    }
    const row = part.row ? table?.satirlar.find((r) => r[0] === part.row) : null;
    if (part.row && !row) problems.push(`${where}: no row "${part.row}" in the guide`);
    if (part.hold && !readFileSync(join(folder, part.hold[0]), "utf8").includes(part.hold[1])) problems.push(`${where}: "${part.hold[1]}" is not in ${part.hold[0]}`);
    const [filament, time] = row || part.says ? weightAndTime(row, part, where) : [null, null];
    const job = { id: id(part.name), slug: model.slug, stl, part, where };
    jobs.push(job);
    return { id: job.id, name: part.name, lies: part.lies ?? "upright", turn: Math.round((part.turn ?? -24) * 1.74533) / 100, filament, time, versions: versions(folder, part, where) };
  });
  data[model.slug] = {
    parts,
    // The guide's own table, for the page's list of pieces: name, size, what it is, filament and time.
    pieces: (table?.satirlar ?? []).map(([piece, size, notes, takes]) => ({ name: tidy(piece), size: tidy(size), notes: tidy(notes), takes: tidy(takes.replace(/\*/g, "")) })),
  };
}

console.log(`${jobs.length} parts of ${Object.keys(data).length} products`);
if (problems.length) {
  console.error(problems.map((p) => `  ! ${p}`).join("\n"));
  process.exit(1);
}
if (!write) {
  for (const j of jobs) console.log(`  ${j.where} → ${j.id}`);
  process.exit(0);
}

// 1. The meshes.
const entry = (job) => data[job.slug].parts.find((p) => p.id === job.id);
const before = (job) => old[job.slug]?.parts.find((p) => p.id === job.id);
for (const job of jobs) {
  const dir = join(PUBLIC_DIR, "models/studio", job.slug);
  mkdirSync(dir, { recursive: true });
  const was = before(job);
  if (stillsOnly && was) {
    Object.assign(entry(job), { mesh: was.mesh, size: was.size, layers: was.layers });
    continue;
  }
  const whole = readStl(readFileSync(job.stl));
  const [lo, hi] = box(whole.p);
  const size = hi.map((v, k) => Math.round((v - lo[k]) * 10) / 10);
  const small = await thin(whole, job.part.triangles ?? Infinity);
  const long = Math.hypot(...size);
  const mesh = splitLong(small, long * 0.075, Math.max(6000, (small.i.length / 3) * 1.4));
  const packed = await pack(mesh, skySeen(mesh, 64));
  const file = `${job.id}-${hash(packed.bytes)}.bin`;
  for (const f of readdirSync(dir)) if (new RegExp(`^${job.id}-[0-9a-f]{8}\\.bin$`).test(f)) rmSync(join(dir, f));
  writeFileSync(join(dir, file), packed.bytes);
  // Width, height, depth as it stands on the printer.
  Object.assign(entry(job), { mesh: `/models/studio/${job.slug}/${file}`, size, layers: Math.round(size[1] / LAYER) });
  console.log(`  ${job.where}: ${whole.i.length / 3} → ${packed.triangles} triangles, ${Math.round(packed.bytes.length / 1024)} KB, ${size.join(" × ")} mm`);
}

// 2. The pictures: the page's scene, in a square with room around it for the shadow.
const scene = await build({ stdin: { contents: `import { createLayerScene } from ${JSON.stringify(SCENE)}; window.scene = createLayerScene;`, resolveDir: REPO_ROOT, loader: "ts" }, bundle: true, format: "iife", minify: true, write: false });
const server = createServer((q, a) => {
  const path = decodeURIComponent(q.url.split("?")[0]);
  if (path === "/") return a.writeHead(200, { "content-type": "text/html" }).end(`<!doctype html><script>${scene.outputFiles[0].text}</script>`);
  const file = join(PUBLIC_DIR, path);
  return path.startsWith("/models/") && existsSync(file) ? a.writeHead(200).end(readFileSync(file)) : a.writeHead(404).end();
});
await new Promise((ready) => server.listen(0, "127.0.0.1", ready));
// ANGLE's GLES path loses draws after a canvas has been copied; Vulkan and the software renderer do not.
const browser = await chromium.launch({ channel: "chromium", args: ["--enable-gpu", "--ignore-gpu-blocklist", "--use-angle=vulkan"] });
const page = await browser.newPage();
page.on("pageerror", (e) => problems.push(String(e)));
await page.goto(`http://127.0.0.1:${server.address().port}/`);
const SIDE = 1360;
const ROOM = { left: 0.35, right: 0.75, top: 0.1, bottom: 0.2 };
await page.evaluate(() => {
  window.sheet = document.createElement("canvas");
  window.view = window.scene({ canvas: window.sheet, still: true, pixelRatio: 2, keep: true });
});
for (const job of jobs) {
  const it = entry(job);
  const drawn = await page.evaluate(
    async ({ part, bands, SIDE, ROOM }) => {
      await window.view.show(part, bands);
      const [w, h] = [SIDE * (1 + ROOM.left + ROOM.right), SIDE * (1 + ROOM.top + ROOM.bottom)];
      window.view.apart(0, true);
      window.view.resize(w, h, { x: (ROOM.left + 0.5) * SIDE, y: (ROOM.top + 0.5) * SIDE, side: SIDE });
      const measured = window.view.measure();
      const flat = document.createElement("canvas");
      [flat.width, flat.height] = [w, h];
      const g = flat.getContext("2d");
      g.imageSmoothingQuality = "high";
      g.drawImage(window.sheet, 0, 0, w, h);
      return { measured, png: flat.toDataURL("image/png").split(",")[1] };
    },
    { part: { mesh: it.mesh, lies: it.lies, turn: it.turn }, bands: it.versions[0].bands, SIDE, ROOM },
  );
  const png = Buffer.from(drawn.png, "base64");
  const { data: raw, info } = await sharp(png).raw().toBuffer({ resolveWithObject: true });
  let [x0, y0, x1, y1] = [info.width, info.height, 0, 0];
  for (let y = 0; y < info.height; y++)
    for (let x = 0; x < info.width; x++)
      if (raw[(y * info.width + x) * 4 + 3] > 3) {
        if (x < x0) x0 = x;
        if (x > x1) x1 = x;
        if (y < y0) y0 = y;
        if (y > y1) y1 = y;
      }
  if (x1 <= x0) throw new Error(`${job.where}: an empty picture`);
  // A few clear pixels all around, on whole multiples of the smallest cut, so every cut shows the same piece.
  [x0, y0] = [Math.max(0, x0 - 6), Math.max(0, y0 - 6)];
  [x1, y1] = [Math.min(info.width, x1 + 7), Math.min(info.height, y1 + 7)];
  const cut = await sharp(png).extract({ left: x0, top: y0, width: x1 - x0, height: y1 - y0 }).png().toBuffer();
  const dir = join(PUBLIC_DIR, "images/studio", job.slug);
  mkdirSync(dir, { recursive: true });
  const mark = hash(cut);
  for (const f of readdirSync(dir)) if (new RegExp(`^part-${job.id}-[0-9a-f]{8}-\\d+\\.webp$`).test(f)) rmSync(join(dir, f));
  const widths = [];
  const kb = [];
  for (const side of SIDES) {
    const width = Math.round(((x1 - x0) * side) / SIDE);
    const webp = await sharp(cut).resize({ width }).webp({ quality: 82, alphaQuality: 80, effort: 6 }).toBuffer();
    writeFileSync(join(dir, `part-${job.id}-${mark}-${width}.webp`), webp);
    widths.push(width);
    kb.push(Math.round(webp.length / 1024));
  }
  const share = (v) => Math.round(v * 1e4) / 1e4;
  it.still = {
    src: `/images/studio/${job.slug}/part-${job.id}-${mark}`,
    widths,
    height: Math.round(((y1 - y0) * SIDES[2]) / SIDE),
    // Where the picture lies in the square, 0 to 1 from its upper left corner.
    box: [share(x0 / SIDE - ROOM.left), share(y0 / SIDE - ROOM.top), share(x1 / SIDE - ROOM.left), share(y1 / SIDE - ROOM.top)],
  };
  // The same corners for the part alone, the ground under its axis, and the millimetres along the square's side.
  it.stands = stands(drawn.measured);
  console.log(`  ${job.where}: ${widths.join("/")} px, ${kb.join("/")} KB`);
}
/** `measure()` speaks in shares of the whole canvas; the page needs shares of the square. */
function stands(m) {
  const share = (v) => Math.round(v * 1e4) / 1e4;
  const x = (v) => share(v * (1 + ROOM.left + ROOM.right) - ROOM.left);
  const y = (v) => share(v * (1 + ROOM.top + ROOM.bottom) - ROOM.top);
  return { box: [x(m.left), y(m.top), x(m.right), y(m.bottom)], foot: y(m.foot), mm: Math.round(m.mm * 10) / 10 };
}
await browser.close();
server.close();
if (problems.length) {
  console.error(problems.map((p) => `  ! ${p}`).join("\n"));
  process.exit(1);
}

const ordered = Object.fromEntries(MODELS.filter((m) => data[m.slug]).map((m) => [m.slug, data[m.slug]]));
writeFileSync(DATA, `${JSON.stringify(ordered, null, 2)}\n`);
console.log(`wrote ${DATA}`);
