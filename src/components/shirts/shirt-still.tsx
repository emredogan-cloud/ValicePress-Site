import type { CSSProperties } from "react";

import { CutPicture, sizesOf, type Lengths } from "@/components/studio/cut-picture";

/** How wide 100 mm are on the page: `--u` in shirts.module.css says the same. */
export type ShirtScale = Lengths;

/** A shirt as it hangs, on a clear ground: the page's own rail and wall are behind it. */
export function ShirtStill({
  path,
  widths,
  picture,
  scale,
  alt,
  first,
  className,
}: {
  /** Without `-<width>.avif`. */
  path: string;
  widths: readonly number[];
  picture: { width: number; height: number };
  scale: ShirtScale;
  alt: string;
  /** On the first screen. */
  first?: boolean;
  className?: string;
}) {
  return (
    <CutPicture
      cuts={{ src: path, widths, height: Math.round((widths[widths.length - 1] * picture.height) / picture.width) }}
      sizes={sizesOf(scale, picture.width)}
      alt={alt}
      first={first}
      className={className}
      style={{ "--pw": picture.width, "--ph": picture.height } as CSSProperties}
    />
  );
}
