/**
 * mesh.mjs — from an STL we sell to the small mesh a product page turns.
 *
 * What a page gets is a thinned copy: a fraction of the file's triangles, positions
 * rounded to 16 bits, and never every part of a set. The files themselves stay in
 * the shops.
 *
 * Steps: read the STL, weld it, thin it (meshoptimizer), split the long edges so
 * that shading has points to live on, work out how much sky each point sees
 * (ambient occlusion, by casting rays), put it in a good order and pack it.
 *
 * THE PACKED FILE is gzip. Unpacked, little-endian:
 *   u32 points, u32 corners, f32 min[3], f32 max[3]     millimetres, Y up, on the ground
 *   per axis: the low bytes, then the high bytes, of each point's step from the one before
 *   the sky each point sees, 0 to 255, as steps
 *   per corner: low bytes, then high bytes, of (newest point so far - this point)
 * `src/components/studio/layers/layer-mesh.ts` reads it back.
 */
import { gzipSync } from "node:zlib";

import { MeshoptEncoder, MeshoptSimplifier } from "meshoptimizer";

/**
 * Binary STL → welded { p: Float32Array (x, y, z), i: Uint32Array }, Y up, centred,
 * standing on y = 0; with `asIs` where the file has it.
 */
export function readStl(buffer, asIs = false) {
  const count = buffer.readUInt32LE(80);
  if (buffer.length !== 84 + count * 50) throw new Error("not a binary STL");
  const seen = new Map();
  const p = [];
  const i = new Uint32Array(count * 3);
  let n = 0;
  for (let t = 0; t < count; t++) {
    const corner = [];
    for (let c = 0; c < 3; c++) {
      const o = 84 + t * 50 + 12 + c * 12;
      const x = buffer.readFloatLE(o);
      const y = buffer.readFloatLE(o + 4);
      const z = buffer.readFloatLE(o + 8);
      const key = `${Math.round(x * 2000)},${Math.round(y * 2000)},${Math.round(z * 2000)}`;
      let at = seen.get(key);
      if (at === undefined) {
        at = p.length / 3;
        seen.set(key, at);
        p.push(x, z, -y);
      }
      corner.push(at);
    }
    if (corner[0] !== corner[1] && corner[1] !== corner[2] && corner[2] !== corner[0]) {
      i.set(corner, n);
      n += 3;
    }
  }
  const points = new Float32Array(p);
  if (asIs) return { p: points, i: i.slice(0, n) };
  const [lo, hi] = box(points);
  const move = [-(lo[0] + hi[0]) / 2, -lo[1], -(lo[2] + hi[2]) / 2];
  for (let k = 0; k < points.length; k++) points[k] += move[k % 3];
  return { p: points, i: i.slice(0, n) };
}

export function box(p) {
  const lo = [Infinity, Infinity, Infinity];
  const hi = [-Infinity, -Infinity, -Infinity];
  for (let k = 0; k < p.length; k++) {
    const a = k % 3;
    if (p[k] < lo[a]) lo[a] = p[k];
    if (p[k] > hi[a]) hi[a] = p[k];
  }
  return [lo, hi];
}

/** Only the points that are used, in the order they are first used. */
function compact({ p, i }) {
  const to = new Map();
  const q = [];
  const j = new Uint32Array(i.length);
  for (let k = 0; k < i.length; k++) {
    let at = to.get(i[k]);
    if (at === undefined) {
      at = q.length / 3;
      to.set(i[k], at);
      q.push(p[i[k] * 3], p[i[k] * 3 + 1], p[i[k] * 3 + 2]);
    }
    j[k] = at;
  }
  return { p: new Float32Array(q), i: j };
}

export async function thin(mesh, triangles) {
  await MeshoptSimplifier.ready;
  if (mesh.i.length <= triangles * 3) return { ...compact(mesh), error: 0 };
  const [i, error] = MeshoptSimplifier.simplify(mesh.i, mesh.p, 3, triangles * 3, 0.02, ["Prune"]);
  return { ...compact({ p: mesh.p, i }), error };
}

