import { CutPicture, sizesOf, type Lengths } from "@/components/studio/cut-picture";
import type { StudioStill } from "@/lib/studio-models";

/** The square on the first screen of a product page: `.stage` in `layer-view.module.css`. */
export const LAYER_SQUARE: Lengths = [["(min-width: 900px)", "min(48vw, 72svh)"], ["", "min(88vw, 40svh)"]];

/** The `sizes` of a still in such a square: the picture is a little narrower or wider than its square. */
export const stillSizes = (still: StudioStill, square: Lengths) => sizesOf(square, still.box[2] - still.box[0]);

/**
 * The still of a part in its square. The square is the caller's: any box with
 * `position: relative` and equal sides. The picture lies in it where the part's own
 * drawing has it, shadow and all, so it may reach a little outside.
 */
export function StillPicture({
  still,
  alt,
  square,
  name,
  className,
  first,
}: {
  still: StudioStill;
  alt: string;
  /** How wide the square is. */
  square: Lengths;
  /** The same part on another page. */
  name?: string;
  className?: string;
  first?: boolean;
}) {
  const [left, top, right] = still.box;
  return (
    <CutPicture
      cuts={still}
      sizes={stillSizes(still, square)}
      alt={alt}
      first={first}
      name={name}
      className={className}
      style={{ position: "absolute", left: `${left * 100}%`, top: `${top * 100}%`, width: `${(right - left) * 100}%`, maxWidth: "none", height: "auto" }}
    />
  );
}
