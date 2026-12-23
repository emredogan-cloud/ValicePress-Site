/**
 * How the studio's things are arranged and announced, and the files their pictures and 3D
 * views are made of. The builders under scripts/studio write those files on the studio's
 * machine; what they left in the repository is checked here on every commit.
 */
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";

import { describe, expect, it } from "vitest";

import { webpSize } from "../../scripts/studio/studio-records.mjs";
import { META_DESCRIPTION_MAX } from "./meta-text";
import { STUDIO } from "./studio";
import { STUDIO_MODELS } from "./studio-models";
import { STUDIO_ROOMS, studioPage, studioRoomOf, studioUnplaced } from "./studio-rooms";
import { STUDIO_SETS } from "./studio-sets";
import { SHIRT_CLOTH, SHIRT_LOOKS, SHIRT_MESH } from "./studio-shirts";

const PUBLIC = join(process.cwd(), "public");
const file = (path: string) => readFileSync(join(PUBLIC, path));
const PICTURES = join(PUBLIC, "images", "studio");

describe("the rooms", () => {
  const placed = STUDIO_ROOMS.flatMap((r) => r.shelves.flat());

  it("give every product one place, and hold nothing that is not a product", () => {
    expect(studioUnplaced(), "without a shelf").toEqual([]);
    expect([...placed].sort()).toEqual(STUDIO.products.map((p) => p.slug).sort());
  });

  it("put a product that has no shelf yet at the end of the wall, with a page of its own", () => {
    const fresh = { ...STUDIO.products[0], slug: "brand-new", name: "Brand New", tagline: "A new thing." };
    expect(studioUnplaced([...STUDIO.products, fresh])).toEqual(["brand-new"]);
    expect(studioRoomOf("brand-new")).toBeUndefined();
    expect(studioPage(fresh)).toMatchObject({ title: "Brand New", description: "A new thing." });
  });

  it("have shelves that fit a window: 1000 mm across, less its margins and the room's words", () => {
    for (const room of STUDIO_ROOMS) {
      room.shelves.forEach((shelf, k) => {
        const things = shelf.reduce((sum, slug) => sum + STUDIO_SETS[slug]!.to - STUDIO_SETS[slug]!.from, 0) + 24 * (shelf.length - 1);
        expect(things + (k === 0 ? 224 : 0), `${room.key}: ${shelf.join(", ")}`).toBeLessThanOrEqual(915);
      });
    }
  });

  it("use every name of the page once, the ones of the old page included", () => {
    const names = [
      ...STUDIO_ROOMS.flatMap((r) => [r.key, ...(r.formerly ?? [])]),
      ...placed,
      ...["bundles", "shirts", "capsule", "apparel"],
      ...STUDIO.bundles.map((b) => b.slug),
      ...STUDIO.apparel.map((d) => d.slug),
      ...STUDIO.capsule.designs.map((d) => d.slug),
    ];
    expect(names.filter((n, k) => names.indexOf(n) !== k)).toEqual([]);
    expect(names).toEqual(expect.arrayContaining(["designs", "art", "printed", "bundles", "capsule", "apparel"]));
  });
});

describe("what a product's page says to a search engine", () => {
  const pages = STUDIO.products.map((p) => ({ slug: p.slug, ledOnly: p.ledOnly, ...studioPage(p) }));

  it("has a title that keeps the site's name behind it, and a whole description", () => {
    for (const { slug, title, description, kind } of pages) {
      expect(title.length, `${slug}: ${title}`).toBeLessThanOrEqual(47);
      expect(description.length, slug).toBeLessThanOrEqual(META_DESCRIPTION_MAX);
      expect(description.length, slug).toBeGreaterThan(80);
      expect(kind, slug).not.toMatch(/New from the studio/);
    }
    expect(new Set(pages.map((p) => p.title)).size).toBe(pages.length);
    expect(new Set(pages.map((p) => p.description)).size).toBe(pages.length);
  });

  it("promises nothing the studio does not promise", () => {
    for (const { slug, title, description, kind, ledOnly } of pages) {
      const words = `${title} ${description} ${kind}`;
      expect(words, slug).not.toMatch(/water ?tight|water ?proof|food.?safe|pet.?safe|dishwasher|\bBPA\b|non.?toxic|\btested\b|\bproven\b|[$€£]\s?\d|\bsale\b|\bfree\b/i);
      if (ledOnly) expect(words, `${slug}: LED only`).toMatch(/LED/);
    }
  });
});

