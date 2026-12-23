// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const events = vi.hoisted(() => ({ sent: [] as [string, unknown][] }));
vi.mock("@/lib/analytics", () => ({ trackEvent: (event: string, props: unknown) => events.sent.push([event, props]) }));
vi.mock("next/link", () => ({
  // `prefetch` is a next/link prop, not an <a> attribute.
  default: ({ href, children, prefetch, ...rest }: { href: string; children: ReactNode; prefetch?: boolean | null }) => (
    <a href={href} data-prefetch={String(prefetch)} {...rest}>
      {children}
    </a>
  ),
}));

import { PLATFORM_NAME } from "@/lib/studio";
import { printedForYou, printFiles, shopsFor } from "@/lib/where-to-buy";

import { FilesByShop, PrintedThings } from "./shop-list";

const files = printFiles();
beforeEach(() => (events.sent = []));
afterEach(cleanup);

describe("the files, shop by shop", () => {
  it("offers a choice of the shop with a true count, and says what it knows of each", () => {
    render(<FilesByShop things={files} />);
    const group = screen.getByRole("group", { name: "Show what is on" });
    const choices = within(group).getAllByRole<HTMLInputElement>("radio");
    expect(choices.map((c) => c.value)).toEqual(["all", "etsy", "cults3d", "gumroad", "thangs"]);
    expect(choices[0].checked).toBe(true);
    for (const shop of shopsFor(files)) {
      const items = screen.getAllByRole("listitem").filter((li) => (li.dataset.shops ?? "").split(" ").includes(shop.platform));
      expect(items.length, shop.name).toBe(shop.count);
      expect(within(group).getByRole("radio", { name: `${shop.name} ${shop.count}` })).toBeTruthy();
    }
  });

  it("names the thing on every link, and counts the click by product and shop", () => {
    render(<FilesByShop things={files} />);
    const { product, links } = files[0];
    for (const link of links) {
      const anchor = screen.getByRole("link", { name: `${PLATFORM_NAME[link.platform]}: ${product.name} (opens in a new tab)` });
      expect(anchor.getAttribute("href")).toBe(link.url);
      fireEvent.click(anchor);
    }
    expect(events.sent).toEqual(
      links.map((link) => ["studio_outbound", { product: product.slug, platform: link.platform, group: product.group, kind: "digital" }]),
    );
  });

  it("leads from every thing to its own page, which is not fetched before somebody reaches for it", () => {
    render(<FilesByShop things={files} />);
    for (const { product } of files) {
      const link = screen.getByRole("link", { name: product.name });
      expect(link.getAttribute("href")).toBe(`/studio/${product.slug}`);
      expect(link.dataset.prefetch).toBe("false");
    }
  });
});

describe("the printed things", () => {
  it("says what each is printed as, and whose shop it is", () => {
    const things = printedForYou();
    render(<PrintedThings things={things} />);
    const rose = things.find((thing) => thing.product.slug === "rose-window")!;
    for (const link of rose.links) {
      expect(screen.getByRole("link", { name: `${link.label}: Rose Window, on Etsy (opens in a new tab)` }).getAttribute("href")).toBe(link.url);
    }
    expect(things.every((thing) => thing.links.every((link) => link.platform === "etsy")), "the heading says: on Etsy").toBe(true);
  });
});
