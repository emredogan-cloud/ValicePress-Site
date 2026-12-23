/**
 * Reads the shirt made by `scripts/studio/models/shirt.mjs` (the format is described
 * there). Points come out in units of 100 mm, Y up, the shoulder at y = 0.
 */
export interface ShirtMesh {
  points: Float32Array;
  /** Each point's place in the flat pattern, in inches: x to the right, y down from the shoulder. */
  pattern: Float32Array;
  /** The share of the sky each point sees, 0 to 1. */
  sky: Float32Array;
  corners: Uint32Array;
  /** How many of the corners, from the first, belong to the front. */
  front: number;
}

const MM = 0.01;

export async function readShirt(url: string): Promise<ShirtMesh> {
  const answer = await fetch(url);
  if (!answer.ok || !answer.body) throw new Error(`${url}: ${answer.status}`);
  return unpackShirt(await new Response(answer.body.pipeThrough(new DecompressionStream("gzip"))).arrayBuffer());
}

export function unpackShirt(bytes: ArrayBuffer): ShirtMesh {
  const [count, corners, front] = new Uint32Array(bytes, 0, 3);
  const ends = new Float32Array(bytes, 16, 10);
  const b = new Uint8Array(bytes);
  let o = 56;
  const axis = (into: Float32Array, at: number, wide: number, lo: number, hi: number, most: number) => {
    for (let k = 0, step = 0; k < count; k++) {
      const z = b[o + k] | (b[o + count + k] << 8);
      step += (z >>> 1) ^ -(z & 1);
      into[k * wide + at] = lo + ((hi - lo) * step) / most;
    }
    o += count * 2;
  };
  const points = new Float32Array(count * 3);
  for (let a = 0; a < 3; a++) axis(points, a, 3, ends[a] * MM, ends[a + 3] * MM, 16383);
  const pattern = new Float32Array(count * 2);
  for (let a = 0; a < 2; a++) axis(pattern, a, 2, ends[6 + a], ends[8 + a], 8191);
  const sky = new Float32Array(count);
  for (let k = 0, at = 0; k < count; k++) {
    at = (at + b[o + k]) & 255;
    sky[k] = at / 252;
  }
  o += count;
  const index = new Uint32Array(corners);
  for (let k = 0, newest = 0; k < corners; k++) {
    const back = b[o + k] | (b[o + corners + k] << 8);
    index[k] = newest - back;
    if (back === 0) newest++;
  }
  return { points, pattern, sky, corners: index, front };
}

export interface ShirtSides {
  position: Float32Array;
  normal: Float32Array;
  /** Per point: its place in the pattern and its side, 0 the front, 1 the back. */
  pattern: Float32Array;
  sky: Float32Array;
  corners: Uint32Array;
}

/** Front and back as points of their own, so a drawing ends at the seam; the bend runs on over it. */
export function sided({ points, pattern, sky, corners, front }: ShirtMesh): ShirtSides {
  const bend = new Float32Array(points.length);
  for (let t = 0; t < corners.length; t += 3) {
    const [a, b, c] = [corners[t] * 3, corners[t + 1] * 3, corners[t + 2] * 3];
    const [ux, uy, uz] = [points[b] - points[a], points[b + 1] - points[a + 1], points[b + 2] - points[a + 2]];
    const [vx, vy, vz] = [points[c] - points[a], points[c + 1] - points[a + 1], points[c + 2] - points[a + 2]];
    const n = [uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx];
    for (const at of [a, b, c]) for (let k = 0; k < 3; k++) bend[at + k] += n[k];
  }
  const count = sky.length;
  const to = [new Int32Array(count).fill(-1), new Int32Array(count).fill(-1)];
  const from: number[] = [];
  const index = new Uint32Array(corners.length);
  for (let k = 0; k < corners.length; k++) {
    const side = k < front ? 0 : 1;
    if (to[side][corners[k]] < 0) to[side][corners[k]] = from.push(corners[k] * 2 + side) - 1;
    index[k] = to[side][corners[k]];
  }
  const out: ShirtSides = {
    position: new Float32Array(from.length * 3),
    normal: new Float32Array(from.length * 3),
    pattern: new Float32Array(from.length * 3),
    sky: new Float32Array(from.length),
    corners: index,
  };
  from.forEach((both, k) => {
    const at = both >> 1;
    const l = Math.hypot(bend[at * 3], bend[at * 3 + 1], bend[at * 3 + 2]) || 1;
    for (let a = 0; a < 3; a++) {
      out.position[k * 3 + a] = points[at * 3 + a];
      out.normal[k * 3 + a] = bend[at * 3 + a] / l;
    }
    out.pattern.set([pattern[at * 2], pattern[at * 2 + 1], both & 1], k * 3);
    out.sky[k] = sky[at];
  });
  return out;
}
