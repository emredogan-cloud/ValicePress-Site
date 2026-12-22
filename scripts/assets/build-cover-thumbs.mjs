#!/usr/bin/env node
/**
 * build-cover-thumbs.mjs — the narrower copies of every book cover the site draws.
 *
 * WHY THIS EXISTS
 * `book-marquee.tsx` swaps `/images/books/<slug>.webp` for
 * `/images/books/thumb/<slug>.webp`, so the thumb is what the homepage actually
 * requests. Nothing generated them: they were made by hand, and on 2026-09-20 a
 * sweep found exactly two covers with no thumb — `puzzles-old-and-new` and
 * `words-from-the-gods`, the two books added to the catalogue most recently.
 * Hand-made assets go missing for whichever book was added last, every time.
 *
 * Since 2026-12-22 every `next/image` on the site is served by
 * `src/lib/static-image-loader.ts` instead of Vercel's optimiser (whose monthly
 * allowance ran out and answered 402), and a cover is drawn from the narrowest
 * copy at least as wide as the slot asks: `w128/`, `w256/`, `thumb/` (432 px).
 * The list lives in `src/lib/cover-copies.ts`; keep the two in step.
 * `static-image-loader.test.ts` fails when a cover is missing a copy.
 *
 * A copy is a plain fixed-width rendition of the cover with the aspect ratio
 * left alone, which is what the 30 thumbs that already existed measured as
 * (432x648 for a 2:3 cover, 432x691 for the taller ones).
 *
 *   node scripts/assets/build-cover-thumbs.mjs            # report what is missing
 *   node scripts/assets/build-cover-thumbs.mjs --write    # generate it
 *   node scripts/assets/build-cover-thumbs.mjs --write --all   # rebuild every copy
 *
 * Then `node scripts/assets/asset-manifest.mjs`: every file under
 * public/images belongs in the manifest.
 *
 * Dry run by default, like every other script in this repository.
 */
import { readdir, mkdir, stat } from "node:fs/promises";
import { existsSync } from "node:fs";
import path from "node:path";
import sharp from "sharp";

const COVERS = "public/images/books";
/** Mirrors COVER_COPIES in src/lib/cover-copies.ts. */
const COPIES = [
  { dir: "w128", width: 128 },
  { dir: "w256", width: 256 },
  { dir: "thumb", width: 432 },
];

const write = process.argv.includes("--write");
const all = process.argv.includes("--all");

const files = (await readdir(COVERS)).filter((f) => f.endsWith(".webp")).sort();

let made = 0;
let skipped = 0;
for (const { dir, width } of COPIES) {
  const out = path.join(COVERS, dir);
  await mkdir(out, { recursive: true });
  for (const f of files) {
    const src = path.join(COVERS, f);
    const dst = path.join(out, f);
    const label = `${dir}/${f}`.padEnd(48);
    if (existsSync(dst) && !all) { skipped += 1; continue; }
    const meta = await sharp(src).metadata();
    const h = Math.round((meta.height * width) / meta.width);
    if (!write) {
      console.log(`  WOULD WRITE  ${label} ${meta.width}x${meta.height} -> ${width}x${h}`);
      made += 1;
      continue;
    }
    await sharp(src).resize({ width }).webp({ quality: 82 }).toFile(dst);
    const { size } = await stat(dst);
    console.log(`  WROTE        ${label} ${meta.width}x${meta.height} -> ${width}x${h}  ${Math.round(size / 1024)}KB`);
    made += 1;
  }
}
console.log(`\n${write ? "wrote" : "would write"} ${made} · left alone ${skipped} · ${files.length} covers × ${COPIES.length} copies`);
if (!write && made > 0) console.log("Dry run. Add --write to generate.");
