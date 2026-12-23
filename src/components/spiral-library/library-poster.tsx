import type { Ref } from "react";

import { EarlyPicture } from "@/components/media/early-picture";

/**
 * A photograph of the first view, on screen at once, while the real one loads: the nave
 * from its door, with the tower at the far end.
 *
 * It is the scene itself, not a drawing of it: `scripts/library/capture-poster.mjs`
 * photographs the live scene at the door with every cover on the tower loaded, and the
 * live scene takes its place with a crossfade once it can show the same picture
 * (`spiral-library.tsx`). In the 2D view, which a phone opens on, it is simply the
 * picture over the title.
 *
 * TWO FRAMINGS: a wide one, and a tall one for a phone or an upright tablet. The lens the
 * scene opens with (`doorLens` in `library-geometry.ts`) works out the same crop as
 * `object-fit: cover`, so the two lie exactly on each other. It is the page's largest
 * picture, so it is asked for in the head of the page, in AVIF, at the size the screen
 * needs.
 *
 * `poster-manifest.json`, written by the same script, records what the photograph shows —
 * the shelves it reaches and every book on them. `library-poster.test.ts` fails if a book
 * in it is no longer published (the picture may lag the catalogue by a new arrival; it may
 * never show a book the store does not sell), or if a file is missing or not the size
 * below. Re-take it when the top shelves change.
 */

export interface PosterFile {
  /** The path without `-<width>.avif`. */
  src: string;
  /** Pixels across, narrow to wide. */
  widths: readonly number[];
  /** The widest, in pixels. */
  width: number;
  height: number;
}

export const POSTER: { wide: PosterFile; tall: PosterFile } = {
  /** A 1920 × 920 stage: a 1080p screen's, and near every laptop's 2:1. */
  wide: { src: "/images/library/nave-wide", widths: [960, 1440, 1920], width: 1920, height: 920 },
  /** A phone's stage in the 2D view, 412 × 620, at 2×. */
  tall: { src: "/images/library/nave-tall", widths: [540, 824], width: 824, height: 1240 },
};

/** A window taller than it is wide takes the tall framing; `isTall` asks the same question. */
const TALL_MEDIA = "(max-aspect-ratio: 1/1)";
const WIDE_MEDIA = "(min-aspect-ratio: 1001/1000)";
export const isTall = (width: number, height: number) => width <= height;

const sources = ({ src, widths }: PosterFile) => widths.map((w) => `${src}-${w}.avif ${w}w`).join(", ");
/**
 * The tall picture is as wide as the phone. On the finest screens one of a little over two
 * pixels to a point looks as sharp as one of three, and is here in half the time.
 */
const TALL_SIZES = "(min-resolution: 2.5dppx) 72vw, 100vw";

export function LibraryPoster({
  shown,
  instant,
  onFaded,
  ref,
}: {
  /** False once the live scene has taken over: the picture fades out. */
  shown: boolean;
  /** No crossfade (reduced motion): the swap is a cut. */
  instant: boolean;
  /** The fade-out has finished: the picture can leave the page. */
  onFaded?: () => void;
  /** The picture itself: until the scene is there, the walk moves towards it. */
  ref?: Ref<HTMLImageElement>;
}) {
  const { wide, tall } = POSTER;
  return (
    <div
      aria-hidden
      data-library-poster=""
      onTransitionEnd={(e) => {
        if (!shown && e.target === e.currentTarget) onFaded?.();
      }}
      className={`pointer-events-none absolute inset-0 ${instant ? "" : "transition-opacity duration-700 ease-out"} ${
        shown ? "opacity-100" : "opacity-0"
      }`}
    >
      <EarlyPicture src={`${wide.src}-${wide.widths[0]}.avif`} type="image/avif" srcSet={sources(wide)} sizes="100vw" media={WIDE_MEDIA} />
      <EarlyPicture src={`${tall.src}-${tall.widths[0]}.avif`} type="image/avif" srcSet={sources(tall)} sizes={TALL_SIZES} media={TALL_MEDIA} />
      <picture>
        <source type="image/avif" media={TALL_MEDIA} srcSet={sources(tall)} sizes={TALL_SIZES} width={tall.width} height={tall.height} />
        <source type="image/avif" srcSet={sources(wide)} sizes="100vw" width={wide.width} height={wide.height} />
        <source media={TALL_MEDIA} srcSet={`${tall.src}.webp`} width={tall.width} height={tall.height} />
        <img
          ref={ref}
          src={`${wide.src}.webp`}
          width={wide.width}
          height={wide.height}
          alt=""
          decoding="async"
          fetchPriority="high"
          draggable={false}
          // The walk before the scene is there grows out of the tower's own place in the picture.
          className="h-full w-full origin-[50%_57%] object-cover object-center"
          // Element Timing (Chromium): when the picture was painted, for the measurement scripts.
          {...{ elementtiming: "library-poster" }}
        />
      </picture>
    </div>
  );
}
