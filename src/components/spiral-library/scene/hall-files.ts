/** Fetches the hall: its shape, the light worked out for it, and the pictures of stone and glass. */
import { LinearFilter, LinearMipmapLinearFilter, NoColorSpace, RepeatWrapping, Texture } from "three";

import { type Piece, type PieceName, readHall } from "./hall-mesh";

export interface HallFiles {
  pieces: Record<PieceName, Piece>;
  /** The light on the nave's right side, where the sun comes in, on its left side, and in the round hall. */
  right: Texture;
  left: Texture;
  hall: Texture;
  stone: Texture;
  floor: Texture;
  glass: Texture;
}

/** A hash of the shape and of the pictures that belong to it: `scripts/library/set-hall.mjs` writes it. */
const HALL = "27728ea5";
export const HALL_MODEL = `/models/library/hall-${HALL}.bin`;
export const HALL_PICTURES = `/images/library/hall-${HALL}`;

async function picture(name: string, { tiled = false, anisotropy = 1 } = {}): Promise<Texture> {
  const image = new Image();
  image.decoding = "async";
  image.src = `${HALL_PICTURES}/${name}.webp`;
  await image.decode();
  const t = new Texture(image);
  // Places in these pictures count from the top; and the shaders know what the numbers in them mean.
  t.flipY = false;
  t.colorSpace = NoColorSpace;
  t.minFilter = LinearMipmapLinearFilter;
  t.magFilter = LinearFilter;
  if (tiled) t.wrapS = t.wrapT = RepeatWrapping;
  t.anisotropy = anisotropy;
  t.needsUpdate = true;
  return t;
}

/** `fine`: the light at 2048 px instead of 1024. */
export async function loadHall({ fine, anisotropy }: { fine: boolean; anisotropy: number }, signal: AbortSignal): Promise<HallFiles> {
  const size = fine ? "" : "-1024";
  const [pieces, right, left, hall, stone, floor, glass] = await Promise.all([
    readHall(HALL_MODEL, signal),
    picture(`light-right${size}`),
    picture(`light-left${size}`),
    picture(`light-hall${size}`),
    picture("stone", { tiled: true, anisotropy }),
    picture("floor", { tiled: true, anisotropy }),
    picture("glass", { anisotropy }),
  ]);
  return { pieces, right, left, hall, stone, floor, glass };
}

export function releaseHall(files: HallFiles) {
  for (const t of [files.right, files.left, files.hall, files.stone, files.floor, files.glass]) t.dispose();
}
