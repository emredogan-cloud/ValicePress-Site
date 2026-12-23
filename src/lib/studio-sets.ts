/**
 * How every product stands on the wall of /studio: one picture of the whole set, and
 * where it lies, in millimetres. Written by `scripts/studio/build-studio-sets.mjs`.
 * All of them are drawn from the same place, so one millimetre is as long in one
 * picture as in the next, and the page can set them side by side at one scale.
 */
import sets from "@/content/studio-sets.json";

export interface StudioSet {
  /** The path without `-<width>.avif`. */
  src: string;
  /** Pixels across, narrow to wide. */
  widths: number[];
  /** The picture, shadows included. */
  width: number;
  height: number;
  /** Its lower edge above the front edge of the ledge. */
  above: number;
  /** The things themselves: from where to where, counted from the picture's left edge. */
  from: number;
  to: number;
  /** Their highest point above the front edge of the ledge. */
  high: number;
}

/** How deep the ledge looks from where we stand. */
export const LEDGE_MM: number = sets.ledge;
export const STUDIO_SETS = sets.sets as unknown as Record<string, StudioSet | undefined>;

/** Its picture for `CutPicture`. */
export function setCuts({ src, widths, width, height }: StudioSet) {
  return { src, widths, height: Math.round((widths[widths.length - 1] * height) / width) };
}
