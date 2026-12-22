import { readdirSync } from "node:fs";
import path from "node:path";

import { describe, expect, it } from "vitest";

import { COVER_COPIES, coverCopySrc } from "./cover-copies";
import staticImageLoader from "./static-image-loader";

const cover = "/images/books/kwaidan.webp";

describe("staticImageLoader", () => {
  it("draws a front cover from the narrowest copy at least as wide as the candidate", () => {
    expect(staticImageLoader({ src: cover, width: 96 })).toBe("/images/books/w128/kwaidan.webp");
    expect(staticImageLoader({ src: cover, width: 128 })).toBe("/images/books/w128/kwaidan.webp");
    expect(staticImageLoader({ src: cover, width: 129 })).toBe("/images/books/w256/kwaidan.webp");
    expect(staticImageLoader({ src: cover, width: 256 })).toBe("/images/books/w256/kwaidan.webp");
    expect(staticImageLoader({ src: cover, width: 384 })).toBe("/images/books/thumb/kwaidan.webp");
  });

  it("sends the cover itself above the widest copy", () => {
    expect(staticImageLoader({ src: cover, width: 640 })).toBe("/images/books/kwaidan.webp?w=640");
    expect(staticImageLoader({ src: cover, width: 3840 })).toBe("/images/books/kwaidan.webp?w=3840");
  });

  it("sends any other local picture as its own file", () => {
    expect(staticImageLoader({ src: "/images/authors/emre-dogan.webp", width: 256 })).toBe(
      "/images/authors/emre-dogan.webp?w=256",
    );
    expect(staticImageLoader({ src: "/images/a.webp?v=2", width: 64 })).toBe("/images/a.webp?v=2&w=64");
  });

  it("leaves a remote picture alone", () => {
    const r2 = "https://pub-0123.r2.dev/covers/kwaidan.webp";
    expect(staticImageLoader({ src: r2, width: 640 })).toBe(r2);
    expect(staticImageLoader({ src: "//cdn.example.com/a.webp", width: 640 })).toBe("//cdn.example.com/a.webp");
  });

  it("never sends a request to the optimiser, whose monthly allowance can run out", () => {
    for (const src of [cover, "/images/homepage/hero-featured-3344.webp", "/images/books/back/kwaidan.webp"]) {
      for (const width of [16, 96, 256, 384, 640, 1080, 3840]) {
        expect(staticImageLoader({ src, width })).not.toContain("/_next/image");
      }
    }
  });

  it("changes the URL with the width, as next/image expects of a loader", () => {
    for (const src of [cover, "/images/homepage/hero-featured-3344.webp"]) {
      expect(staticImageLoader({ src, width: 400 })).not.toBe(src);
    }
  });
});

describe("coverCopySrc", () => {
  it("takes only a front cover, not a copy, a back cover or another folder's picture", () => {
    expect(coverCopySrc("/images/books/thumb/kwaidan.webp", 128)).toBeNull();
    expect(coverCopySrc("/images/books/back/kwaidan.webp", 128)).toBeNull();
    expect(coverCopySrc("/images/bonus/the-sweetest-season-cover.webp", 128)).toBeNull();
    expect(coverCopySrc("/images/books/kwaidan.png", 128)).toBeNull();
  });

  it("has nothing wide enough above the widest copy", () => {
    expect(coverCopySrc(cover, 433)).toBeNull();
  });
});

describe("every front cover has its copies", () => {
  const dir = path.join(process.cwd(), "public", "images", "books");
  const covers = readdirSync(dir).filter((f) => f.endsWith(".webp"));

  it("finds the covers", () => {
    expect(covers.length).toBeGreaterThan(30);
  });

  for (const [width, sub] of COVER_COPIES) {
    it(`${sub}/ holds a ${width} px copy of every cover (node scripts/assets/build-cover-thumbs.mjs --write)`, () => {
      const have = new Set(readdirSync(path.join(dir, sub)));
      expect(covers.filter((f) => !have.has(f))).toEqual([]);
    });
  }
});
