/**
 * goods.mjs — the printed goods for the shelves of /studio: posters on the wall, loose
 * sheets, a journal and a mug, built here at their true size and dressed in the print
 * files we sell. On the page they are called what they are, digital mockups.
 *
 * Millimetres, Y up, towards us +Z; the wall is z = 0 here and `setPieces` moves it to
 * the back of the ledge. A piece is { name, mesh: { p, i }, colour, silk?, picture?, uv? }.
 */
import { readdirSync } from "node:fs";
import { join } from "node:path";

import sharp from "sharp";


const ART = "tasarimlar/VP011_2b_poster_serisi/cikti";
const A5 = [148, 210];
const PAPER = "#efe3cf";

/** Quads as [a, b, c, d], seen from outside counter-clockwise. */
function quads(list) {
  const p = [];
  const i = [];
  for (const q of list) {
    const n = p.length / 3;
    for (const v of q) p.push(...v);
    i.push(n, n + 1, n + 2, n, n + 2, n + 3);
  }
  return { p: new Float32Array(p), i: new Uint32Array(i) };
}

function slab(x0, x1, y0, y1, z0, z1) {
  const v = (x, y, z) => [x ? x1 : x0, y ? y1 : y0, z ? z1 : z0];
  return quads([
    [v(0, 0, 1), v(1, 0, 1), v(1, 1, 1), v(0, 1, 1)],
    [v(1, 0, 0), v(0, 0, 0), v(0, 1, 0), v(1, 1, 0)],
    [v(0, 0, 0), v(0, 0, 1), v(0, 1, 1), v(0, 1, 0)],
    [v(1, 0, 1), v(1, 0, 0), v(1, 1, 0), v(1, 1, 1)],
    [v(0, 1, 1), v(1, 1, 1), v(1, 1, 0), v(0, 1, 0)],
    [v(0, 0, 0), v(1, 0, 0), v(1, 0, 1), v(0, 0, 1)],
  ]);
}

function moved({ p, i }, { x = 0, y = 0, z = 0, lean = 0, turn = 0, tilt = 0 }) {
  const [a, b, c] = [lean, turn, tilt].map((d) => (d * Math.PI) / 180);
  const out = new Float32Array(p.length);
  for (let k = 0; k < p.length; k += 3) {
    let [u, v, w] = [p[k], p[k + 1], p[k + 2]];
    [u, v] = [u * Math.cos(c) - v * Math.sin(c), u * Math.sin(c) + v * Math.cos(c)];
    [v, w] = [v * Math.cos(a) + w * Math.sin(a), w * Math.cos(a) - v * Math.sin(a)];
    [u, w] = [u * Math.cos(b) + w * Math.sin(b), w * Math.cos(b) - u * Math.sin(b)];
    out.set([u + x, v + y, w + z], k);
  }
  return { p: out, i };
}

const jpeg = async (image) => `data:image/jpeg;base64,${(await image.flatten({ background: PAPER }).jpeg({ quality: 92 }).toBuffer()).toString("base64")}`;
/** The A2 print file of one of the four designs. */
const print = (root, name) => jpeg(sharp(join(root, ART, "baski/A2", `Valice_CathedralBotanicals_${name}_A2_420x594mm.png`), { limitInputPixels: false }).resize({ width: 900 }));
/** Where on a picture of w × h, held at x0, y0, a point lies. */
const flat = (x0, y0, w, h) => (x, y) => [(x - x0) / w, (y - y0) / h];

/** 11 × 14 inches, the smallest size the posters come in. */
const POSTER = [279.4, 355.6];
/** The print file for that size. */
const poster = (root, name) => {
  const folder = join(root, ART, "baski/11x14");
  const file = readdirSync(folder).find((f) => f.includes(`_${name}_`) && f.endsWith(".png"));
  if (!file) throw new Error(`${name}: no 11 × 14 in print file`);
  return jpeg(sharp(join(folder, file), { limitInputPixels: false }).resize({ width: 1500 }));
};

