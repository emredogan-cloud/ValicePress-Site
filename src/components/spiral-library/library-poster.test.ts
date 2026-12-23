import fs from "node:fs";
import path from "node:path";

import sharp from "sharp";
import { describe, expect, it } from "vitest";

import { BOOKS } from "../../../scripts/catalog/valice-catalog.mjs";

import { DOOR_VIEW } from "./library-geometry";
import { POSTER, isTall } from "./library-poster";
import manifest from "./poster-manifest.json";

/**
 * The still picture is a photograph of the live scene (`scripts/library/capture-poster.mjs`).
 * These hold it to three things a photograph can get wrong after the fact:
 *  - its files are the size the page says they are (the browser picks a cut by it);
 *  - it is taken through the lens the live scene opens with (`DOOR_VIEW`), or the hand-over jumps;
 *  - it shows no book the store does not sell. It may lag the catalogue, a new
 *    arrival not on it yet, but a book taken off the site must not stay on the
 *    picture of its shelves.
 */

const published = new Set(
  (BOOKS as unknown as Array<{ slug: string; websiteStatus: string }>).filter((b) => b.websiteStatus === "published").map((b) => b.slug),
);

describe("the library's still picture", () => {
  it.each(["wide", "tall"] as const)("%s: every cut exists at the size the page declares, light enough to show at once", async (name) => {
    const f = POSTER[name];
    const ratio = f.height / f.width;
    const read = async (file: string) => {
      const at = path.join(process.cwd(), "public", file);
      expect(fs.existsSync(at), file).toBe(true);
      const { width, height, format } = await sharp(at).metadata();
      expect(Math.abs(height - width * ratio), `${file} is ${width} × ${height}`).toBeLessThanOrEqual(1);
      return { width, format, bytes: fs.statSync(at).size };
    };
    for (const w of f.widths) {
      const cut = await read(`${f.src}-${w}.avif`);
      expect(cut).toMatchObject({ width: w, format: "heif" });
      // It is the first thing the page paints: on a 1.6 Mbps phone link every 100 kB is half a second.
      expect(cut.bytes, `${f.src}-${w}.avif`).toBeLessThan((w <= 960 ? 48 : 110) * 1024);
    }
    expect(f.widths.at(-1)).toBe(f.width);
    expect(await read(`${f.src}.webp`)).toMatchObject({ format: "webp" });
  });

  it("has its middle on the card a shared link shows", async () => {
    const card = await sharp(path.join(process.cwd(), "public/images/library/share.jpg")).metadata();
    expect([card.width, card.height, card.format]).toEqual([1200, 630, "jpeg"]);
  });

  it("is taken through the lens the live scene opens with", () => {
    for (const name of ["wide", "tall"] as const) {
      expect(POSTER[name].width / POSTER[name].height).toBeCloseTo(DOOR_VIEW[name].aspect, 6);
      expect(isTall(POSTER[name].width, POSTER[name].height)).toBe(name === "tall");
    }
  });

  it("records what it shows: the top shelves, each with books", () => {
    expect(manifest.shelves.length).toBeGreaterThan(0);
    for (const shelf of manifest.shelves) {
      expect(shelf.name, shelf.slug).not.toBe("");
      expect(shelf.books.length, shelf.slug).toBeGreaterThan(0);
    }
    expect(Number.isNaN(Date.parse(manifest.capturedAt))).toBe(false);
  });

  it("shows no book the store does not sell", () => {
    for (const shelf of manifest.shelves) {
      for (const slug of shelf.books) expect(published.has(slug), `${slug} (on the poster's ${shelf.name} shelf)`).toBe(true);
    }
  });
});
