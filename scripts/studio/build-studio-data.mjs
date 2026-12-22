#!/usr/bin/env node
/**
 * build-studio-data.mjs — writes src/content/studio.json, the data behind
 * /studio, from Valice Studio's shop records.
 *
 *   node scripts/studio/build-studio-data.mjs            # dry run: what would be listed, and why not
 *   node scripts/studio/build-studio-data.mjs --write    # write src/content/studio.json
 *   --records <dir>   the studio's records folder (default: $STUDIO_RECORDS_DIR or ~/Downloads/3B-SALES)
 *
 * A product is listed only when its listings are FOUND in the records (the
 * publication log, the Collection I notes): every button links the exact
 * listing the record names. Pictures and loops must already be in public/ —
 * run build-studio-media.mjs --write first; their measured sizes go into the
 * data. The write is refused while any check fails (missing evidence, a bundle
 * whose contents disagree with its record, a forbidden word, a price).
 *
 * Dry run by default, like every other script in this repository.
 */
import { existsSync, openSync, readSync, closeSync, writeFileSync } from "node:fs";
import { join, relative } from "node:path";

import { buildStudioData } from "./studio-build.mjs";
import * as manifest from "./studio-manifest.mjs";
import { webpSize } from "./studio-records.mjs";
import { DATA_PATH, PUBLIC_DIR, REPO_ROOT, readCapsule, readMerch, readRecords, recordsRoot } from "./studio-sources.mjs";

const argv = process.argv.slice(2);
const write = argv.includes("--write");
const root = recordsRoot(argv);

function head(file, bytes = 64) {
  const fd = openSync(file, "r");
  try {
    const buf = Buffer.alloc(bytes);
    readSync(fd, buf, 0, bytes, 0);
    return buf;
  } finally {
    closeSync(fd);
  }
}

const media = {
  exists: (publicPath) => existsSync(join(PUBLIC_DIR, publicPath)),
  size: (publicPath) => {
    const file = join(PUBLIC_DIR, publicPath);
    return existsSync(file) && file.endsWith(".webp") ? webpSize(head(file)) : null;
  },
};

const { records, seo } = readRecords(root);
const merch = readMerch(root);
const capsule = readCapsule(root);
const { data, report, problems } = buildStudioData({
  manifest,
  records,
  seo,
  merch,
  capsule,
  media,
  checkedOn: new Date().toISOString().slice(0, 10),
});

const section = (title, rows) => {
  if (!rows.length) return;
  console.log(`\n${title} (${rows.length})`);
  for (const r of rows) console.log(`  ${r}`);
};
section("Listed", report.listed);
section("Left out", report.excluded);
section("Links not found in the records", report.missingLinks);
section("Bundle contents", report.membership);
section("Media not in public/ yet (run build-studio-media.mjs --write)", report.missingMedia);
section("PROBLEMS", problems);

console.log(
  `\n${data.products.length} products (${["designs", "art", "printed"].map((g) => `${data.products.filter((p) => p.group === g).length} ${g}`).join(", ")}), ` +
    `${data.bundles.length} bundles, ${data.apparel.length} apparel designs, ${data.capsule.designs.length} capsule designs, ${data.products.reduce((n, p) => n + p.links.length, 0) + data.bundles.reduce((n, b) => n + b.links.length, 0)} listing links.`,
);

if (!write) {
  console.log("Dry run: nothing written. Add --write to write src/content/studio.json.");
} else if (problems.length || report.missingMedia.length) {
  console.error("Not written: fix the problems and the missing media first.");
  process.exit(1);
} else {
  writeFileSync(DATA_PATH, `${JSON.stringify(data, null, 2)}\n`);
  console.log(`Wrote ${relative(REPO_ROOT, DATA_PATH)}.`);
}
if (problems.length) process.exitCode = 1;
