import { describe, expect, it } from "vitest";

import type { BookLeaf } from "@/lib/open-book";

import { poseAt, readAt, stopsOf, STRIPS } from "./page-turn";

const leaf = (page: number): BookLeaf => ({ page, small: "", full: "" });
const spreads = [[null, leaf(7)], [leaf(8), leaf(9)], [leaf(10), null]] as const;
/** Two spreads: the front board, one leaf, the back board. */
const LEAVES = 3;

describe("poseAt", () => {
  it("is closed on its front at 0, open between, and closed on its back at the last stop", () => {
    expect(poseAt(0, LEAVES)).toMatchObject({ open: 0, shift: -0.5 });
    expect(poseAt(1, LEAVES)).toMatchObject({ open: 1, shift: 0 });
    expect(poseAt(2, LEAVES)).toMatchObject({ open: 1, shift: 0 });
    expect(poseAt(3, LEAVES)).toMatchObject({ open: 0, shift: 0.5 });
  });

  it("lets every leaf lie flat at a stop: turned right over, or not at all", () => {
    for (const at of [0, 1, 2, 3]) {
      poseAt(at, LEAVES).leaves.forEach(({ turn, bend }, k) => {
        expect(turn).toBeCloseTo(at > k ? -180 : 0);
        expect(bend).toBeCloseTo(0);
      });
    }
  });

  it("turns one leaf at a time, and bends only paper, never the boards", () => {
    const [front, paper, back] = poseAt(1.5, LEAVES).leaves;
    expect([front!.turn, back!.turn]).toEqual([-180, 0]);
    expect(paper!.bend).toBeLessThan(0);
    // Its middle is where a stiff leaf would be; the spine side hangs back and the free edge runs ahead.
    expect(paper!.turn + (paper!.bend * (STRIPS - 1)) / 2).toBeCloseTo(-90);
    expect(poseAt(0.5, LEAVES).leaves[0]!.bend).toBeCloseTo(0);
    expect(poseAt(2.5, LEAVES).leaves[2]!.bend).toBeCloseTo(0);
  });
});

describe("stopsOf", () => {
  it("names what lies open, on the page and aloud", () => {
    expect(stopsOf(spreads, true)).toEqual([
      { label: "Cover", says: "Closed, front cover" },
      { label: "7", says: "Open at page 7" },
      { label: "8–9", says: "Open at pages 8 and 9" },
      { label: "10", says: "Open at page 10" },
      { label: "Back", says: "Closed, back cover" },
    ]);
  });

  it("has only the cover when there is no page to open at, back or no back", () => {
    expect(stopsOf([], true)).toHaveLength(1);
  });
});

describe("readAt", () => {
  it("moves the block of leaves from the right to the left as far as one has read", () => {
    const at = (v: number) => readAt(v, spreads, true, 200);
    expect(at(0)).toBe(0);
    expect(at(1)).toBeCloseTo(7 / 200);
    expect(at(2)).toBeCloseTo(8 / 200);
    expect(at(4)).toBe(1);
    expect(at(3.5)).toBeGreaterThan(at(3));
  });
});
