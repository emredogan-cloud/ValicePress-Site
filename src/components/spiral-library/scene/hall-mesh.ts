/**
 * Reads the hall round the tower: `public/models/library/hall.bin`.
 *
 * The building is made of five pieces, each drawn many times: one side of one bay of the
 * nave, the arch between the nave and the round hall, half of one of the sixteen sides of
 * the round hall above its floor and below it, and half of one of the eight sides of the
 * spire on the tower. Mirrored and repeated they make the whole of it, so the file is
 * 32 KB. They are drawn from numbers by `nef_geo.py` and packed by `nef_paket.py`, in the
 * studio's own folder of sources, together with the light that was worked out for them.
 *
 * The file, gzipped, little-endian:
 *   u32                how many pieces
 *   per piece          u32 points, u32 corners, u32 × 4 corners in each run, f32 × 6 box
 *   per piece          x, y, z, then the place in the picture of the light, u and v: each
 *                      a list of u16 differences, zigzag, low bytes first, then high bytes;
 *                      u8 kind of surface; u8 u and u8 v in the picture of the glass;
 *                      the corners, each as its distance back from the newest point
 *
 * Units are the scene's own (1 = one cover's height), y is up, and the middle of the tower
 * is x = z = 0. A bay of the nave starts at z = 0 and goes away from the tower.
 */

export type PieceName = "bay" | "arch" | "side" | "shaft" | "spire";
const NAMES: readonly PieceName[] = ["bay", "arch", "side", "shaft", "spire"];

/** A stretch of a piece's corners. */
export interface Run {
  start: number;
  count: number;
}

export interface Piece {
  points: Float32Array;
  /** Where each point finds its light, from the top left of the picture. */
  light: Float32Array;
  /** What each point is made of: 0 stone, 1 pavement, 2 and 3 glass, 4 brass, 5 wood, 6 wax. */
  kind: Float32Array;
  /** Where a point of the glass finds its colour. */
  glass: Float32Array;
  corners: Uint32Array;
  /** What is left of a side of the round hall where the nave opens into it: the edge and the rail of the gallery. */
  low: Run;
  rest: Run;
  /** The pavement the reader walks on, which mirrors. */
  floor: Run;
  panes: Run;
}

export async function readHall(url: string, signal?: AbortSignal): Promise<Record<PieceName, Piece>> {
  const answer = await fetch(url, { signal });
  if (!answer.ok || !answer.body) throw new Error(`${url}: ${answer.status}`);
  return unpackHall(await new Response(answer.body.pipeThrough(new DecompressionStream("gzip"))).arrayBuffer());
}

export function unpackHall(bytes: ArrayBuffer): Record<PieceName, Piece> {
  const view = new DataView(bytes);
  const b = new Uint8Array(bytes);
  const count = view.getUint32(0, true);
  if (count !== NAMES.length) throw new Error(`the hall has ${count} pieces, not ${NAMES.length}`);
  const HEAD = 48;
  let o = 4 + count * HEAD;

  const column = (n: number, from: number, step: number, out: Float32Array, stride: number, offset: number) => {
    let at = 0;
    for (let k = 0; k < n; k++) {
      const z = b[o + k] | (b[o + n + k] << 8);
      at = (at + ((z >>> 1) ^ -(z & 1))) & 0xffff;
      out[k * stride + offset] = from + at * step;
    }
    o += n * 2;
  };

  const pieces = NAMES.map((name, i): [PieceName, Piece] => {
    const h = 4 + i * HEAD;
    const n = view.getUint32(h, true);
    const m = view.getUint32(h + 4, true);
    const box = Array.from({ length: 6 }, (_, k) => view.getFloat32(h + 24 + k * 4, true));
    const runs: Run[] = [];
    for (let k = 0, start = 0; k < 4; k++) {
      const c = view.getUint32(h + 8 + k * 4, true);
      runs.push({ start, count: c });
      start += c;
    }
    const points = new Float32Array(n * 3);
    for (let axis = 0; axis < 3; axis++) column(n, box[axis], (box[axis + 3] - box[axis]) / 65535, points, 3, axis);
    const light = new Float32Array(n * 2);
    for (let axis = 0; axis < 2; axis++) column(n, 0, 1 / 65535, light, 2, axis);
    const kind = Float32Array.from(b.subarray(o, o + n));
    o += n;
    const glass = new Float32Array(n * 2);
    for (let axis = 0; axis < 2; axis++, o += n) for (let k = 0; k < n; k++) glass[k * 2 + axis] = b[o + k] / 255;
    const corners = new Uint32Array(m);
    for (let k = 0, newest = 0; k < m; k++) {
      const back = b[o + k] | (b[o + m + k] << 8);
      corners[k] = newest - back;
      if (back === 0) newest++;
    }
    o += m * 2;
    const [low, rest, floor, panes] = runs;
    return [name, { points, light, kind, glass, corners, low, rest, floor, panes }];
  });
  return Object.fromEntries(pieces) as Record<PieceName, Piece>;
}

/** The same piece on the other side of the nave: left for right, and every triangle turned to face the reader again. */
export function mirrored(piece: Piece): Piece {
  const points = piece.points.slice();
  for (let k = 0; k < points.length; k += 3) points[k] = -points[k];
  const corners = piece.corners.slice();
  for (let k = 0; k < corners.length; k += 3) {
    corners[k + 1] = piece.corners[k + 2];
    corners[k + 2] = piece.corners[k + 1];
  }
  return { ...piece, points, corners };
}
