// @vitest-environment jsdom
import { cleanup, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";

import type { OutboundOverview } from "@/lib/db/queries/admin-overview";
import { STUDIO } from "@/lib/studio";

import { OutboundTable } from "./outbound-table";

afterEach(cleanup);

const product = STUDIO.products[0];
const value: OutboundOverview = {
  days: 30,
  total: 1206,
  rows: [
    { slug: product.slug, kind: "studio", title: null, byShop: { etsy: 1200, thangs: 1 }, total: 1201 },
    { slug: "korean-games", kind: "book", title: "Korean Games", byShop: { amazon: 2 }, total: 2 },
    { slug: "taken-down", kind: "book", title: null, byShop: { amazon: 1 }, total: 1 },
    { slug: "shop", kind: "studio", title: null, byShop: { gumroad: 1 }, total: 1 },
    { slug: null, kind: "studio", title: null, byShop: { cults3d: 1 }, total: 1 },
  ],
};

describe("who was sent to which shop", () => {
  it("has a row for a product, a column for a shop, and totals that add up", () => {
    render(<OutboundTable stat={{ state: "ok", value }} />);
    const table = screen.getByRole("table", { name: "Clicks by product and shop" });
    expect(within(table).getAllByRole("columnheader").map((h) => h.textContent)).toEqual(["Product", "Etsy", "Cults3D", "Gumroad", "Thangs", "Amazon", "All"]);
    const cells = within(table).getAllByRole("row").slice(1).map((row) => [...row.children].map((c) => c.textContent));
    expect(cells).toEqual([
      [product.name, "1,200", "", "", "1", "", "1,201"],
      ["Korean Games (book)", "", "", "", "", "2", "2"],
      ["taken-down (book)", "", "", "", "", "1", "1"],
      ["The shop itself", "", "", "1", "", "", "1"],
      ["Not named", "", "1", "", "", "", "1"],
      ["All", "1,200", "1", "1", "1", "3", "1,206"],
    ]);
  });

  it("can be moved sideways by keyboard, where the table is wider than the screen", () => {
    render(<OutboundTable stat={{ state: "ok", value }} />);
    expect(screen.getByRole("region", { name: "Clicks by product and shop" }).getAttribute("tabindex")).toBe("0");
  });

  it("says so when nobody followed a link, and when it cannot count", () => {
    const { unmount } = render(<OutboundTable stat={{ state: "ok", value: { days: 7, total: 0, rows: [] } }} />);
    expect(screen.getByText("Nobody followed a link to a shop in this window.")).toBeTruthy();
    expect(screen.queryByRole("region")).toBeNull();
    unmount();
    render(<OutboundTable stat={{ state: "unavailable", reason: "No database here." }} />);
    expect(screen.getByText("No database here.")).toBeTruthy();
  });
});