describe("the pictures and meshes", () => {
  it("show every product as a whole set, in three widths, inside its own frame", () => {
    for (const { slug } of STUDIO.products) {
      const set = STUDIO_SETS[slug]!;
      expect(set, slug).toBeTruthy();
      expect(set.widths).toHaveLength(3);
      for (const w of set.widths) {
        const size = webpSize(file(`${set.src}-${w}.webp`))!;
        expect(size.width, `${slug} ${w}`).toBe(w);
        expect(size.height / size.width, `${slug} ${w}`).toBeCloseTo(set.height / set.width, 1);
      }
      expect(set.from, slug).toBeGreaterThanOrEqual(0);
      expect(set.to, slug).toBeLessThanOrEqual(set.width);
      expect(set.high, slug).toBeGreaterThan(30);
    }
  });

  it("have one to five parts to turn for every design, and never a whole set of them", () => {
    for (const { slug, group } of STUDIO.products) {
      const model = STUDIO_MODELS[slug];
      expect(Boolean(model), slug).toBe(group === "designs");
      if (!model) continue;
      expect(new Set(model.parts.map((p) => p.id)).size, slug).toBe(model.parts.length);
      for (const part of model.parts) {
        const mesh = file(part.mesh);
        expect(mesh.length, part.mesh).toBeLessThan(160 * 1024);
        expect(part.layers, `${slug} ${part.id}`).toBe(Math.round(part.size[1] / 0.2));
        expect(part.versions.length, `${slug} ${part.id}`).toBeGreaterThan(0);
        for (const { bands } of part.versions) {
          expect(bands[0][0], "the first filament starts at the bed").toBe(0);
          expect([...bands].sort((a, b) => a[0] - b[0]), "from the bed upwards").toEqual(bands);
          expect(bands.at(-1)![0], "no change above the part").toBeLessThan(part.size[1]);
        }
        for (const w of part.still.widths) expect(webpSize(file(`${part.still.src}-${w}.webp`))!.width).toBe(w);
      }
    }
  });

  it("show every shirt on its cloth, the two-sided ones on both sides and in every cloth they are made for", () => {
    expect(file(SHIRT_MESH).length).toBeLessThan(160 * 1024);
    const all = [...STUDIO.capsule.designs.map((d) => ({ ...d, two: true })), ...STUDIO.apparel.map((d) => ({ ...d, two: false }))];
    for (const { slug, colours, two } of all) {
      const look = SHIRT_LOOKS[slug]!;
      expect(look, slug).toBeTruthy();
      expect(colours, slug).toContain(look.cloth);
      expect(Object.keys(look.sides).sort(), slug).toEqual(two ? ["back", "front"] : ["front"]);
      for (const side of Object.values(look.sides)) {
        expect(Object.keys(side.still).sort(), slug).toEqual(two ? [...colours].sort() : [look.cloth]);
        for (const [cloth, path] of Object.entries(side.still)) {
          expect(SHIRT_CLOTH[cloth], cloth).toMatch(/^#[0-9a-f]{6}$/);
          for (const w of look.widths) expect(webpSize(file(`${path}-${w}.webp`))!.width, path).toBe(w);
        }
        if (two) expect(file(side.art!).length, slug).toBeLessThan(220 * 1024);
      }
      if (two) expect(look.inks!.length, slug).toBeGreaterThan(1);
    }
  });

  it("leave no file behind that no page asks for", () => {
    const words = [STUDIO_MODELS, STUDIO_SETS, SHIRT_LOOKS, { SHIRT_MESH }].map((d) => JSON.stringify(d)).join("\n");
    const left = (dir: string): string[] =>
      readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
        if (e.isDirectory()) return left(join(dir, e.name));
        const path = join(dir, e.name).slice(PUBLIC.length);
        // `set-`, `part-` and the shirts' stills are named by their content; the others are the listings' own pictures.
        if (!/-[0-9a-f]{8}(-\d+)?\.(webp|bin)$/.test(path)) return [];
        return words.includes(path.replace(/-\d+\.webp$/, "")) ? [] : [path];
      });
    expect([...left(PICTURES), ...left(join(PUBLIC, "models"))]).toEqual([]);
  });

  it("give every page a picture for its link, 1200 by 630", () => {
    for (const path of ["share.jpg", "shirts/share.jpg", ...STUDIO.products.map((p) => `${p.slug}/share.jpg`)]) {
      expect(existsSync(join(PICTURES, path)), path).toBe(true);
      expect(jpegSize(readFileSync(join(PICTURES, path))), path).toEqual([1200, 630]);
    }
  });
});

/** Width and height from a JPEG's frame header. */
function jpegSize(b: Buffer): [number, number] {
  for (let i = 2; i < b.length; ) {
    const marker = b[i + 1];
    if (marker >= 0xc0 && marker <= 0xc3) return [b.readUInt16BE(i + 7), b.readUInt16BE(i + 5)];
    i += 2 + b.readUInt16BE(i + 2);
  }
  return [0, 0];
}
