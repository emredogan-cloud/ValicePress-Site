import type { CSSProperties } from "react";

/** How wide 100 mm are on the page, by media query, the last one without: `--u` in shirts.module.css says the same. */
export type ShirtScale = readonly (readonly [media: string, unit: string])[];

/**
 * A shirt as it hangs, on a clear ground: the page's own rail and wall are behind it.
 * `path` is without `-<width>.webp`.
 */
export function ShirtStill({
  path,
  widths,
  picture,
  scale,
  alt,
  first = false,
  className,
}: {
  path: string;
  widths: readonly number[];
  picture: { width: number; height: number };
  scale: ShirtScale;
  alt: string;
  /** On the first screen. */
  first?: boolean;
  className?: string;
}) {
  const last = widths[widths.length - 1];
  return (
    // eslint-disable-next-line @next/next/no-img-element -- three fixed cuts with transparency, made by scripts/studio
    <img
      src={`${path}-${widths[1] ?? last}.webp`}
      srcSet={widths.map((w) => `${path}-${w}.webp ${w}w`).join(", ")}
      sizes={scale.map(([media, unit]) => `${media} calc(${picture.width} * ${unit})`.trim()).join(", ")}
      alt={alt}
      width={last}
      height={Math.round((last * picture.height) / picture.width)}
      loading={first ? "eager" : "lazy"}
      fetchPriority={first ? "high" : undefined}
      decoding="async"
      draggable={false}
      className={className}
      style={{ "--pw": picture.width, "--ph": picture.height } as CSSProperties}
    />
  );
}
