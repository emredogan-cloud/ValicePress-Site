import { describe, expect, it, vi } from "vitest";

import { BOOKS } from "../../scripts/catalog/valice-catalog.mjs";

vi.mock("server-only", () => ({}));

const { seriesOf } = await import("./catalog-series");

interface Rec {
  slug: string;
  series?: { name?: string | null; volume?: number | null } | null;
}

describe("seriesOf — a book's series, from the catalogue", () => {
  it("answers every catalogue book exactly as its record says", () => {
    for (const b of BOOKS as unknown as Rec[]) {
      const name = b.series?.name?.trim();
      if (!name) {
        expect(seriesOf(b.slug), b.slug).toBeNull();
        continue;
      }
      expect(seriesOf(b.slug), b.slug).toEqual({ name, volume: b.series?.volume ?? null });
    }
  });

  it("knows no series for a slug the catalogue does not have", () => {
    expect(seriesOf("no-such-book")).toBeNull();
  });
});