/** Halves every edge longer than `most` mm, both triangles at once, until none is left or `limit` triangles are reached. */
export function splitLong({ p, i }, most, limit) {
  const q = Array.from(p);
  let tri = [];
  for (let k = 0; k < i.length; k += 3) tri.push([i[k], i[k + 1], i[k + 2]]);
  const length = (a, b) => Math.hypot(q[a * 3] - q[b * 3], q[a * 3 + 1] - q[b * 3 + 1], q[a * 3 + 2] - q[b * 3 + 2]);
  for (let round = 0; round < 8; round++) {
    const middle = new Map();
    const name = (a, b) => (a < b ? `${a},${b}` : `${b},${a}`);
    // Each triangle offers its longest edge; an edge that is anyone's longest is halved for both its triangles.
    for (const t of tri) {
      const e = [0, 1, 2].map((c) => [length(t[c], t[(c + 1) % 3]), t[c], t[(c + 1) % 3]]).sort((x, y) => y[0] - x[0])[0];
      if (e[0] > most && !middle.has(name(e[1], e[2]))) middle.set(name(e[1], e[2]), -1);
    }
    if (!middle.size || tri.length + middle.size * 2 > limit) break;
    const mid = (a, b) => {
      const n = name(a, b);
      if (!middle.has(n)) return -1;
      let m = middle.get(n);
      if (m < 0) {
        m = q.length / 3;
        q.push((q[a * 3] + q[b * 3]) / 2, (q[a * 3 + 1] + q[b * 3 + 1]) / 2, (q[a * 3 + 2] + q[b * 3 + 2]) / 2);
        middle.set(n, m);
      }
      return m;
    };
    const next = [];
    const cut = (t) => {
      for (let c = 0; c < 3; c++) {
        const [a, b, d] = [t[c], t[(c + 1) % 3], t[(c + 2) % 3]];
        const m = mid(a, b);
        if (m >= 0) {
          cut([a, m, d]);
          cut([m, b, d]);
          return;
        }
      }
      next.push(t);
    };
    for (const t of tri) cut(t);
    tri = next;
  }
  return { p: new Float32Array(q), i: new Uint32Array(tri.flat()) };
}

