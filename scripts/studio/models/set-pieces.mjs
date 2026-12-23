/**
 * set-pieces.mjs — the pieces of one set, placed: reads the scene file of a product
 * (Blender's axes: x right, y away, z up, millimetres, turns in degrees), thins every
 * STL a little, puts each piece where the scene has it and works out how much sky every
 * point sees with all the others standing there.
 */
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";

import { GOODS } from "./goods.mjs";
import { GOLD, INKS } from "./inks.mjs";
import { box, readStl, skySeen, splitLong, thin } from "./mesh.mjs";

/** Glass and water are left away: the picture is of what the printer makes, and of what stands in it. */
const CLEAR = /^(cam_tup|cam_su|glass_tube|tup|su)$/;
const FLAME = /alev/;
/** Half the depth of the ledge: `DEEP` in set-scene.ts, in millimetres. */
const DEEP = 130;

const rad = (d) => (d * Math.PI) / 180;

/** Blender's XYZ turn, on Y-up points that were read as (x, z, -y). */
function place(p, [rx, ry, rz], [tx, ty, tz]) {
  const [cx, sx, cy, sy, cz, sz] = [Math.cos(rad(rx)), Math.sin(rad(rx)), Math.cos(rad(ry)), Math.sin(rad(ry)), Math.cos(rad(rz)), Math.sin(rad(rz))];
  const out = new Float32Array(p.length);
  for (let k = 0; k < p.length; k += 3) {
    let [x, y, z] = [p[k], -p[k + 2], p[k + 1]];
    [y, z] = [y * cx - z * sx, y * sx + z * cx];
    [x, z] = [x * cy + z * sy, -x * sy + z * cy];
    [x, y] = [x * cz - y * sz, x * sz + y * cz];
    out[k] = x + tx;
    out[k + 1] = z + tz;
    out[k + 2] = -(y + ty);
  }
  return out;
}

const three = (r) => (Array.isArray(r) ? r : [0, 0, r ?? 0]);
const fits = (rule, name) => (rule instanceof RegExp ? rule.test(name) : rule === name);

function open(root, { code, file = "sahneler.json", scene }) {
  const name = readdirSync(join(root, "tasarimlar")).find((d) => d.startsWith(`${code}_`));
  const folder = join(root, "tasarimlar", name, "kaynak");
  const book = JSON.parse(readFileSync(join(folder, file), "utf8"));
  const found = Array.isArray(book.sahneler) ? book.sahneler.find((s) => s.ad === scene) : book.sahneler[scene];
  if (!found) throw new Error(`${code}: no scene ${scene}`);
  return found.yerlesim.map(([piece, at, turn]) => ({ piece, at, turn: three(turn), what: book.parcalar[piece], folder }));
}

/** The pieces of a set of 3D files, where its scene has them. */
async function printed(root, slug, set, budget) {
  let list = open(root, set).filter(({ piece }) => !CLEAR.test(piece) && !(set.without ?? []).some((w) => fits(w, piece)));
  for (const [rule, dx, dy, dz = 0] of set.move ?? []) for (const it of list) if (fits(rule, it.piece)) it.at = [it.at[0] + dx, it.at[1] + dy, it.at[2] + dz];
  for (const more of set.add ?? []) list = list.concat(open(root, more).filter(({ piece }) => fits(more.only, piece)).map((it) => ({ ...it, at: it.at.map((v, k) => v + more.move[k]) })));

  const read = new Map();
  const pieces = [];
  for (const { piece, at, turn, what, folder } of list) {
    if (!what?.stl) throw new Error(`${slug}: ${piece} has no STL`);
    const file = join(folder, what.stl);
    if (!existsSync(file)) throw new Error(`${slug}: no ${file}`);
    if (!read.has(file)) read.set(file, await thin(readStl(readFileSync(file), true), budget));
    const mesh = read.get(file);
    const it = { name: piece, mesh: splitLong({ p: mesh.p, i: mesh.i }, 9, 60000), colour: INKS[what.renk?.toUpperCase()] ?? what.renk, glows: FLAME.test(piece) };
    it.silk = it.colour === GOLD ? 1 : (what.metal ?? 0) >= 0.5 ? 0.75 : 0;
    it.flat = what.duz === true;
    if (what.doku) {
      // A picture lies flat on its piece as the scene file has it: x to the right, y up.
      it.picture = `data:image/jpeg;base64,${readFileSync(join(folder, what.doku)).toString("base64")}`;
      const p = it.mesh.p;
      const [lo, hi] = box(p);
      it.on = Float32Array.from({ length: (p.length / 3) * 2 }, (_, k) => (k % 2 ? (hi[2] - p[(k >> 1) * 3 + 2]) / (hi[2] - lo[2]) : (p[(k >> 1) * 3] - lo[0]) / (hi[0] - lo[0])));
    }
    if ((set.flip ?? []).some((f) => fits(f, piece))) for (let k = 0; k < it.mesh.i.length; k += 3) [it.mesh.i[k + 1], it.mesh.i[k + 2]] = [it.mesh.i[k + 2], it.mesh.i[k + 1]];
    it.mesh.p = place(it.mesh.p, turn, at);
    pieces.push(it);
  }
  return pieces;
}

