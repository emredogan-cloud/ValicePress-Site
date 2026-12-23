/**
 * How the shirts of /shirts look: stills of every design on our own shirt model, and
 * what is needed to turn the two-sided ones. Written by
 * `scripts/studio/build-studio-shirts.mjs`; the names and words are in `studio.ts`.
 *
 * Every still shows the same piece of wall (`SHIRT_PICTURE`), so the page can hang
 * them on one rail, and the 3D shirt takes a still's place without a jump.
 */
import shirts from "@/content/studio-shirts.json";

export type ShirtSide = "front" | "back";

export interface ShirtInk {
  name: string;
  colour: string;
}

export interface ShirtLook {
  /** The cloth it is shown on first. */
  cloth: string;
  /** Pixels across, narrow to wide. */
  widths: number[];
  /** The inks of a two-sided drawing, most of it first. */
  inks?: ShirtInk[];
  /** `still`: by cloth, the path without `-<width>.avif`. `art`: the drawing alone, for the turning shirt. */
  sides: Partial<Record<ShirtSide, { still: Record<string, string>; art?: string }>>;
}

/** What a still shows, in units of 100 mm: the hook is over x = 0, the shoulder at y = 0. */
export const SHIRT_PICTURE: { left: number; top: number; width: number; height: number } = shirts.picture;
/** The shirt itself, for `shirt-mesh.ts`. */
export const SHIRT_MESH: string = shirts.mesh;
export const SHIRT_CLOTH: Record<string, string> = shirts.cloths;
export const SHIRT_LOOKS = shirts.shirts as unknown as Record<string, ShirtLook | undefined>;