/** A round bar from left to right, its ends closed. */
function bar(length, r) {
  const n = 20;
  const at = (x, k) => [x, Math.sin((k / n) * 2 * Math.PI) * r, Math.cos((k / n) * 2 * Math.PI) * r];
  const list = [];
  for (let k = 0; k < n; k++) {
    list.push([at(-length / 2, k), at(length / 2, k), at(length / 2, k + 1), at(-length / 2, k + 1)]);
    list.push([at(length / 2, k), at(length / 2, k + 1), [length / 2, 0, 0], [length / 2, 0, 0]].reverse(), [at(-length / 2, k), at(-length / 2, k + 1), [-length / 2, 0, 0], [-length / 2, 0, 0]]);
  }
  return quads(list);
}

/** A poster at its true size between two walnut rods, the upper one on two brass pegs. */
async function hung(root, name, { x = 0, at = 16 } = {}) {
  const [w, h] = POSTER;
  const y = at + h / 2;
  const n = 24;
  // Paper keeps a little of its roll.
  const off = (v) => 8 + 5 * Math.sin((v / h + 0.5) * Math.PI);
  const paper = Array.from({ length: n }, (_, k) => {
    const [a, b] = [-h / 2 + (k * h) / n, -h / 2 + ((k + 1) * h) / n];
    return [[-w / 2, a, off(a)], [w / 2, a, off(a)], [w / 2, b, off(b)], [-w / 2, b, off(b)]];
  });
  const pegs = [-0.36, 0.36].map((s) => ({ name: "peg", mesh: moved(bar(17, 3.4), { x: x + s * w, y: y + h / 2 + 7.6, z: 8.5, turn: 90 }), colour: "#c8973b", silk: 0.8 }));
  return [
    { name: "print", flat: true, mesh: moved(quads(paper), { x, y }), colour: PAPER, picture: await poster(root, name), uv: flat(x - w / 2, y - h / 2, w, h) },
    ...[-1, 1].map((s) => ({ name: "rod", mesh: moved(bar(w + 10, 5.6), { x, y: y + (s * h) / 2, z: 9 }), colour: "#7a5030" })),
    ...pegs,
  ];
}

/** A hardcover, 146 × 206 mm, standing a little turned. */
async function journal(root, { x, turn }) {
  const cover = await jpeg(sharp(join(root, ART, "printify_defter/Valice_RoseWindow_journal_4065x2850.png")).extract({ left: 2100, top: 60, width: 1905, height: 2730 }).resize({ width: 900 }));
  const place = (mesh) => moved(mesh, { x, z: 56, turn });
  const [w, h, t] = [146, 206, 15];
  // The picture is laid on before the book is moved: its points are asked for in the book's own frame.
  const front = slab(-w / 2, w / 2, 0, h, t / 2 - 2.5, t / 2);
  return [
    { name: "cover", mesh: front, colour: PAPER, picture: cover, uv: flat(-w / 2, 0, w, h), then: place },
    { name: "back", mesh: place(slab(-w / 2, w / 2, 0, h, -t / 2, -t / 2 + 2.5)), colour: PAPER },
    { name: "spine", mesh: place(slab(-w / 2, -w / 2 + 2.5, 0, h, -t / 2, t / 2)), colour: PAPER },
    { name: "pages", mesh: place(slab(-w / 2 + 2.5, w / 2 - 3.5, 3.5, h - 3.5, -t / 2 + 2.5, t / 2 - 2.5)), colour: "#f7f2e6" },
  ];
}

