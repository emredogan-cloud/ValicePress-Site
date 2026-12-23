/**
 * The parts a product page can turn and take apart: thinned copies of the files we
 * sell, their stills, and what the print guide says about each. Written by
 * `scripts/studio/build-studio-models.mjs`; nothing in it is typed by hand.
 */
import models from "@/content/studio-models.json";

/** A filament from a height upwards, in millimetres: [0, "#efe5d0"], [144.4, "#c8973b"]. */
export type StudioBand = [from: number, colour: string];

export interface StudioStill {
  /** The path without `-<width>.webp`. */
  src: string;
  widths: number[];
  /** Height in pixels of the widest cut. */
  height: number;
  /** Where the picture lies in the part's square: left, top, right, bottom, 0 to 1. */
  box: [number, number, number, number];
}

export interface StudioPart {
  id: string;
  name: string;
  /** Printed standing up, or on its back and hung up afterwards. */
  lies: "upright" | "flat";
  /** The turn it is shown with, in radians. */
  turn: number;
  /** "310 g" and "25.2 h", as the print guide has them; null where it counts several pieces together. */
  filament: string | null;
  time: string | null;
  versions: { name: string; bands: StudioBand[] }[];
  mesh: string;
  /** Width, height and depth in millimetres, as it stands on the printer. */
  size: [number, number, number];
  /** Its height in layers of 0.2 mm. */
  layers: number;
  still: StudioStill;
  /** The part itself in its square, the ground under it, and the millimetres along the square's side. */
  stands: { box: [number, number, number, number]; foot: number; mm: number };
}

export interface StudioPieceRow {
  name: string;
  size: string;
  notes: string;
  takes: string;
}

export interface StudioModel {
  /** The first is the one a page opens with. Never a whole set. */
  parts: StudioPart[];
  /** Every piece of the set, from the print guide's table. */
  pieces: StudioPieceRow[];
}

export const STUDIO_MODELS = models as unknown as Record<string, StudioModel | undefined>;

export function stillSources(still: StudioStill) {
  const last = still.widths[still.widths.length - 1];
  return {
    src: `${still.src}-${still.widths[1] ?? last}.webp`,
    srcSet: still.widths.map((w) => `${still.src}-${w}.webp ${w}w`).join(", "),
    width: last,
    height: still.height,
  };
}

const COLOUR_NAME: Record<string, string> = { "#efe5d0": "ivory", "#c8973b": "gold", "#a51c26": "red", "#7f9474": "sage" };

/** "Start in ivory, change to gold at 144.4 mm." What a colour version asks of the printer. */
export function bandsInWords(bands: readonly StudioBand[]): string {
  const [first, ...rest] = bands.map(([mm, colour]) => ({ mm, name: COLOUR_NAME[colour] ?? "another color" }));
  if (rest.length === 0) return `One filament: ${first.name}.`;
  const steps = rest.map((b) => `${b.name} at ${b.mm} mm`);
  return `Start in ${first.name}, change to ${steps.join(", then to ")}.`;
}
