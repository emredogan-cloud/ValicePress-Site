import { describe, expect, it, vi } from "vitest";

import { forwardShelfLink } from "./shelf-link-forward";

const at = (hash: string) => ({ hash, replace: vi.fn() });

describe("forwardShelfLink — a shelf link shared while the library stood on /books", () => {
  it("goes on to the same shelf on /library, replacing the history entry", () => {
    const location = at("#shelf-romance");
    expect(forwardShelfLink(location)).toBe(true);
    expect(location.replace).toHaveBeenCalledWith("/library#shelf-romance");
  });

  it("leaves every other address alone", () => {
    for (const hash of ["", "#all-books", "#shelf-", "#shelf-Romance", "#shelf-x/../y", "#main-content"]) {
      const location = at(hash);
      expect(forwardShelfLink(location), hash).toBe(false);
      expect(location.replace).not.toHaveBeenCalled();
    }
  });
});
