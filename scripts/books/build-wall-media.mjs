/**
 * The pictures of the bookshelves (/books) and of the book that opens on its own page:
 * every cover cut to the sizes it is shown at, the page a book opens at when somebody
 * reaches for it on the shelf, and its other sample pages at one size.
 *
 *   node scripts/books/build-wall-media.mjs              says what is missing or out of date
 *   node scripts/books/build-wall-media.mjs --write      makes it   [--only <slug>]
 *
 * It reads public/images/books/<slug>.webp and the book's own sample pages in
 * public/images/previews/<slug>/, and writes public/images/books/cut/ and
 * src/content/book-cuts.json. Every name carries a hash of what it was cut from, so a
 * replaced cover gets a new address and `book-cuts.test.ts` fails until this has been run.
 */
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

import sharp from "sharp";

import { clearCuts, writeCuts } from "../studio/models/cuts.mjs";

const ROOT = fileURLToPath(new URL("../../", import.meta.url));
const COVERS = join(ROOT, "public/images/books");
const PAGES = join(ROOT, "public/images/previews");
const OUT = join(COVERS, "cut");
const DATA = join(ROOT, "src/content/book-cuts.json");

const COVER_WIDTHS = [220, 340, 520, 800];
const PAGE_WIDTHS = [300, 480];
/** As wide as a page is drawn in the open book. A large or a fine screen gets the sample page itself. */
const LEAF_WIDTH = 480;

/** Where the first sample page is the tail of something: the one that shows what the book is like. */
const OPENS_AT = {
  "british-goblins": 32,
  "chess-and-playing-cards": 29,
  "codex-bestiarium": 40,
  "codex-mythologica": 25,
  "myths-and-legends-of-china": 42,
  "words-from-the-gods": 10,
};

/** The printed book's width and height in inches, by the shape its sample pages were rendered in. */
const TRIMS = {
  "750x1200": [5, 8],
  "825x1275": [5.5, 8.5],
  "900x1350": [6, 9],
  "919x1388": [6, 9],
  "1069x1538": [7, 10],
  "1100x1424": [8.5, 11],
};

const args = process.argv.slice(2);
const write = args.includes("--write");
const only = args.includes("--only") ? args[args.indexOf("--only") + 1] : null;

const hashOf = (...files) => {
  const hash = createHash("sha256");
  for (const file of files) hash.update(readFileSync(file));
  return hash.digest("hex").slice(0, 8);
};

const slugs = readdirSync(COVERS)
  .filter((name) => name.endsWith(".webp"))
  .map((name) => name.slice(0, -5))
  .sort();

const before = existsSync(DATA) ? JSON.parse(readFileSync(DATA, "utf8")) : {};
const after = {};
let stale = 0;
if (write) mkdirSync(OUT, { recursive: true });

for (const slug of slugs) {
  const cover = join(COVERS, `${slug}.webp`);
  const folder = join(PAGES, slug);
  const pages = existsSync(folder)
    ? readdirSync(folder)
        .map((name) => /^p(\d+)\.webp$/.exec(name)?.[1])
        .filter(Boolean)
        .map(Number)
        .sort((a, b) => a - b)
    : [];
  const at = OPENS_AT[slug] ?? pages[0];
  if (at && !pages.includes(at)) throw new Error(`${slug}: there is no sample page ${at}`);

  const entry = { cover: { src: `/images/books/cut/${slug}-${hashOf(cover)}`, widths: COVER_WIDTHS, height: 0 } };
  const { width, height } = await sharp(cover).metadata();
  entry.cover.height = Math.round((COVER_WIDTHS.at(-1) * height) / width);
  if (at) {
    const file = join(folder, `p${at}.webp`);
    const page = await sharp(file).metadata();
    const trim = TRIMS[`${page.width}x${page.height}`];
    if (!trim) throw new Error(`${slug}: a sample page of ${page.width} × ${page.height} px belongs to no known book size`);
    entry.page = { src: `/images/books/cut/${slug}-page-${hashOf(file)}`, widths: PAGE_WIDTHS, height: Math.round((PAGE_WIDTHS.at(-1) * page.height) / page.width) };
    entry.tall = Math.round(trim[1] * 25.4);
    entry.leaves = Object.fromEntries(pages.map((n) => [n, n === at ? entry.page.src : `/images/books/cut/${slug}-p${n}-${hashOf(join(folder, `p${n}.webp`))}`]));
  }
  after[slug] = entry;

  const files = [entry.cover, entry.page].filter(Boolean).flatMap((c) => c.widths.map((w) => `${c.src}-${w}.avif`));
  files.push(...Object.values(entry.leaves ?? {}).map((src) => `${src}-${LEAF_WIDTH}.avif`));
  const same = JSON.stringify(before[slug]) === JSON.stringify(entry) && files.every((file) => existsSync(join(ROOT, "public", file)));
  if (same || (only && only !== slug)) {
    if (!same) after[slug] = before[slug];
    continue;
  }
  stale += 1;
  if (!write) {
    console.log(`${slug}: to be cut`);
    continue;
  }
  const kept = (cuts) => cuts && cuts.widths.every((w) => existsSync(join(ROOT, "public", `${cuts.src}-${w}.avif`)));
  let kb = "as it was";
  if (!kept(entry.cover)) {
    clearCuts(OUT, slug);
    kb = await writeCuts(cover, OUT, entry.cover.src.split("/").pop(), COVER_WIDTHS);
  }
  let pageKb = entry.page ? "as it was" : "none";
  if (entry.page && !kept(entry.page)) {
    clearCuts(OUT, `${slug}-page`);
    pageKb = await writeCuts(join(folder, `p${at}.webp`), OUT, entry.page.src.split("/").pop(), PAGE_WIDTHS);
  }
  const leaves = [];
  for (const n of pages.filter((p) => p !== at)) {
    clearCuts(OUT, `${slug}-p${n}`);
    const { size } = await sharp(join(folder, `p${n}.webp`)).resize({ width: LEAF_WIDTH }).avif({ quality: 56, effort: 5 }).toFile(join(ROOT, "public", `${entry.leaves[n]}-${LEAF_WIDTH}.avif`));
    leaves.push(`${n}: ${Math.round(size / 1024)}`);
  }
  console.log(`${slug}: cover ${kb}, page ${at ?? "-"} ${pageKb}, leaves ${leaves.join(", ") || "none"} KB`);
}

if (write) {
  writeFileSync(DATA, `${JSON.stringify(after, null, 2)}\n`);
  console.log(`${Object.keys(after).length} books, ${stale} cut anew`);
} else if (stale) {
  process.exitCode = 1;
}
