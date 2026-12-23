import { stillSources, type StudioStill } from "@/lib/studio-models";

import { Carried } from "./carried";

/**
 * The still of a part in its square. The square is the caller's: any box with
 * `position: relative` and equal sides. The picture lies in it where the part's own
 * drawing has it, shadow and all, so it may reach a little outside.
 *
 * `name`: the same part on another page. Following a link, the browser carries the
 * picture from its place there to its place here.
 */
/** How wide a square is, by media query, the last one without: [["(min-width: 900px)", "40vw"], ["", "80vw"]]. */
export type SquareWidths = readonly (readonly [media: string, width: string])[];

/** The square on the first screen of a product page: `.stage` in `layer-view.module.css`. */
export const LAYER_SQUARE: SquareWidths = [["(min-width: 900px)", "min(48vw, 72svh)"], ["", "min(88vw, 40svh)"]];

/** The `sizes` of a still in such a square: the picture is a little narrower or wider than its square. */
export function stillSizes(still: StudioStill, square: SquareWidths): string {
  const share = (still.box[2] - still.box[0]).toFixed(2);
  return square.map(([media, side]) => `${media} calc(${side} * ${share})`.trim()).join(", ");
}

export function StillPicture({
  still,
  alt,
  square,
  name,
  className,
  first = false,
}: {
  still: StudioStill;
  alt: string;
  square: SquareWidths;
  name?: string;
  className?: string;
  /** On the first screen: fetched at once and before everything else. */
  first?: boolean;
}) {
  const [left, top, right] = still.box;
  const { src, srcSet, width, height } = stillSources(still);
  const picture = (
    // eslint-disable-next-line @next/next/no-img-element -- three fixed cuts with transparency, made by scripts/studio
    <img
      src={src}
      srcSet={srcSet}
      sizes={stillSizes(still, square)}
      alt={alt}
      width={width}
      height={height}
      loading={first ? "eager" : "lazy"}
      fetchPriority={first ? "high" : undefined}
      decoding="async"
      draggable={false}
      className={className}
      style={{ position: "absolute", left: `${left * 100}%`, top: `${top * 100}%`, width: `${(right - left) * 100}%`, maxWidth: "none", height: "auto" }}
    />
  );
  return <Carried name={name}>{picture}</Carried>;
}
