import fs from "node:fs";
import path from "node:path";

import { describe, expect, it } from "vitest";

import { BOOKS } from "../../../scripts/catalog/valice-catalog.mjs";

import { POSTER } from "./library-poster";
import manifest from "./poster-manifest.json";

/**
 * The poster is a photograph of the live tower (`scripts/library/capture-poster.mjs`).
 * These hold it to two things a photograph can get wrong after the fact:
 *  - its files are the size the page says they are (the page reserves the box
 *    from `POSTER`, and the browser picks a framing by it);
 *  - it shows no book the store does not sell. It may lag the catalogue — a new
 *    arrival not on it yet — but a book taken off the site must not stay on the
 *    picture of its shelves.
 */

/** Width and height from a WebP file's header (VP8, VP8L or VP8X), without decoding it. */
function webpSize(file: string): { width: number; height: number } {
  const b = fs.readFileSync(file);
  if (b.toString("ascii", 0, 4) !== "RIFF" || b.toString("ascii", 8, 12) !== "WEBP") throw new Error(`${file} is not a WebP`);
  const chunk = b.toString("ascii", 12, 16);
  if (chunk === "VP8X") return { width: 1 + b.readUIntLE(24, 3), height: 1 + b.readUIntLE(27, 3) };
  if (chunk === "VP8 ") return { width: b.readUInt16LE(26) & 0x3fff, height: b.readUInt16LE(28) & 0x3fff };
  if (chunk === "VP8L") {
    const bits = b.readUInt32LE(21);
    return { width: 1 + (bits & 0x3fff), height: 1 + ((bits >> 14) & 0x3fff) };
  }
  throw new Error(`${file}: unknown WebP chunk ${chunk}`);
}

const published = new Set(
  (BOOKS as unknown as Array<{ slug: string; websiteStatus: string }>).filter((b) => b.websiteStatus === "published").map((b) => b.slug),
);

describe("the library's poster", () => {
  it.each(["wide", "tall"] as const)("%s: the file exists, is a WebP of the size the page declares, and is light enough to show at once", (name) => {
    const f = POSTER[name];
    const file = path.join(process.cwd(), "public", f.src);
    expect(fs.existsSync(file), f.src).toBe(true);
    expect(webpSize(file)).toEqual({ width: f.width, height: f.height });
    // It is the first thing the page paints: on a 1.6 Mbps phone link every 100 kB is half a second.
    expect(fs.statSync(file).size, `${f.src} bytes`).toBeLessThan(260 * 1024);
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
