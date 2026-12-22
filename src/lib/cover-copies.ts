/**
 * The pre-built copies of every front cover, and the one rule for choosing one.
 *
 * A front cover is `/images/books/<slug>.webp`, 1000 px wide. Beside it,
 * `scripts/assets/build-cover-thumbs.mjs` cuts narrower copies of the same
 * picture into sub-directories of the same name. The catalogue draws covers
 * from 84 to about 300 CSS px wide, so most requests are answered by a copy
 * and the 1000 px file is only sent where a slot needs more than the widest
 * copy holds.
 *
 * Read by `static-image-loader.ts` (every `next/image` on the site) and by the
 * spiral library's texture loader, which fetches covers itself.
 * `static-image-loader.test.ts` fails when a cover is missing one of its copies.
 */

/** Pre-built copies of every front cover, narrowest first: [width in px, directory]. */
export const COVER_COPIES: ReadonlyArray<readonly [number, string]> = [
  [128, "w128"],
  [256, "w256"],
  [432, "thumb"],
];

const FRONT_COVER = /^\/images\/books\/([a-z0-9-]+)\.webp$/;

/**
 * The narrowest copy of a front cover that is at least `width` px wide, or
 * `null` when `src` is not a front cover or no copy is wide enough (the cover
 * itself is then the file to send).
 */
export function coverCopySrc(src: string, width: number): string | null {
  const m = FRONT_COVER.exec(src);
  if (!m) return null;
  const copy = COVER_COPIES.find(([w]) => width <= w);
  return copy ? `/images/books/${copy[1]}/${m[1]}.webp` : null;
}
