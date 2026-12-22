/**
 * A photograph of the tower, on screen at once, while the real one loads.
 *
 * On a slow phone the WebGL scene took about eight seconds to draw its first
 * frame (1.6 Mbps, 2026-10), and all that time the stage was a dark room with
 * "Opening the library…" in it. The poster is that same scene — not a drawing
 * of it: `scripts/library/capture-poster.mjs` photographs the live tower at the
 * top shelf with every cover loaded, the page's own lettering hidden — so the
 * reader sees the library before the library can move, and the live scene
 * takes its place with a crossfade once it can show the same picture
 * (`spiral-library.tsx`).
 *
 * TWO FRAMINGS, because the scene frames itself to the stage: a wide one for
 * a stage wider than it is tall, a tall one for a phone or an upright tablet.
 * Each is a single file, in the server's HTML, so the browser starts it before
 * any script runs; it is the page's largest picture, so it asks for high
 * priority.
 *
 * `poster-manifest.json`, written by the same script, records what the
 * photograph shows — the shelves it reaches and every book on them — and when
 * it was taken. `library-poster.test.ts` fails if a book in it is no longer
 * published (the poster may lag the catalogue by a new arrival; it may never
 * show a book the store does not sell), or if a file is not the size below.
 * Re-take it when the top shelf changes: `node scripts/library/capture-poster.mjs`.
 */

export interface PosterFile {
  src: string;
  width: number;
  height: number;
}

/** The two photographs, at the sizes the capture script takes them (`scripts/library/capture-poster.mjs`). */
export const POSTER: { wide: PosterFile; tall: PosterFile } = {
  /** A 1920 × 920 stage at 1× — a 1080p screen's, and near every laptop's 2:1. */
  wide: { src: "/images/library/poster-wide.webp", width: 1920, height: 920 },
  /** A 412 × 736 phone stage at 2×. */
  tall: { src: "/images/library/poster-tall.webp", width: 824, height: 1472 },
};

/** A stage taller than it is wide takes the tall framing. */
const TALL_MEDIA = "(max-aspect-ratio: 1/1)";

export function LibraryPoster({
  shown,
  instant,
  onFaded,
}: {
  /** False once the live scene has taken over: the poster fades out. */
  shown: boolean;
  /** No crossfade (reduced motion): the swap is a cut. */
  instant: boolean;
  /** The fade-out has finished: the poster can leave the page. */
  onFaded?: () => void;
}) {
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
      <picture>
        <source media={TALL_MEDIA} srcSet={POSTER.tall.src} width={POSTER.tall.width} height={POSTER.tall.height} />
        <img
          src={POSTER.wide.src}
          width={POSTER.wide.width}
          height={POSTER.wide.height}
          alt=""
          decoding="async"
          fetchPriority="high"
          className="h-full w-full object-cover object-[50%_40%]"
          // Element Timing (Chromium): when the poster was painted, for the measurement scripts.
          {...{ elementtiming: "library-poster" }}
        />
      </picture>
    </div>
  );
}