/** Boxes in boxes over the triangles, for casting rays. */
function tree({ p, i }) {
  const n = i.length / 3;
  const order = Uint32Array.from({ length: n }, (_, k) => k);
  const centre = new Float32Array(n * 3);
  for (let t = 0; t < n; t++) for (let a = 0; a < 3; a++) centre[t * 3 + a] = (p[i[t * 3] * 3 + a] + p[i[t * 3 + 1] * 3 + a] + p[i[t * 3 + 2] * 3 + a]) / 3;
  const nodes = [];
  const build = (from, to) => {
    const lo = [Infinity, Infinity, Infinity];
    const hi = [-Infinity, -Infinity, -Infinity];
    for (let k = from; k < to; k++)
      for (let c = 0; c < 3; c++)
        for (let a = 0; a < 3; a++) {
          const v = p[i[order[k] * 3 + c] * 3 + a];
          if (v < lo[a]) lo[a] = v;
          if (v > hi[a]) hi[a] = v;
        }
    const at = nodes.length;
    nodes.push({ lo, hi, from, to, left: -1, right: -1 });
    if (to - from > 6) {
      const size = [hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2]];
      const a = size.indexOf(Math.max(...size));
      const part = Array.from(order.subarray(from, to)).sort((x, y) => centre[x * 3 + a] - centre[y * 3 + a]);
      order.set(part, from);
      const half = (from + to) >> 1;
      nodes[at].left = build(from, half);
      nodes[at].right = build(half, to);
    }
    return at;
  };
  build(0, n);
  const flat = new Float32Array(nodes.length * 6);
  const link = new Int32Array(nodes.length * 4);
  nodes.forEach((x, k) => {
    flat.set([...x.lo, ...x.hi], k * 6);
    link.set([x.from, x.to, x.left, x.right], k * 4);
  });
  const stack = new Int32Array(128);
  /** How far a ray goes before it meets something, or `far`. */
  return (ox, oy, oz, dx, dy, dz, far) => {
    let best = far;
    let top = 0;
    stack[top++] = 0;
    const ix = 1 / dx;
    const iy = 1 / dy;
    const iz = 1 / dz;
    while (top) {
      const k = stack[--top];
      const b = k * 6;
      const x0 = (flat[b] - ox) * ix;
      const x1 = (flat[b + 3] - ox) * ix;
      const y0 = (flat[b + 1] - oy) * iy;
      const y1 = (flat[b + 4] - oy) * iy;
      const z0 = (flat[b + 2] - oz) * iz;
      const z1 = (flat[b + 5] - oz) * iz;
      const near = Math.max(Math.min(x0, x1), Math.min(y0, y1), Math.min(z0, z1), 0);
      const end = Math.min(Math.max(x0, x1), Math.max(y0, y1), Math.max(z0, z1), best);
      if (near > end) continue;
      const l = k * 4;
      if (link[l + 2] >= 0) {
        stack[top++] = link[l + 2];
        stack[top++] = link[l + 3];
        continue;
      }
      for (let m = link[l]; m < link[l + 1]; m++) {
        const t = order[m] * 3;
        const a = i[t] * 3;
        const bb = i[t + 1] * 3;
        const c = i[t + 2] * 3;
        const e1x = p[bb] - p[a];
        const e1y = p[bb + 1] - p[a + 1];
        const e1z = p[bb + 2] - p[a + 2];
        const e2x = p[c] - p[a];
        const e2y = p[c + 1] - p[a + 1];
        const e2z = p[c + 2] - p[a + 2];
        const px = dy * e2z - dz * e2y;
        const py = dz * e2x - dx * e2z;
        const pz = dx * e2y - dy * e2x;
        const det = e1x * px + e1y * py + e1z * pz;
        if (det > -1e-9 && det < 1e-9) continue;
        const inv = 1 / det;
        const sx = ox - p[a];
        const sy = oy - p[a + 1];
        const sz = oz - p[a + 2];
        const u = (sx * px + sy * py + sz * pz) * inv;
        if (u < 0 || u > 1) continue;
        const qx = sy * e1z - sz * e1y;
        const qy = sz * e1x - sx * e1z;
        const qz = sx * e1y - sy * e1x;
        const v = (dx * qx + dy * qy + dz * qz) * inv;
        if (v < 0 || u + v > 1) continue;
        const d = (e2x * qx + e2y * qy + e2z * qz) * inv;
        if (d > 1e-4 && d < best) best = d;
      }
    }
    return best;
  };
}

/**
 * For each point, the share of the sky it sees: 1 in the open, less in a groove. The ground
 * counts as half a wall. How far a ray looks goes by `size`, the mesh's own unless given (mm).
 */
