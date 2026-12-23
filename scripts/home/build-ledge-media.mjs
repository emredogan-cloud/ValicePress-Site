/**
 * The home page's ledge: its pictures, at the sizes the site serves.
 *
 *   node scripts/home/build-ledge-media.mjs            maps, cut-outs and posters
 *   node scripts/home/build-ledge-media.mjs --maps     only the maps
 *   node scripts/home/build-ledge-media.mjs --posters  only the posters
 *   node scripts/home/build-ledge-media.mjs --cards    only the cut-outs of "New on the ledge"
 *   node scripts/home/build-ledge-media.mjs --social   only the picture a shared link shows
 *
 * THE MAPS are what the light is worked out from: per room a picture under an even
 * sky (`colour`), the surface's x and y directions side by side in one grey picture
 * (`normal`), the height out of the wall (`height`, square root of 0 to 220 mm), the
 * candle's baked light (`candle`) and the coloured window (`window`). They are
 * rendered in Blender from our own models and drawn in code; the lossless masters
 * and their builders live with the studio's files, outside this repository.
 *
 * THE POSTERS are the scene itself, drawn by the site's own shader in a headless
 * browser. The page shows one before the scene has loaded. `day` and `night` are the
 * wall before any light has come through the window, because that is how the scene
 * begins; the `-lit` pair is for a browser without WebGL, where it never will.
 * `-tall` is the part of the picture a phone shows.
 *
 * THE SOCIAL PICTURE is the lit day poster with the three lines set over it, 1200 x 630.
 */
import { build } from "esbuild";
import { mkdir, readFile } from "node:fs/promises";
import path from "node:path";
import { chromium } from "playwright";
import sharp from "sharp";

const ROOT = path.resolve(import.meta.dirname, "../..");
const MASTERS = process.env.LEDGE_MASTERS ?? "/home/emre/Downloads/3B-SALES/danisma/site_onerisi_2026-12-22/kaynak";
const OUT = path.join(ROOT, "public/images/home/ledge");
const only = process.argv.slice(2);
const wants = (part) => only.length === 0 || only.includes(`--${part}`);

/** Room on the site → name of its master files. */
const ROOMS = { books: "kitap", objects: "nesne", shirts: "tisort" };

sharp.concurrency(2);
await mkdir(OUT, { recursive: true });
const report = [];
async function save(name, image) {
  const { size } = await image.toFile(path.resolve(OUT, name));
  report.push(`${path.basename(name).padEnd(28)} ${String(Math.round(size / 1024)).padStart(4)} KB`);
}

const master = (kind, room) => path.join(MASTERS, "usta", `${kind}_${ROOMS[room]}.png`);
const grey = (file, w, h) => sharp(file).resize(w, h).greyscale().toColourspace("b-w").raw().toBuffer();

/** The normal's x and y as two grey tiles: a colour picture would lose half their detail to chroma subsampling. */
async function normals(room, w, h) {
  const [x, y] = await Promise.all([grey(master("nx", room), w, h), grey(master("ny", room), w, h)]);
  const both = Buffer.alloc(w * 2 * h);
  for (let row = 0; row < h; row++) {
    x.copy(both, row * w * 2, row * w, (row + 1) * w);
    y.copy(both, row * w * 2 + w, row * w, (row + 1) * w);
  }
  return sharp(both, { raw: { width: w * 2, height: h, channels: 1 } });
}

if (wants("maps")) {
  for (const room of Object.keys(ROOMS)) {
    await save(`${room}-colour.webp`, sharp(master("renk", room)).webp({ quality: 80, effort: 6 }));
    await save(`${room}-colour-s.webp`, sharp(master("renk", room)).resize(1200).webp({ quality: 76, effort: 6 }));
    await save(`${room}-normal.webp`, (await normals(room, 1600, 1000)).webp({ quality: 70, effort: 6 }));
    await save(`${room}-normal-s.webp`, (await normals(room, 880, 550)).webp({ quality: 70, effort: 6 }));
    await save(`${room}-height.webp`, sharp(master("yuk", room)).resize(1600, 1000).greyscale().webp({ quality: 94, effort: 6 }));
    if (room !== "shirts") await save(`${room}-candle.webp`, sharp(master("mum", room)).webp({ quality: 80, effort: 6 }));
    const glass = path.join(MASTERS, "ham", `pencere_${ROOMS[room]}.png`);
    await save(`${room}-window.webp`, sharp(glass).webp({ quality: 80, effort: 6 }));
    await save(`${room}-window-s.webp`, sharp(glass).resize(640, 640).webp({ quality: 78, effort: 6 }));
  }
}

