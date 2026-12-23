/**
 * shirt.mjs — the one shirt every drawing of /shirts is shown on.
 *
 * It is our own model: the pattern of an adult M, sewn along its seams and dropped on a
 * hanger in Blender's cloth solver (`Amazon-Merch-on-Demand/tisort-3b` in the records
 * folder). Every point still knows its place in the flat pattern, so a drawing lies on
 * the cloth where Amazon prints it, at its true size, folds and all.
 *
 * THE PACKED FILE is gzip. Unpacked, little-endian:
 *   u32 points, corners, corners of the front, 0
 *   f32 min[3], max[3]     millimetres, Y up, the shoulder at y = 0, the hook's axis at x = z = 0
 *   f32 min[2], max[2]     the pattern, in inches, y down
 *   per axis (x, y, z, pattern x, pattern y): low bytes, then high bytes, of each point's step
 *   the sky each point sees, 0 to 252, as steps
 *   per corner: low bytes, then high bytes, of (newest point so far - this point)
 * The front's triangles come first; the points along a seam belong to both sides.
 * `src/components/shirts/shirt-mesh.ts` reads it back.
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { gzipSync } from "node:zlib";

import { skySeen } from "./mesh.mjs";

export const shirtFolder = (root) => join(root, "Amazon-Merch-on-Demand/tisort-3b/cikti");

/** Rays leave each point its own small error, and on one-coloured cloth that shows as mottling: neighbours share it out. */
function evened(sky, i, rounds) {
  let now = sky;
  for (let r = 0; r < rounds; r++) {
    const sum = new Float32Array(sky.length);
    const met = new Float32Array(sky.length);
    for (let t = 0; t < i.length; t += 3)
      for (let c = 0; c < 3; c++) {
        const [a, b] = [i[t + c], i[t + ((c + 1) % 3)]];
        sum[a] += now[b];
        sum[b] += now[a];
        met[a]++;
        met[b]++;
      }
    now = now.map((v, k) => v * 0.4 + (sum[k] / met[k]) * 0.6);
  }
  return now;
}

export function packShirt(root, rays = 160) {
  const folder = shirtFolder(root);
  const { nokta: count, ucgen: faces, on_ucgen: front } = JSON.parse(readFileSync(join(folder, "tisort.json"), "utf8"));
  const raw = readFileSync(join(folder, "tisort.bin"));
  const bytes = raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.length);
  const p = new Float32Array(bytes, 0, count * 3);
  const flat = new Float32Array(bytes, count * 12, count * 2);
  const i = new Uint32Array(bytes, count * 20, faces * 3);
  // `skySeen` has a ground at y = 0; the shirt hangs well above it.
  const sky = evened(skySeen({ p: p.map((v, k) => (k % 3 === 1 ? v + 2400 : v)), i }, rays, 520), i, 4);

  // Points in the order the triangles meet them: small steps, small file.
  const to = new Int32Array(count).fill(-1);
  const from = [];
  for (const k of i) if (to[k] < 0) to[k] = from.push(k) - 1;
  const n = from.length;
  const axes = [0, 1, 2].map((a) => [Float32Array.from(from, (k) => p[k * 3 + a]), 14]).concat([0, 1].map((a) => [Float32Array.from(from, (k) => flat[k * 2 + a]), 13]));
  const ends = axes.map(([v]) => [v.reduce((x, y) => Math.min(x, y), Infinity), v.reduce((x, y) => Math.max(x, y), -Infinity)]);

  const out = Buffer.alloc(56 + n * 11 + i.length * 2);
  [n, i.length, front * 3, 0].forEach((v, k) => out.writeUInt32LE(v, k * 4));
  [...ends.slice(0, 3).map((e) => e[0]), ...ends.slice(0, 3).map((e) => e[1]), ...ends.slice(3).map((e) => e[0]), ...ends.slice(3).map((e) => e[1])].forEach((v, k) => out.writeFloatLE(v, 16 + k * 4));
  let o = 56;
  const zig = (d) => ((d << 1) ^ (d >> 31)) & 0xffff;
  axes.forEach(([v, bits], a) => {
    const [lo, hi] = ends[a];
    let last = 0;
    for (let k = 0; k < n; k++) {
      const s = Math.round(((v[k] - lo) / (hi - lo)) * (2 ** bits - 1));
      const z = zig(s - last);
      last = s;
      out[o + k] = z & 255;
      out[o + n + k] = z >> 8;
    }
    o += n * 2;
  });
  for (let k = 0, last = 0; k < n; k++) {
    const s = Math.round(sky[from[k]] * 252);
    out[o + k] = (s - last) & 255;
    last = s;
  }
  o += n;
  for (let k = 0, newest = 0; k < i.length; k++) {
    const back = newest - to[i[k]];
    out[o + k] = back & 255;
    out[o + i.length + k] = back >> 8;
    if (back === 0) newest++;
  }
  return { bytes: gzipSync(out, { level: 9 }), points: n, faces };
}