/** Prints, a journal, a mug: built in goods.mjs. */
async function goods(root, slug) {
  return (await GOODS[slug](root)).map(({ mesh, uv, then, silk = 0, ...it }) => {
    const fine = splitLong({ p: mesh.p, i: mesh.i }, 9, 60000);
    if (uv) it.on = spread(fine.p, uv);
    return { ...it, silk, mesh: then ? then(fine) : fine };
  });
}
const spread = (p, uv) => {
  const on = new Float32Array((p.length / 3) * 2);
  for (let k = 0; k < p.length; k += 3) on.set(uv(p[k], p[k + 1], p[k + 2]), (k / 3) * 2);
  return on;
};

export async function setPieces(root, slug, set, { budget = 22000, rays = 32 } = {}) {
  const pieces = set.goods ? await goods(root, slug) : await printed(root, slug, set, budget);

  // The whole arrangement, turned about its middle, put on the ledge: in its middle, or against the wall.
  const [c, s] = [Math.cos(rad(set.turn ?? 0)), Math.sin(rad(set.turn ?? 0))];
  for (const { mesh } of pieces)
    for (let k = 0; k < mesh.p.length; k += 3) {
      const [x, z] = [mesh.p[k], mesh.p[k + 2]];
      mesh.p[k] = x * c + z * s;
      mesh.p[k + 2] = z * c - x * s;
    }
  const ends = pieces.map((q) => box(q.mesh.p));
  const [lo, hi] = [0, 1].map((e) => [0, 1, 2].map((a) => Math[e ? "max" : "min"](...ends.map((x) => x[e][a]))));
  // Printed goods are built at their height above the ledge, some of them on the wall.
  const by = [-(lo[0] + hi[0]) / 2, set.goods ? 0 : -lo[1], set.goods ? -DEEP : set.hangs ? -DEEP - lo[2] : -(lo[2] + hi[2]) / 2];
  for (const { mesh } of pieces) for (let k = 0; k < mesh.p.length; k++) mesh.p[k] += by[k % 3];
  if (hi[2] + by[2] > DEEP || lo[2] + by[2] < -DEEP - 1) console.warn(`  ! ${slug}: ${Math.round(hi[2] - lo[2])} mm deep, the ledge has ${DEEP * 2}`);

  // One body for the sky, so that the pieces shade each other.
  let [points, corners] = [0, 0];
  for (const { mesh } of pieces) [points, corners] = [points + mesh.p.length, corners + mesh.i.length];
  const whole = { p: new Float32Array(points), i: new Uint32Array(corners) };
  let [a, b] = [0, 0];
  for (const { mesh } of pieces) {
    whole.p.set(mesh.p, a);
    whole.i.set(mesh.i.map((v) => v + a / 3), b);
    [a, b] = [a + mesh.p.length, b + mesh.i.length];
  }
  const sky = skySeen(whole, rays, 230);
  a = 0;
  for (const q of pieces) {
    // A sheet on the wall or a pane is flat: what its points see less of the sky is only noise.
    q.sky = q.flat ? sky.slice(a / 3, (a + q.mesh.p.length) / 3).fill(1) : sky.slice(a / 3, (a + q.mesh.p.length) / 3);
    a += q.mesh.p.length;
  }
  const [low, high] = box(whole.p);
  return { pieces, triangles: corners / 3, size: high.map((v, k) => Math.round(v - low[k])) };
}