export function skySeen(mesh, rays = 80, size = 0) {
  const { p, i } = mesh;
  const count = p.length / 3;
  const normal = new Float32Array(p.length);
  for (let t = 0; t < i.length; t += 3) {
    const [a, b, c] = [i[t] * 3, i[t + 1] * 3, i[t + 2] * 3];
    const u = [p[b] - p[a], p[b + 1] - p[a + 1], p[b + 2] - p[a + 2]];
    const v = [p[c] - p[a], p[c + 1] - p[a + 1], p[c + 2] - p[a + 2]];
    const n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
    for (const at of [a, b, c]) for (let k = 0; k < 3; k++) normal[at + k] += n[k];
  }
  const [lo, hi] = box(p);
  size ||= Math.hypot(hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2]);
  const far = size * 0.22;
  const cast = tree(mesh);
  const seen = new Float32Array(count);
  const golden = Math.PI * (3 - Math.sqrt(5));
  for (let k = 0; k < count; k++) {
    const l = Math.hypot(normal[k * 3], normal[k * 3 + 1], normal[k * 3 + 2]) || 1;
    const [nx, ny, nz] = [normal[k * 3] / l, normal[k * 3 + 1] / l, normal[k * 3 + 2] / l];
    const [tx, ty, tz] = Math.abs(nx) > 0.8 ? [0, 1, 0] : [1, 0, 0];
    let bx = ny * tz - nz * ty;
    let by = nz * tx - nx * tz;
    let bz = nx * ty - ny * tx;
    const bl = Math.hypot(bx, by, bz);
    bx /= bl;
    by /= bl;
    bz /= bl;
    const cx = by * nz - bz * ny;
    const cy = bz * nx - bx * nz;
    const cz = bx * ny - by * nx;
    const lift = size * 0.0012;
    const [ox, oy, oz] = [p[k * 3] + nx * lift, p[k * 3 + 1] + ny * lift, p[k * 3 + 2] + nz * lift];
    let open = 0;
    const spin = (k * 0.7548776662) % 1;
    for (let r = 0; r < rays; r++) {
      const s = Math.sqrt((r + 0.5) / rays);
      const h = Math.sqrt(1 - s * s);
      const f = r * golden + spin * 6.283185;
      const [q, w] = [Math.cos(f) * s, Math.sin(f) * s];
      const dx = bx * q + cx * w + nx * h || 1e-9;
      const dy = by * q + cy * w + ny * h || 1e-9;
      const dz = bz * q + cz * w + nz * h || 1e-9;
      const d = cast(ox, oy, oz, dx, dy, dz, far);
      let light = d >= far ? 1 : Math.pow(d / far, 0.8);
      if (d >= far && dy < 0) light = 0.55 + 0.45 * Math.min(1, -oy / dy / (size * 0.35));
      open += light;
    }
    seen[k] = open / rays;
  }
  return seen;
}

/** Best order for the packer, then the packed bytes. */
export async function pack({ p, i }, seen) {
  await MeshoptEncoder.ready;
  const index = new Uint32Array(i);
  const [remap, count] = MeshoptEncoder.reorderMesh(index, true, true);
  const q = new Float32Array(count * 3);
  const s = new Float32Array(count);
  for (let k = 0; k < remap.length; k++) {
    if (remap[k] === 0xffffffff) continue;
    q.set(p.subarray(k * 3, k * 3 + 3), remap[k] * 3);
    s[remap[k]] = seen[k];
  }
  if (count > 65535) throw new Error(`${count} points: more than the format holds`);
  const [lo, hi] = box(q);
  const out = Buffer.alloc(32 + count * 7 + index.length * 2);
  out.writeUInt32LE(count, 0);
  out.writeUInt32LE(index.length, 4);
  [...lo, ...hi].forEach((v, k) => out.writeFloatLE(v, 8 + k * 4));
  let o = 32;
  const zig = (d) => ((d << 1) ^ (d >> 31)) & 0xffff;
  for (let a = 0; a < 3; a++) {
    let last = 0;
    const span = hi[a] - lo[a] || 1;
    for (let k = 0; k < count; k++) {
      // 14 bits: a step of 0.013 mm on a 210 mm vase.
      const v = Math.round(((q[k * 3 + a] - lo[a]) / span) * 16383);
      const z = zig(v - last);
      last = v;
      out[o + k] = z & 255;
      out[o + count + k] = z >> 8;
    }
    o += count * 2;
  }
  let last = 0;
  for (let k = 0; k < count; k++) {
    const v = Math.round(Math.min(1, s[k]) * 63) * 4;
    out[o + k] = (v - last) & 255;
    last = v;
  }
  o += count;
  let newest = 0;
  for (let k = 0; k < index.length; k++) {
    const d = newest - index[k];
    out[o + k] = d & 255;
    out[o + index.length + k] = d >> 8;
    if (d === 0) newest++;
  }
  return { bytes: gzipSync(out, { level: 9 }), points: count, triangles: index.length / 3, lo, hi };
}
