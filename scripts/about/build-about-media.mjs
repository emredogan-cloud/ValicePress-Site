/**
 * The pictures of /about: the Rose Window in its opening of the wall, by day and by night,
 * and the drawing on the sheet of tracing paper that hangs over it.
 *
 *   node scripts/about/build-about-media.mjs --from <folder>
 *
 * The folder holds what the studio's own scripts drew from the geometry of the Cathedral
 * Suncatchers: `pencere_day.png` and `pencere_night.png` (272 mm across, seen straight on,
 * nothing outside the ring) and `cizim.svg` (an A4 sheet in millimetres, the middle of the
 * rose at 105, 137). `rose-window.module.css` lays the one over the other by these numbers.
 */
import { copyFileSync, mkdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { gzipSync } from "node:zlib";

import { writeCuts } from "../studio/models/cuts.mjs";

const from = process.argv[process.argv.indexOf("--from") + 1];
if (!process.argv.includes("--from") || !from) throw new Error("--from <folder> is missing");
const to = "public/images/about";
mkdirSync(to, { recursive: true });

for (const light of ["day", "night"]) {
  const kb = await writeCuts(readFileSync(join(from, `pencere_${light}.png`)), to, `rose-window-${light}`, [480, 800, 1120, 1440]);
  console.log(`rose-window-${light}: ${kb} KB`);
}
copyFileSync(join(from, "cizim.svg"), join(to, "rose-window-drawing.svg"));
console.log(`rose-window-drawing.svg: ${Math.round(gzipSync(readFileSync(join(to, "rose-window-drawing.svg"))).length / 1024)} KB on the wire`);
