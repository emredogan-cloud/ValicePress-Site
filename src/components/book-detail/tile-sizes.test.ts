import { describe, expect, it } from "vitest";

import { tileSizes } from "./look-inside";

describe("tileSizes — what the Look Inside strip promises the browser", () => {
  it("a portrait page is a narrow tile: 160px on a phone, 227px from sm — not 80vw", () => {
    expect(tileSizes(262, 393)).toBe("(min-width: 640px) 227px, 160px");
  });

  it("a wide A+ banner is as wide as the phone allows less a peek of the next tile (up to 440px), and 340px tall times its ratio from sm", () => {
    expect(tileSizes(314, 129)).toBe("(min-width: 640px) 828px, min(calc(100vw - 88px), 440px)");
  });

  it("the boundary: a ratio of exactly 1.15 is still a 'page'", () => {
    expect(tileSizes(115, 100)).toBe("(min-width: 640px) 391px, 276px");
  });
});
