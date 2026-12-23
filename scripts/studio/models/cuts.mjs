/**
 * The files behind `CutPicture`: one picture as AVIF at several widths, and its last
 * width but one as WebP, for a browser that does not know AVIF.
 *
 *   <dir>/<name>-<width>.avif
 *   <dir>/<name>-<width>.webp
 */
import { readdirSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";

import sharp from "sharp";

/** Writes the cuts of a PNG and says how many kilobytes each has. */
export async function writeCuts(png, dir, name, widths) {
  const made = await Promise.all(
    widths.map(async (width, k) => {
      const cut = sharp(png).resize({ width });
      const avif = await cut.clone().avif({ quality: 56, effort: 5 }).toBuffer();
      writeFileSync(join(dir, `${name}-${width}.avif`), avif);
      if (k !== Math.max(0, widths.length - 2)) return [avif.length];
      const webp = await cut.clone().webp({ quality: 80, alphaQuality: 78, effort: 6 }).toBuffer();
      writeFileSync(join(dir, `${name}-${width}.webp`), webp);
      return [avif.length, webp.length];
    }),
  );
  return made.map((sizes) => sizes.map((bytes) => Math.round(bytes / 1024)).join("+")).join("/");
}

/** Takes away the earlier cuts of a picture: `<name>-<hash>-<width>.<kind>`. */
export function clearCuts(dir, name) {
  const mine = new RegExp(`^${name}-[0-9a-f]{8}-\\d+\\.(avif|webp)$`);
  for (const file of readdirSync(dir)) if (mine.test(file)) rmSync(join(dir, file));
}
