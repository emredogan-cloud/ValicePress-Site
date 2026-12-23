/**
 * Puts a new build of the library's hall in place.
 *
 *   node scripts/library/set-hall.mjs <folder>
 *
 * The folder holds what the hall's own tools write (they live with the drawing, outside this
 * repository): `hall.bin`, the shape, and the pictures that belong to it: the light worked
 * out for that shape, the stone, the floor and the glass.
 *
 * One hash is taken of all of them and goes into both names (`hall-<hash>.bin`,
 * `images/library/hall-<hash>/`). Browsers keep `/models` for a year, and light worked out for
 * another shape falls in the wrong places: a new build is a new address, whole. The hash is
 * written into `hall-files.ts`; `hall-mesh.test.ts` checks it against the files.
 *
 * Afterwards: `capture-poster.mjs` (the first view is a photograph of the hall), then
 * `scripts/assets/asset-manifest.mjs`.
 */
import { createHash } from "node:crypto";
import { cp, mkdir, readFile, readdir, rm, writeFile } from "node:fs/promises";
import path from "node:path";

const MODELS = "public/models/library";
const PICTURES = "public/images/library";
const CODE = "src/components/spiral-library/scene/hall-files.ts";

const [from] = process.argv.slice(2);
if (!from) throw new Error("which folder? node scripts/library/set-hall.mjs <folder>");

const pictures = (await readdir(from)).filter((f) => f.endsWith(".webp")).sort();
const hash = createHash("sha256");
for (const f of ["hall.bin", ...pictures]) hash.update(f).update(await readFile(path.join(from, f)));
const name = hash.digest("hex").slice(0, 8);

for (const [folder, keep] of [[MODELS, `hall-${name}.bin`], [PICTURES, `hall-${name}`]]) {
  await mkdir(folder, { recursive: true });
  for (const old of await readdir(folder)) if (/^hall(-[0-9a-f]{8})?(\.bin)?$/.test(old) && old !== keep) await rm(path.join(folder, old), { recursive: true });
}
await cp(path.join(from, "hall.bin"), path.join(MODELS, `hall-${name}.bin`));
await mkdir(path.join(PICTURES, `hall-${name}`), { recursive: true });
for (const f of pictures) await cp(path.join(from, f), path.join(PICTURES, `hall-${name}`, f));

const code = await readFile(CODE, "utf8");
const next = code.replace(/const HALL = "[^"]*";/, `const HALL = "${name}";`);
if (!next.includes(`const HALL = "${name}";`)) throw new Error(`${CODE} does not name the hall`);
await writeFile(CODE, next);
console.log(`hall ${name}: the shape and ${pictures.length} pictures`);
