/**
 * Reads the small meshes made by `scripts/studio/models/mesh.mjs` (the format is
 * described there). Points come out in units of 100 mm, Y up, standing on y = 0.
 */
export interface LayerMesh {
  points: Float32Array;
  /** The share of the sky each point sees, 0 to 1. */
  sky: Float32Array;
  corners: Uint32Array;
  /** Height of the part as it stands on the printer, in units of 100 mm. */
  tall: number;
}

const MM = 0.01;

export async function readMesh(url: string, signal?: AbortSignal): Promise<LayerMesh> {
  const answer = await fetch(url, { signal });
  if (!answer.ok || !answer.body) throw new Error(`${url}: ${answer.status}`);
  const bytes = await new Response(answer.body.pipeThrough(new DecompressionStream("gzip"))).arrayBuffer();
  return unpack(bytes);
}

export function unpack(bytes: ArrayBuffer): LayerMesh {
  const [count, corners] = new Uint32Array(bytes, 0, 2);
  const box = new Float32Array(bytes, 8, 6);
  const b = new Uint8Array(bytes);
  const points = new Float32Array(count * 3);
  let o = 32;
  for (let axis = 0; axis < 3; axis++) {
    const from = box[axis] * MM;
    const step = ((box[axis + 3] - box[axis]) * MM) / 16383;
    let at = 0;
    for (let k = 0; k < count; k++) {
      const z = b[o + k] | (b[o + count + k] << 8);
      at += (z >>> 1) ^ -(z & 1);
      points[k * 3 + axis] = from + at * step;
    }
    o += count * 2;
  }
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
  return { points, sky, corners: index, tall: box[4] * MM };
}

/** What is drawn: every triangle with points of its own, once for each slab it touches. */
export interface SlabMesh {
  position: Float32Array;
  normal: Float32Array;
  /** Per point: the share of the sky it sees, and the number of its slab, from the bottom. */
  held: Float32Array;
}

/**
 * Cuts the part into `slices` equal slabs, from bottom to top. A triangle that crosses
 * a cut comes once in each slab; the shader leaves away what lies outside.
 *
 * The normals are rounded over gentle bends and sharp over anything steeper than
 * `crease` radians: a print has both.
 */
export function slabbed(mesh: LayerMesh, crease: number, slices: number): SlabMesh {
  const { points, sky, corners, tall } = mesh;
  const n = corners.length;
  const faces = n / 3;

  // Each face's direction, as long as the face is large: a large face then counts for more in a rounded corner.
  const face = new Float32Array(n);
  const size = new Float32Array(faces);
  const first = new Uint32Array(sky.length + 1);
  for (let t = 0; t < n; t += 3) {
    const a = corners[t] * 3;
    const b = corners[t + 1] * 3;
    const c = corners[t + 2] * 3;
    const ux = points[b] - points[a];
    const uy = points[b + 1] - points[a + 1];
    const uz = points[b + 2] - points[a + 2];
    const vx = points[c] - points[a];
    const vy = points[c + 1] - points[a + 1];
    const vz = points[c + 2] - points[a + 2];
    const x = uy * vz - uz * vy;
    const y = uz * vx - ux * vz;
    const z = ux * vy - uy * vx;
    face[t] = x;
    face[t + 1] = y;
    face[t + 2] = z;
    size[t / 3] = Math.sqrt(x * x + y * y + z * z) || 1;
  }

  // Which faces meet in a point.
  for (let k = 0; k < n; k++) first[corners[k] + 1]++;
  for (let k = 1; k < first.length; k++) first[k] += first[k - 1];
  const meets = new Uint32Array(n);
  const filled = first.slice();
  for (let k = 0; k < n; k++) meets[filled[corners[k]]++] = (k / 3) | 0;

  const from = new Uint8Array(faces);
  const to = new Uint8Array(faces);
  let drawn = 0;
  for (let t = 0; t < faces; t++) {
    const a = points[corners[t * 3] * 3 + 1];
    const b = points[corners[t * 3 + 1] * 3 + 1];
    const c = points[corners[t * 3 + 2] * 3 + 1];
    from[t] = Math.max(0, Math.floor((Math.min(a, b, c) / tall) * slices - 1e-4));
    to[t] = Math.max(from[t], Math.min(slices - 1, Math.floor((Math.max(a, b, c) / tall) * slices + 1e-4)));
    drawn += to[t] - from[t] + 1;
  }

  const position = new Float32Array(drawn * 9);
  const normal = new Float32Array(drawn * 9);
  const held = new Float32Array(drawn * 6);
  const bend = Math.cos(crease);
  let o = 0;
  for (let t = 0; t < faces; t++) {
    const start = o;
    for (let c = 0; c < 3; c++, o++) {
      const v = corners[t * 3 + c];
      let x = 0;
      let y = 0;
      let z = 0;
      for (let k = first[v]; k < first[v + 1]; k++) {
        const u = meets[k];
        const same = face[t * 3] * face[u * 3] + face[t * 3 + 1] * face[u * 3 + 1] + face[t * 3 + 2] * face[u * 3 + 2];
        if (same < bend * size[t] * size[u]) continue;
        x += face[u * 3];
        y += face[u * 3 + 1];
        z += face[u * 3 + 2];
      }
      const l = Math.sqrt(x * x + y * y + z * z) || 1;
      position[o * 3] = points[v * 3];
      position[o * 3 + 1] = points[v * 3 + 1];
      position[o * 3 + 2] = points[v * 3 + 2];
      normal[o * 3] = x / l;
      normal[o * 3 + 1] = y / l;
      normal[o * 3 + 2] = z / l;
      held[o * 2] = sky[v];
      held[o * 2 + 1] = from[t];
    }
    for (let s = from[t] + 1; s <= to[t]; s++, o += 3) {
      position.copyWithin(o * 3, start * 3, start * 3 + 9);
      normal.copyWithin(o * 3, start * 3, start * 3 + 9);
      held.copyWithin(o * 2, start * 2, start * 2 + 6);
      held[o * 2 + 1] = held[o * 2 + 3] = held[o * 2 + 5] = s;
    }
  }
  return { position, normal, held };
}