/** The four print files on paper, one before the other, leaning on the wall. */
async function sheets(root) {
  const [w, h] = A5;
  const out = [];
  for (const [k, name] of ["04_CrownVase", "03_CathedralLibrary", "02_RoseWindow", "01_LilyArch"].entries()) {
    const tilt = 2.4 - k * 1.6;
    out.push({
      name,
      mesh: slab(-w / 2, w / 2, 0, h, -0.4, 0.4),
      colour: PAPER,
      picture: await print(root, name),
      uv: flat(-w / 2, 0, w, h),
      then: (mesh) => moved(mesh, { x: 42 - k * 28, y: Math.abs(tilt) * 1.3 - 0.4, z: 30 + k * 11, lean: 8 + k * 0.6, turn: 4 - k * 3, tilt }),
    });
  }
  return out;
}

/** 11 oz: 82 mm across, 95 mm high, our monogram once round the front. */
async function mug(root) {
  const [r, h, n] = [41, 95, 288];
  const round = (profile) => {
    const list = [];
    const at = ([q, y], k) => [Math.sin((k / n) * 2 * Math.PI) * q, y, Math.cos((k / n) * 2 * Math.PI) * q];
    for (let j = 0; j < profile.length - 1; j++) for (let k = 0; k < n; k++) list.push([at(profile[j], k), at(profile[j], k + 1), at(profile[j + 1], k + 1), at(profile[j + 1], k)]);
    return quads(list);
  };
  const handle = [];
  const path = (a) => [r - 3 + Math.cos(a) * 29, 49 + Math.sin(a) * 28];
  const ring = (a) => {
    const [x, y] = path(a);
    return Array.from({ length: 20 }, (_, k) => {
      const b = (k / 20) * 2 * Math.PI;
      const out = Math.cos(b) * 5.2;
      return [x + Math.cos(a) * out, y + Math.sin(a) * out, Math.sin(b) * 7.4];
    });
  };
  for (let k = 0; k < 40; k++) {
    const [one, two] = [ring(-1.42 + k * 0.071), ring(-1.42 + (k + 1) * 0.071)];
    for (let j = 0; j < 20; j++) handle.push([one[j], two[j], two[(j + 1) % 20], one[(j + 1) % 20]]);
  }
  const [wide, tall, mm] = [2 * Math.PI * r, h - 6, 8];
  const logo = await sharp(join(root, "marka/logo/png/valice_studio_logo_seffaf_1200.png")).trim().resize({ height: Math.round(66 * mm) }).toBuffer();
  const wrap = sharp({ create: { width: Math.round(wide * mm), height: tall * mm, channels: 3, background: "#f6f4ee" } }).composite([{ input: logo }]);
  const turn = (mesh) => moved(mesh, { turn: -16, z: 130 });
  return [
    { name: "side", mesh: round([[r, 4], [r, h - 2]]), colour: "#f6f4ee", picture: `data:image/jpeg;base64,${(await wrap.jpeg({ quality: 94 }).toBuffer()).toString("base64")}`, uv: (x, y, z) => [0.5 + Math.atan2(x, z) / (2 * Math.PI), (y - 4) / tall], then: turn },
    { name: "lip", mesh: turn(round([[r, h - 2], [r - 0.8, h - 0.4], [r - 2.4, h], [r - 3.6, h - 0.8], [r - 4, h - 3], [r - 4, 8], [r - 8, 5], [0, 5]])), colour: "#f6f4ee" },
    { name: "foot", mesh: turn(round([[r - 5, 0], [r - 2, 0], [r, 4]])), colour: "#f6f4ee" },
    { name: "handle", mesh: turn(quads(handle)), colour: "#f6f4ee" },
  ];
}

/** What stands or hangs for each printed product. */
export const GOODS = {
  "lily-arch": (root) => hung(root, "01_LilyArch"),
  "rose-window": async (root) => [...(await hung(root, "02_RoseWindow", { x: -112 })), ...(await journal(root, { x: 118, turn: -26 }))],
  "cathedral-library": (root) => hung(root, "03_CathedralLibrary"),
  "crown-vase": (root) => hung(root, "04_CrownVase"),
  "cathedral-botanicals": sheets,
  "monogram-mug": mug,
};
