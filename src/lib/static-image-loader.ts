"use client";

/**
 * static-image-loader.ts — `next/image` without Vercel's on-demand optimiser.
 *
 * WHY THIS EXISTS
 * The project is on Vercel's Hobby plan: 5,000 image transformations a month.
 * On 2026-12-21 they ran out, and from then on every `/_next/image` request
 * the CDN had not already cached answered 402 Payment Required. The covers of
 * the books added that day never drew, and every older picture was set to
 * follow as soon as its cached copy expired.
 *
 * Every picture `next/image` draws on this site is a file under /public/images,
 * cut for the slot it fills, and the covers (most of what the site draws)
 * already exist at the widths the catalogue uses. So this loader, wired in as
 * `images.loaderFile` in `next.config.ts`, hands `next/image` those files:
 *
 *   - a front cover: the narrowest pre-built copy at least as wide as the
 *     srcset candidate (`cover-copies.ts`), the cover itself above that;
 *   - any other local picture: the file itself;
 *   - a remote picture (an R2 cover): its own URL, untouched.
 *
 * A local file carries the candidate's width in its query. A static file
 * ignores the query; `next/image` warns about a loader whose URL does not
 * change with the width, and each srcset entry stays its own URL.
 *
 * Nothing reads `quality`: the files were encoded once, when they were cut.
 */
import { coverCopySrc } from "./cover-copies";

export default function staticImageLoader({
  src,
  width,
}: {
  src: string;
  width: number;
  quality?: number;
}): string {
  const copy = coverCopySrc(src, width);
  if (copy) return copy;
  if (!src.startsWith("/") || src.startsWith("//")) return src;
  return `${src}${src.includes("?") ? "&" : "?"}w=${width}`;
}
