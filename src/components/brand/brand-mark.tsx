/**
 * The Valice Press mark — the V standing in the open book before the globe — on its own
 * cream tile. It is a DERIVATIVE of the founder's logo file, cut by
 * `scripts/brand/build-logo.mjs` (never the source itself, which is not in the repo). The ground is cream because the V and
 * the wordmark are dark green: on this site's dark pages they sit on a tile, the way a
 * printed mark sits on paper — the artwork is not recoloured.
 *
 * Aspect ratio is fixed: the tile is square and so is the image; `width`/`height` are always
 * equal, so a caller cannot stretch it by passing one.
 */

const MARK = [64, 96, 128, 256, 512] as const;

export function BrandMark({ size = 40, className = "", priority = false }: { size?: number; className?: string; priority?: boolean }) {
  const srcSet = MARK.map((w) => `/images/brand/valice-press-mark-${w}.webp ${w}w`).join(", ");
  return (
    <span
      aria-hidden
      className={`inline-flex shrink-0 overflow-hidden rounded-[3px_3px_10px_3px] bg-[#fbf9f1] shadow-[0_1px_3px_rgb(0_0_0/0.35)] ${className}`}
      style={{ width: size, height: size }}
    >
      {/* eslint-disable-next-line @next/next/no-img-element -- a few-KB WebP at the size it renders; the loader hop would cost more than the bytes */}
      <img
        src="/images/brand/valice-press-mark-128.webp"
        srcSet={srcSet}
        sizes={`${size}px`}
        width={size}
        height={size}
        alt=""
        decoding={priority ? "sync" : "async"}
        fetchPriority={priority ? "high" : "auto"}
        className="block h-full w-full"
      />
    </span>
  );
}
