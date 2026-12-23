import { createHash } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import zlib from "node:zlib";

import sharp from "sharp";
import { describe, expect, it } from "vitest";

import { HALL_MODEL, HALL_PICTURES } from "./hall-files";
import { HALL_FLOOR } from "./hall-look";
import { type Piece, type Run, mirrored, unpackHall } from "./hall-mesh";

const served = (address: string) => path.join(process.cwd(), "public", address);

/** The hall as the site serves it, read by the site's own reader. */
const raw = zlib.gunzipSync(fs.readFileSync(served(HALL_MODEL)));
const bytes = raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.byteLength) as ArrayBuffer;
const hall = unpackHall(bytes);
const pieces = Object.entries(hall);

const point = (p: Piece, k: number) => [...p.points.subarray(k * 3, k * 3 + 3)];
/** Which way a triangle faces, as long as its area is big. */
function facing(p: Piece, corner: number): number[] {
  const [a, b, c] = [0, 1, 2].map((i) => point(p, p.corners[corner + i]));
  const [u, v] = [b.map((x, i) => x - a[i]), c.map((x, i) => x - a[i])];
  return [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
}
const box = (p: Piece, run: Run = { start: 0, count: p.corners.length }) => {
  const at = [...p.corners.subarray(run.start, run.start + run.count)].map((k) => point(p, k));
  return { lo: [0, 1, 2].map((i) => Math.min(...at.map((q) => q[i]))), hi: [0, 1, 2].map((i) => Math.max(...at.map((q) => q[i]))) };
};

describe("the hall's files", () => {
  it("carry one hash of all that is in them, because browsers keep a model for a year", () => {
    const hash = createHash("sha256").update("hall.bin").update(fs.readFileSync(served(HALL_MODEL)));
    for (const f of fs.readdirSync(served(HALL_PICTURES)).sort()) hash.update(f).update(fs.readFileSync(path.join(served(HALL_PICTURES), f)));
    const name = hash.digest("hex").slice(0, 8);
    expect(HALL_MODEL).toBe(`/models/library/hall-${name}.bin`);
    expect(HALL_PICTURES).toBe(`/images/library/hall-${name}`);
  });
});

describe("the hall's shape", () => {
  it("is five pieces whose every corner names a point, in runs that leave none out", () => {
    expect(pieces.map(([name]) => name)).toEqual(["bay", "arch", "side", "shaft", "spire"]);
    for (const [name, p] of pieces) {
      const n = p.points.length / 3;
      expect(p.corners.every((k) => k < n), name).toBe(true);
      expect(new Set(p.corners).size, name).toBe(n);
      const runs = [p.low, p.rest, p.floor, p.panes];
      expect(runs.map((r) => r.start)).toEqual(runs.map((_, i) => runs.slice(0, i).reduce((sum, r) => sum + r.count, 0)));
      expect(runs.reduce((sum, r) => sum + r.count, 0), name).toBe(p.corners.length);
      for (const r of runs) expect(r.count % 3, name).toBe(0);
    }
  });

  it("finds its light and its glass inside their pictures, and knows what it is made of", () => {
    for (const [name, p] of pieces) {
      expect(p.light.every((v) => v >= 0 && v <= 1), name).toBe(true);
      expect(p.glass.every((v) => v >= 0 && v <= 1), name).toBe(true);
      expect(p.kind.every((v) => Number.isInteger(v) && v >= 0 && v <= 6), name).toBe(true);
    }
  });

  it("stands where the scene puts it: the nave's pavement level and one bay long, the windows above it", () => {
    for (const name of ["bay", "arch", "side"] as const) {
      const p = hall[name];
      const floor = box(p, p.floor);
      expect(floor.lo[1], name).toBeCloseTo(HALL_FLOOR, 2);
      expect(floor.hi[1], name).toBeCloseTo(HALL_FLOOR, 2);
      for (let c = p.floor.start; c < p.floor.start + p.floor.count; c += 3) expect(facing(p, c)[1], `${name}: the pavement faces up`).toBeGreaterThan(0);
    }
    const bay = box(hall.bay, hall.bay.floor);
    expect(bay.lo[2]).toBeCloseTo(0, 2);
    expect(bay.hi[2]).toBeCloseTo(7.5, 2);
    expect(box(hall.bay, hall.bay.panes).lo[1]).toBeGreaterThan(0);
    // The spire stands clear on top of the tower's first name band.
    expect(box(hall.spire).lo[1]).toBeGreaterThan(0.8);
  });

  it("turns a mirrored piece's faces with it, so both sides of the nave show the reader their front", () => {
    for (const [name, p] of pieces) {
      const other = mirrored(p);
      for (let c = 0; c < p.corners.length; c += 3 * 37) {
        const [x, y, z] = facing(p, c);
        const [mx, my, mz] = facing(other, c);
        expect(mx, name).toBeCloseTo(-x, 5);
        expect(my, name).toBeCloseTo(y, 5);
        expect(mz, name).toBeCloseTo(z, 5);
      }
    }
  });

  it("refuses a file that is not the hall", () => {
    expect(() => unpackHall(new Uint32Array([3, 0, 0]).buffer)).toThrow(/3 pieces/);
  });
});

describe("the hall's pictures", () => {
  it.each([
    ["light-right", 2048],
    ["light-right-1024", 1024],
    ["light-left", 2048],
    ["light-left-1024", 1024],
    ["light-hall", 2048],
    ["light-hall-1024", 1024],
    ["glass", 1024],
  ])("%s is %i pixels square", async (name, size) => {
    const { width, height } = await sharp(served(`${HALL_PICTURES}/${name}.webp`)).metadata();
    expect([width, height]).toEqual([size, size]);
  });

  it("come to less than a phone's cover pictures do", () => {
    const folder = served(HALL_PICTURES);
    const weigh = (names: string[]) => names.reduce((sum, n) => sum + fs.statSync(path.join(folder, `${n}.webp`)).size, 0);
    expect(weigh(["light-right-1024", "light-left-1024", "light-hall-1024", "stone", "floor", "glass"])).toBeLessThan(200 * 1024);
    expect(weigh(["light-right", "light-left", "light-hall", "stone", "floor", "glass"])).toBeLessThan(300 * 1024);
  });
});
