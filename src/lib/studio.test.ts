/**
 * The committed /studio data (`src/content/studio.json`) and the files it
 * names in public/.
 *
 * The builder (`scripts/studio/build-studio-data.mjs`) refuses to write data
 * that breaks these rules, but it runs on the studio's machine; these run on
 * every commit, so a hand edit of the JSON is held to the same standard.
 */
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";

import { describe, expect, it } from "vitest";

import { URL_FORMAT, validateStudioData, webpSize } from "../../scripts/studio/studio-records.mjs";
import { STUDIO, bundleMembers, studioLinkText, studioProducts } from "./studio";

const PUBLIC = join(process.cwd(), "public");
const MAX_LOOP_BYTES = 400 * 1024;
const MAX_STUDIO_MEDIA_BYTES = 25 * 1024 * 1024;

function sizeOf(publicPath: string) {
  return webpSize(readFileSync(join(PUBLIC, publicPath)));
}

function bytesUnder(dir: string): number {
  let total = 0;
  for (const name of readdirSync(dir)) {
    const full = join(dir, name);
    const st = statSync(full);
    total += st.isDirectory() ? bytesUnder(full) : st.size;
  }
  return total;
}

describe("src/content/studio.json", () => {
  it("passes the builder's own validation (links, pictures, wording)", () => {
    expect(validateStudioData(STUDIO)).toEqual([]);
  });

  it("lists designs, art and printed goods", () => {
    expect(studioProducts("designs").length).toBeGreaterThan(0);
    expect(studioProducts("art").length).toBeGreaterThan(0);
    expect(studioProducts("printed").length).toBeGreaterThan(0);
  });

  it("links every button to its own listing: well-formed, and never the same listing under two products", () => {
    const seen = new Map<string, string>();
    for (const p of STUDIO.products) {
      for (const l of p.links) {
        expect(l.url, `${p.slug}`).toMatch(URL_FORMAT[l.platform]);
        expect(seen.get(l.url), `${l.url} is under ${seen.get(l.url)} and ${p.slug}`).toBeUndefined();
        seen.set(l.url, p.slug);
      }
    }
    for (const b of STUDIO.bundles) for (const l of b.links) expect(l.url, b.slug).toMatch(URL_FORMAT[l.platform]);
    expect(STUDIO.shops.map((s) => s.url)).toEqual([
      "https://www.etsy.com/shop/ValiceStudio",
      "https://cults3d.com/en/users/Valice/3d-models",
      "https://valicestudio.gumroad.com",
    ]);
  });

  it("names only listed products as bundle members", () => {
    const slugs = new Set(STUDIO.products.map((p) => p.slug));
    for (const b of STUDIO.bundles) {
      for (const l of b.links) {
        expect(l.productSlugs.length, `${b.slug} on ${l.platform}`).toBeGreaterThan(1);
        for (const s of l.productSlugs) expect(slugs.has(s), `${b.slug}: ${s}`).toBe(true);
      }
    }
  });

  it("has every picture in public/ at the size the data records", () => {
    for (const p of STUDIO.products) {
      for (const img of p.images) {
        expect(sizeOf(img.src), img.src).toEqual({ width: img.width, height: img.height });
        expect(sizeOf(img.small)?.width, img.small).toBe(800);
      }
    }
    for (const a of STUDIO.apparel) {
      for (const img of [a.mockup, a.art]) {
        expect(sizeOf(img.src), img.src).toEqual({ width: img.width, height: img.height });
        expect(sizeOf(img.small)?.width, img.small).toBe(600);
      }
    }
    for (const c of STUDIO.capsule.designs) {
      for (const img of [c.back.mockup, c.back.art, c.front.mockup, c.front.art]) {
        expect(sizeOf(img.src), img.src).toEqual({ width: img.width, height: img.height });
        expect(sizeOf(img.small)?.width, img.small).toBe(600);
      }
    }
    for (const c of STUDIO.hero.cutouts) expect(sizeOf(c.src), c.src).toEqual({ width: c.width, height: c.height });
    if (STUDIO.og) expect(statSync(join(PUBLIC, STUDIO.og.src)).size).toBeGreaterThan(0);
  });

  it("keeps every hover loop small, with its poster frame beside it", () => {
    const withLoops = STUDIO.products.filter((p) => p.video);
    expect(withLoops.length).toBeGreaterThan(0);
    for (const p of withLoops) {
      const v = p.video!;
      expect(v.src, p.slug).toMatch(/^\/video\/studio\/[a-z0-9-]+\.mp4$/);
      expect(statSync(join(PUBLIC, v.src)).size, v.src).toBeLessThanOrEqual(MAX_LOOP_BYTES);
      expect(sizeOf(v.poster), v.poster).toEqual({ width: v.width, height: v.height });
    }
  });

  it("adds no more than 25 MB to public/", () => {
    const total = bytesUnder(join(PUBLIC, "images", "studio")) + bytesUnder(join(PUBLIC, "video", "studio"));
    expect(total).toBeLessThanOrEqual(MAX_STUDIO_MEDIA_BYTES);
  });

  it("carries no price and no structured offer", () => {
    const raw = JSON.stringify(STUDIO);
    expect(raw).not.toMatch(/"(?:price|priceCurrency|offers?)"\s*:/i);
    expect(raw).not.toMatch(/[$€£]\s?\d/);
  });

  it("is dated by when the records were read", () => {
    expect(STUDIO.recordsCheckedOn).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  });

  it("shows the apparel designs as not on Amazon yet: labelled pictures, no link, no ASIN", () => {
    expect(STUDIO.apparel.length).toBeGreaterThan(0);
    const slugs = new Set<string>();
    for (const a of STUDIO.apparel) {
      expect(slugs.has(a.slug), a.slug).toBe(false);
      slugs.add(a.slug);
      expect(a.mockup.kind, a.slug).toBe("digital-mockup");
      expect(a.art.kind, a.slug).toBe("artwork");
      expect(a.colours.length, a.slug).toBeGreaterThan(0);
      expect(a, a.slug).not.toHaveProperty("links");
    }
    expect(JSON.stringify(STUDIO.apparel)).not.toMatch(/amazon\.com|\bB0[0-9A-Z]{8}\b/);
  });
});

describe("studioLinkText", () => {
  it("names the platform, and what is sold when it is not the file", () => {
    expect(studioLinkText({ platform: "etsy", kind: "digital" }, "designs")).toBe("Etsy");
    expect(studioLinkText({ platform: "etsy", kind: "printed" }, "designs")).toBe("Printed piece on Etsy");
    expect(studioLinkText({ platform: "etsy", kind: "printed", label: "Tote bag" }, "printed")).toBe("Tote bag on Etsy");
    expect(studioLinkText({ platform: "cults3d", kind: "digital" })).toBe("Cults3D");
  });
});

describe("bundleMembers", () => {
  it("separates what a bundle holds everywhere from what one platform adds", () => {
    expect(
      bundleMembers({
        slug: "b",
        name: "B",
        summary: "",
        links: [
          { platform: "gumroad", url: "https://valicestudio.gumroad.com/l/b", productSlugs: ["a", "b"] },
          { platform: "cults3d", url: "https://cults3d.com/en/bundles/b", productSlugs: ["a", "b", "c"] },
        ],
      }),
    ).toEqual({ shared: ["a", "b"], extra: [{ platform: "cults3d", slugs: ["c"] }] });
  });
});
