#!/usr/bin/env node
/**
 * build-studio-media.mjs — the pictures and hover loops /studio serves, made
 * from the studio's own renders and mockups.
 *
 *   node scripts/studio/build-studio-media.mjs                  # dry run: what is missing
 *   node scripts/studio/build-studio-media.mjs --write          # make what is missing
 *   node scripts/studio/build-studio-media.mjs --write --force  # remake everything
 *   --records <dir>   the studio's records folder (as in build-studio-data.mjs)
 *   --only a,b        only these product slugs
 *
 * Pictures  WebP, 800 and 1600 px wide, quality 80, always 4:3: a square
 *           Printify mockup (white ground) is padded with white, never cropped.
 * Loops     cut from the turntable frames rendered for each product's
 *           marketplace video (.video_tmp/kareler/<code>/kare_0001…0144.png: a
 *           180° turn with eased ends, on the render's own studio ground — no
 *           title card, no text). Every second frame forward, then back: a
 *           seamless ~6 s sway. 640×480 H.264, no audio track, faststart,
 *           ≤ 400 KB (the quality steps down until it fits).
 * Poster    the loop's first frame, WebP.
 * Cut-outs  the transparent renders (site_seffaf_1600.png), WebP with alpha,
 *           within 900×900, for the page's opening composition.
 * Share     a 1200×630 JPEG crop of one render, for Open Graph.
 * Apparel   the Merch collection's flat art and shirt mockup (1200 × 1440,
 *           from its site-export package), WebP at 1200 and 600 px wide, 5:6.
 *
 * Videos go to public/video/studio/ (the CSP's media-src is 'self'); pictures
 * to public/images/studio/<slug>/. One ffmpeg at a time; run the whole script
 * under the machine's shared heavy-work lock.
 */
import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readdirSync, rmSync, statSync, symlinkSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";

import sharp from "sharp";

import { OG_PATH, OG_SIZE, apparelPaths, capsulePaths, cutoutPath, imagePaths, loopPaths } from "./studio-build.mjs";
import { HERO_CUTOUTS, OG_SOURCE, PRODUCTS } from "./studio-manifest.mjs";
import {
  PUBLIC_DIR,
  apparelSource,
  argValue,
  capsuleSource,
  cutoutSource,
  imageSource,
  loopFramesDir,
  productFolder,
  readCapsule,
  readMerch,
  recordsRoot,
} from "./studio-sources.mjs";

const argv = process.argv.slice(2);
const write = argv.includes("--write");
const force = argv.includes("--force");
const only = argValue(argv, "--only")?.split(",");
const root = recordsRoot(argv);

const LOOP = { width: 640, height: 480, fps: 24, maxBytes: 400 * 1024, crf: [27, 29, 31, 33] };
const WIDTHS = [800, 1600];
const APPAREL_WIDTHS = [600, 1200];

sharp.concurrency(2);

const jobs = [];
const out = (publicPath) => join(PUBLIC_DIR, publicPath);
const need = (publicPath) => force || !existsSync(out(publicPath));

for (const product of PRODUCTS) {
  if (only && !only.includes(product.slug)) continue;
  for (const image of product.media.images) {
    const paths = imagePaths(product.slug, image.name);
    const source = imageSource(root, product, image);
    for (const [width, target] of [[WIDTHS[0], paths.small], [WIDTHS[1], paths.src]]) {
      if (need(target)) jobs.push({ type: "image", source, target, width });
    }
  }
  if (product.media.loop) {
    const paths = loopPaths(product.slug);
    const frames = loopFramesDir(root, product.media.loop);
    if (need(paths.src) || need(paths.poster)) jobs.push({ type: "loop", frames, target: paths.src, poster: paths.poster });
  }
}
for (const c of HERO_CUTOUTS) {
  if (only && !only.includes(c.slug)) continue;
  if (need(cutoutPath(c.slug))) jobs.push({ type: "cutout", source: cutoutSource(root, c.code), target: cutoutPath(c.slug) });
}
for (const design of readMerch(root)) {
  if (only && !only.includes(design.slug)) continue;
  for (const name of ["mockup", "art"]) {
    const paths = apparelPaths(design.slug, name);
    const source = apparelSource(root, design, name);
    for (const [width, target] of [[APPAREL_WIDTHS[0], paths.small], [APPAREL_WIDTHS[1], paths.src]]) {
      if (need(target)) jobs.push({ type: "apparel", source, target, width });
    }
  }
}
for (const design of readCapsule(root).designs) {
  if (only && !only.includes(design.slug)) continue;
  for (const side of ["back", "front"]) {
    for (const name of ["mockup", "art"]) {
      const paths = capsulePaths(design.slug, side, name);
      const source = capsuleSource(root, design, side, name);
      for (const [width, target] of [[APPAREL_WIDTHS[0], paths.small], [APPAREL_WIDTHS[1], paths.src]]) {
        if (need(target)) jobs.push({ type: "apparel", source, target, width });
      }
    }
  }
}
if (!only && need(OG_PATH)) {
  jobs.push({ type: "og", source: join(productFolder(root, OG_SOURCE.code), "ilan", OG_SOURCE.file), target: OG_PATH });
}