if (wants("cards")) {
  const CARDS = path.join(ROOT, "public/images/home/new");
  await mkdir(CARDS, { recursive: true });
  for (const [name, file] of Object.entries({ "gallery-frames": "cerceve", kwaidan: "kwaidan", "crown-collection": "tac", "crowned-rose": "gul" })) {
    const cut = path.join(MASTERS, "../gorsel", `u_${file}.webp`);
    for (const width of [400, 720]) await save(path.join(CARDS, `${name}-${width}.webp`), sharp(cut).resize(width).webp({ quality: 82, alphaQuality: 90, effort: 6 }));
  }
}

if (wants("posters")) {
  // The site's own scene, bundled for one blank page.
  const bundle = await build({
    stdin: {
      contents: `import { createScene } from "./ledge-scene"; import { roomPictures } from "./ledge-rooms"; window.ledge = { createScene, roomPictures };`,
      resolveDir: path.join(ROOT, "src/components/home/ledge"),
      loader: "ts",
    },
    bundle: true,
    write: false,
    format: "iife",
  });
  const browser = await chromium.launch({
    channel: "chromium",
    args: ["--enable-gpu", "--ignore-gpu-blocklist", "--use-angle=gl-egl", "--enable-unsafe-swiftshader"],
  });
  try {
    const page = await browser.newPage({ viewport: { width: 1800, height: 1125 }, deviceScaleFactor: 1 });
    page.on("pageerror", (e) => console.error(String(e)));
    await page.route("http://ledge.localhost/**", async (route) => {
      const { pathname } = new URL(route.request().url());
      if (pathname === "/") return route.fulfill({ contentType: "text/html", body: `<body style="margin:0"><canvas style="width:1800px;height:1125px;display:block"></canvas>` });
      return route.fulfill({ path: path.join(ROOT, "public", pathname) });
    });
    await page.goto("http://ledge.localhost/");
    await page.addScriptTag({ content: bundle.outputFiles[0].text });
    for (const [light, hour] of [["day", 10.4], ["night", 20.6]]) {
      for (const lit of [false, true]) {
        const data = await page.evaluate(
          async ({ hour, lit }) => {
            const old = document.querySelector("canvas");
            const canvas = old.cloneNode();
            old.replaceWith(canvas);
            const scene = await window.ledge.createScene({
              canvas, pictures: window.ledge.roomPictures(false), room: "objects", hour, still: true, shaded: !lit,
              isNight: (h) => h > 18.35, onGround: () => {}, onLost: () => {},
            });
            await scene.rest();
            const url = canvas.toDataURL("image/png");
            scene.destroy();
            return url;
          },
          { hour, lit },
        );
        const png = Buffer.from(data.slice(data.indexOf(",") + 1), "base64");
        const name = `${light}${lit ? "-lit" : ""}`;
        await save(`${name}.webp`, sharp(png).webp({ quality: light === "night" ? 86 : 76, effort: 6 }));
        // A phone shows at most 72% of the width, anchored at 92%: 25.76% to 97.76%.
        await save(`${name}-tall.webp`, sharp(png).extract({ left: 464, top: 0, width: 1296, height: 1125 }).resize(1080).webp({ quality: light === "night" ? 84 : 72, effort: 6 }));
      }
    }
  } finally {
    await browser.close();
  }
}

if (wants("social")) {
  const file = async (f, type) => `data:${type};base64,${(await readFile(f)).toString("base64")}`;
  const wall = await file(path.join(OUT, "day-lit.webp"), "image/webp");
  const mark = await file(path.join(ROOT, "public/images/brand/valice-press-mark-256.webp"), "image/webp");
  const face = await file(path.join(MASTERS, "yazi", "Texturina.woff2"), "font/woff2");
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage({ viewport: { width: 1200, height: 630 } });
    await page.setContent(`<style>
      @font-face { font-family: T; src: url(${face}); font-weight: 100 900 }
      body { margin: 0; width: 1200px; height: 630px; background: url(${wall}) 100% 72% / cover; color: rgb(24 34 31); font-family: T; font-optical-sizing: auto }
      header { position: absolute; left: 60px; top: 44px; display: flex; align-items: center; gap: 16px; font-size: 40px; font-weight: 600 }
      header img { width: 64px; height: 64px; border-radius: 4px 4px 14px 4px }
      p { position: absolute; left: 60px; top: 226px; margin: 0; font-size: 64px; line-height: 1.16; letter-spacing: -0.022em; font-weight: 540 }
    </style><header><img src="${mark}">Valice</header><p>Books to read<br>Objects to print<br>Shirts to wear</p>`);
    await page.evaluate(() => document.fonts.ready);
    const png = await page.screenshot({ type: "png" });
    await save(path.join(ROOT, "public/images/brand/valice-social.jpg"), sharp(png).jpeg({ quality: 86, mozjpeg: true }));
  } finally {
    await browser.close();
  }
}

console.log(report.join("\n"));
