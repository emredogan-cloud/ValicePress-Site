// @vitest-environment node
import { describe, expect, it } from "vitest";

import { STUDIO, type StudioProduct } from "./studio";
import { printedForYou, printFiles, shopsFor } from "./where-to-buy";

/** /where-to-buy promises every shop of every thing: nothing recorded as live may be missing, and nothing may be there twice. */
describe("where to buy", () => {
  const files = printFiles();
  const printed = printedForYou();

  it("lists every live listing once, the files with the files and the printed things with the printed things", () => {
    const shown = [...files, ...printed].flatMap((thing) => thing.links.map((link) => link.url));
    const live = STUDIO.products.flatMap((product) => product.links.map((link) => link.url));
    expect([...shown].sort()).toEqual([...live].sort());
    expect(new Set(shown).size).toBe(shown.length);
    for (const thing of files) for (const link of thing.links) expect(link.kind, link.url).toBe("digital");
    for (const thing of printed) for (const link of thing.links) expect(link.kind, link.url).toBe("printed");
  });

  it("says what every thing is", () => {
    for (const thing of [...files, ...printed]) expect(thing.kind.length, thing.product.slug).toBeGreaterThan(3);
  });

  it("keeps the order of the studio's wall, and puts a thing the wall does not know last", () => {
    expect(files[0].product.slug).toBe("love-notes-reliquary");
    const unknown = { ...STUDIO.products[0], slug: "not-on-the-wall-yet" } as StudioProduct;
    const order = printFiles([unknown, ...STUDIO.products]).map((thing) => thing.product.slug);
    expect(order.at(-1)).toBe("not-on-the-wall-yet");
  });

  it("counts what each shop has, and leads to our own page there", () => {
    const shops = shopsFor(files);
    expect(shops.map((shop) => shop.platform)).toEqual(["etsy", "cults3d", "gumroad", "thangs"]);
    for (const shop of shops) {
      expect(shop.count, shop.name).toBe(files.filter((thing) => thing.links.some((link) => link.platform === shop.platform)).length);
      expect(shop.count, shop.name).toBeGreaterThan(0);
      expect(shop.url).toMatch(/^https:\/\//);
      expect(shop.url.toLowerCase(), "our page, not the shop's front door").toContain("valice");
    }
  });
});