for (const job of jobs) {
  const src = job.source ?? job.frames;
  if (!existsSync(src)) console.log(`MISSING SOURCE  ${src}`);
}
console.log(`${jobs.length} file(s) to make${write ? "" : " (dry run; add --write)"}:`);
for (const job of jobs) console.log(`  ${job.type.padEnd(6)} ${job.target}`);
if (!write) process.exit(0);

function ensureDir(publicPath) {
  mkdirSync(dirname(out(publicPath)), { recursive: true });
}

async function makeImage({ source, target, width }) {
  ensureDir(target);
  await sharp(source)
    .resize(width, Math.round((width * 3) / 4), { fit: "contain", background: "#ffffff" })
    .webp({ quality: 80, effort: 5 })
    .toFile(out(target));
}

/** An apparel picture: 5:6, on the art's own dark ground. */
async function makeApparel({ source, target, width }) {
  ensureDir(target);
  await sharp(source)
    .resize(width, Math.round((width * 6) / 5), { fit: "contain", background: "#0b0d0a" })
    .webp({ quality: 80, effort: 5 })
    .toFile(out(target));
}

async function makeCutout({ source, target }) {
  ensureDir(target);
  await sharp(source).resize(900, 900, { fit: "inside" }).webp({ quality: 80, alphaQuality: 90, effort: 5 }).toFile(out(target));
}

async function makeOg({ source, target }) {
  ensureDir(target);
  await sharp(source)
    .resize(OG_SIZE.width, OG_SIZE.height, { fit: "cover", position: "centre" })
    .jpeg({ quality: 82, mozjpeg: true })
    .toFile(out(target));
}

/** Every second frame forward, then back without repeating the ends: a seamless sway. */
function swayOrder(count) {
  const forward = [];
  for (let i = 1; i <= count; i += 2) forward.push(i);
  return [...forward, ...forward.slice(1, -1).reverse()];
}

async function makeLoop({ frames, target, poster }) {
  const names = readdirSync(frames).filter((n) => /^kare_\d{4}\.png$/.test(n)).sort();
  if (names.length < 48) throw new Error(`${frames}: only ${names.length} frames`);
  const tmp = mkdtempSync(join(tmpdir(), "studio-loop-"));
  try {
    swayOrder(names.length).forEach((frame, i) => {
      symlinkSync(join(frames, names[frame - 1]), join(tmp, `f_${String(i + 1).padStart(4, "0")}.png`));
    });
    ensureDir(target);
    let bytes = Infinity;
    for (const crf of LOOP.crf) {
      const r = spawnSync(
        "ffmpeg",
        [
          "-y", "-loglevel", "error",
          "-framerate", String(LOOP.fps), "-i", join(tmp, "f_%04d.png"),
          "-vf", `scale=${LOOP.width}:${LOOP.height}:flags=lanczos,format=yuv420p`,
          "-c:v", "libx264", "-preset", "slow", "-crf", String(crf),
          "-profile:v", "high", "-level", "3.1", "-threads", "2",
          "-movflags", "+faststart", "-an",
          out(target),
        ],
        { stdio: "inherit" },
      );
      if (r.status !== 0) throw new Error(`ffmpeg failed for ${target}`);
      bytes = statSync(out(target)).size;
      if (bytes <= LOOP.maxBytes) break;
    }
    if (bytes > LOOP.maxBytes) console.log(`  note: ${target} is ${Math.round(bytes / 1024)} KB at the lowest quality step`);
    ensureDir(poster);
    await sharp(join(frames, names[0])).resize(LOOP.width, LOOP.height).webp({ quality: 80, effort: 5 }).toFile(out(poster));
  } finally {
    rmSync(tmp, { recursive: true, force: true });
  }
}

let made = 0;
for (const job of jobs) {
  if (job.type === "image") await makeImage(job);
  else if (job.type === "apparel") await makeApparel(job);
  else if (job.type === "cutout") await makeCutout(job);
  else if (job.type === "og") await makeOg(job);
  else if (job.type === "loop") await makeLoop(job);
  made += 1;
  const kb = Math.round(statSync(out(job.target)).size / 1024);
  console.log(`  made ${job.target} (${kb} KB)`);
}
console.log(`Made ${made} file(s).`);
