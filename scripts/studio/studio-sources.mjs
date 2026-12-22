/**
 * studio-sources.mjs — where the studio's records and source pictures live on
 * the machine that keeps them. Shared by build-studio-data.mjs and
 * build-studio-media.mjs; nothing here runs in the site or in CI.
 *
 * The records folder is the studio's working folder (default
 * ~/Downloads/3B-SALES), overridable with `--records <dir>` or the
 * STUDIO_RECORDS_DIR environment variable.
 */
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { homedir } from "node:os";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

export const REPO_ROOT = fileURLToPath(new URL("../..", import.meta.url));
export const PUBLIC_DIR = join(REPO_ROOT, "public");
export const DATA_PATH = join(REPO_ROOT, "src", "content", "studio.json");

/** The value after a flag (`--records <dir>`), or undefined. */
export function argValue(argv, flag) {
  const i = argv.indexOf(flag);
  return i >= 0 ? argv[i + 1] : undefined;
}

export function recordsRoot(argv) {
  return resolve(argValue(argv, "--records") ?? process.env.STUDIO_RECORDS_DIR ?? join(homedir(), "Downloads", "3B-SALES"));
}

/** The product folder whose name starts with the code: tasarimlar/VP016_… */
export function productFolder(root, code) {
  const dir = join(root, "tasarimlar");
  const name = existsSync(dir) ? readdirSync(dir).find((n) => n.startsWith(`${code}_`)) : undefined;
  if (!name) throw new Error(`no folder for ${code} under ${dir}`);
  return join(dir, name);
}

function readText(path) {
  if (!existsSync(path)) throw new Error(`record not found: ${path}`);
  return readFileSync(path, "utf8");
}

/** Every record the manifest refers to, by the names it uses. */
export function readRecords(root) {
  const vp002 = productFolder(root, "VP002");
  const records = {
    log: readText(join(root, ".yukleme", "YAYIN_KAYDI.txt")),
    collection: readText(join(vp002, "ilan", "KOLEKSIYON_ILAN_METINLERI.md")),
    classic: readText(join(vp002, "ilan", "ILAN_METINLERI.md")),
    toteCommon: readText(join(root, ".yukleme", "metin", "printify", "VP011_tote_ortak.txt")),
    totes: JSON.parse(readText(join(root, ".yukleme", "metin", "printify", "VP011_tote_metinler.json"))),
    journal: JSON.parse(readText(join(root, ".yukleme", "metin", "printify", "VP011_defter_RoseWindow.json"))).aciklama ?? "",
  };
  const seo = JSON.parse(readText(join(root, ".yukleme", "seo", "etsy_seo.json")));
  return { records, seo };
}

/** The source file of one manifest picture. */
export function imageSource(root, product, image) {
  const { folder, sub } = product.media;
  if (folder === "pod") {
    return image.tote
      ? join(productFolder(root, "VP011"), "ilan", "gorseller", "tote", image.file)
      : join(root, ".yukleme", "pod_video", image.file);
  }
  return join(productFolder(root, folder), "ilan", ...(sub ? [sub] : []), image.file);
}

/** The turntable frames a product's loop is cut from. */
export function loopFramesDir(root, loopCode) {
  return join(root, ".video_tmp", "kareler", loopCode);
}

/** The transparent cut-out render of a design. */
export function cutoutSource(root, code) {
  return join(productFolder(root, code), "ilan", "gorseller", "site_seffaf_1600.png");
}

/**
 * The web package of the Amazon Merch collection (Gothic Forms, Vol. 1):
 * `merch.json` and, beside it, `<slug>.webp` (the flat art) and
 * `<slug>-mockup.webp` (the art on a drawn shirt), both 1200 × 1440.
 */
export function merchExportDir(root) {
  return join(root, "Amazon-Merch-on-Demand", "gothic-forms-vol1", "site-export");
}

/** The collection's designs, in design order. */
export function readMerch(root) {
  return JSON.parse(readText(join(merchExportDir(root), "merch.json")));
}

/** The source file of one apparel picture ("art" or "mockup"). */
export function apparelSource(root, design, name) {
  return join(merchExportDir(root), name === "art" ? design.art : design.mockup);
}

/**
 * The web package of the two-sided capsule (Capsule I): `merch-capsule.json`
 * and, for each side, the art on a drawn shirt and the flat art, 1200 × 1440.
 */
export function capsuleExportDir(root) {
  return join(root, "Amazon-Merch-on-Demand", "kapsul-1", "site-export");
}

/** The capsule: its name, how it was made and its designs, in design order. */
export function readCapsule(root) {
  return JSON.parse(readText(join(capsuleExportDir(root), "merch-capsule.json")));
}

/** The source file of one capsule picture: side "front" or "back", name "mockup" or "art". */
export function capsuleSource(root, design, side, name) {
  return join(capsuleExportDir(root), design.sides[side][name]);
}
