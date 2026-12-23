"use client";

import { preload } from "react-dom";

/**
 * Asks for a picture of the first screen in the head of the page: a background, which
 * the browser finds only in the style sheet, or a `<picture>`, which React does not ask
 * for by itself. Draws nothing.
 *
 * It is a Client Component for the reason given at `EagerImage`: from a Server Component
 * the same request travels with every link to the page, and the home page fetched the
 * studio's opening pictures for people who never went there.
 */
export function EarlyPicture({
  src,
  type,
  srcSet,
  sizes,
  media,
}: {
  src: string;
  type: string;
  srcSet?: string;
  sizes?: string;
  /** Where one of two pictures is shown: only the one this screen needs is asked for. */
  media?: string;
}) {
  preload(src, { as: "image", type, imageSrcSet: srcSet, imageSizes: sizes, media, fetchPriority: "high" });
  return null;
}
