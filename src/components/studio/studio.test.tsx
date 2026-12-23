/**
 * /studio and the pages of its products, as the server sends them. The pages are drawn
 * from the committed data, so these hold for every product, today's and the next one.
 */
import { cleanup, render, screen, within } from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { STUDIO } from "@/lib/studio";
import { STUDIO_MODELS } from "@/lib/studio-models";
import { STUDIO_ROOMS } from "@/lib/studio-rooms";

vi.mock("next/link", () => ({
  // `prefetch` is a next/link prop, not an <a> attribute.
  default: ({ href, children, prefetch, ...rest }: { href: string; children: ReactNode; prefetch?: boolean | null }) => (
    <a href={href} data-prefetch={String(prefetch ?? "auto")} {...rest}>
      {children}
    </a>
  ),
}));
vi.mock("next/navigation", () => ({
  notFound: () => {
    throw new Error("404");
  },
}));
vi.mock("@/components/home/cinematic-header", () => ({ CinematicHeader: () => null }));
vi.mock("@/components/home/home-footer", () => ({ HomeFooter: () => null }));
vi.mock("@/lib/analytics", () => ({ trackEvent: vi.fn() }));
vi.stubGlobal("matchMedia", () => ({ matches: false, addEventListener() {}, removeEventListener() {} }));

import StudioProductPage, { generateMetadata, generateStaticParams } from "@/app/studio/[slug]/page";
import StudioPage, { metadata as studioMetadata } from "@/app/studio/page";
import { ShirtRail } from "./shirt-rail";

const FORBIDDEN = /[$€£]\s?\d|\b\d+ ?% off\b|\bdiscount\b|\bbest.?seller|\breviews?\b|\d stars?\b|\brated\b|water ?tight|water ?proof|food.?safe|\bproven\b/i;
const open = async (slug: string) => render(await StudioProductPage({ params: Promise.resolve({ slug }) }));

afterEach(cleanup);

describe("/studio", () => {
  it("shows every product on one wall, each a link to its own page and a place of its own", () => {
    render(<StudioPage />);
    expect(screen.getAllByRole("heading", { level: 1 })).toHaveLength(1);
    for (const p of STUDIO.products) {
      const place = document.getElementById(p.slug)!;
      expect(place, p.slug).toBeTruthy();
      expect(within(place).getByRole("link", { name: new RegExp(p.name, "i") }).getAttribute("href")).toBe(`/studio/${p.slug}`);
    }
    for (const room of STUDIO_ROOMS) expect(screen.getByRole("region", { name: room.heading }).id).toBe(room.key);
  });

  it("answers the links to the page it was before: its sections, and every shirt that stood on it", () => {
    render(<StudioPage />);
    const old = ["designs", "art", "printed", "bundles", "capsule", "apparel", ...STUDIO.apparel.map((d) => d.slug), ...STUDIO.capsule.designs.map((d) => d.slug)];
    for (const name of old) expect(document.querySelectorAll(`[id="${name}"]`), name).toHaveLength(1);
    const ids = [...document.querySelectorAll("[id]")].map((e) => e.id);
    expect(ids.filter((id, k) => ids.indexOf(id) !== k), "a name twice").toEqual([]);
  });

  it("offers every bundle in each shop that has it, and says what it holds", () => {
    render(<StudioPage />);
    const bundles = screen.getByRole("region", { name: "Bundles" });
    for (const b of STUDIO.bundles) {
      const row = within(document.getElementById(b.slug)!);
      expect(row.getByText(/Holds/).textContent).toMatch(/^Holds .+\./);
      expect(row.getAllByRole("link").filter((a) => a.getAttribute("target") === "_blank").map((a) => a.getAttribute("href"))).toEqual(b.links.map((l) => l.url));
    }
    expect(bundles.textContent).not.toMatch(FORBIDDEN);
  });

  it("names no price and no rating, and says that nothing on it is a photograph", () => {
    render(<StudioPage />);
    expect(document.body.textContent).not.toMatch(FORBIDDEN);
    expect(screen.getByRole("region", { name: "Plainly said" }).textContent).toMatch(/Nothing on this wall is a photograph/);
    expect(studioMetadata.alternates?.canonical).toMatch(/\/studio$/);
  });

  it("hangs the two-sided shirts at its end, each a link to its place on the shirts page", () => {
    render(<ShirtRail />);
    const links = screen.getAllByRole("link").map((a) => a.getAttribute("href"));
    expect(links).toEqual(["/shirts", ...STUDIO.capsule.designs.map((d) => `/shirts#${d.slug}`)]);
    expect(document.body.textContent).toMatch(/not on sale yet/);
  });
});

describe("/studio/<slug>", () => {
  it("is made for every product and for nothing else", async () => {
    expect(generateStaticParams().map((p) => p.slug)).toEqual(STUDIO.products.map((p) => p.slug));
    await expect(StudioProductPage({ params: Promise.resolve({ slug: "no-such-thing" }) })).rejects.toThrow("404");
    expect(await generateMetadata({ params: Promise.resolve({ slug: "no-such-thing" }) })).toEqual({});
  });

  it.each(STUDIO.products.map((p) => [p.slug, p] as const))("%s: its name, its shops, its pictures with what they are, its shelf", async (slug, product) => {
    await open(slug);
    expect(screen.getAllByRole("heading", { level: 1 }).map((h) => h.textContent)).toEqual([product.name]);

    // Every shop button, exactly the listings of the records, each in a tab of its own.
    const out = screen.getAllByRole("link").filter((a) => a.getAttribute("target") === "_blank");
    expect(out.map((a) => a.getAttribute("href")).sort()).toEqual(product.links.map((l) => l.url).sort());
    for (const a of out) expect(a.getAttribute("aria-label")).toMatch(new RegExp(`${product.name}.*opens in a new tab`));

    // Every picture says what it is.
    const pictures = screen.getByRole("region", { name: "Pictures" });
    for (const figure of within(pictures).getAllByRole("figure")) expect(figure.querySelector("figcaption")!.textContent).toMatch(/^(Render|AI-generated mockup|Digital mockup|Artwork preview|Rendered film, no sound)$/);
    expect(within(pictures).getAllByRole("figure")).toHaveLength(product.images.length + (product.video ? 1 : 0));

    // The shelf it stands on, and on it this one marked as here.
    const shelf = screen.getByRole("region", { name: "Back on its shelf" });
    expect(within(shelf).getAllByRole("link").filter((a) => a.getAttribute("aria-current") === "page").map((a) => a.getAttribute("href"))).toEqual([`/studio/${slug}`]);

    expect(document.body.textContent, "no price, no promise").not.toMatch(FORBIDDEN);
    expect(document.body.textContent).toMatch(STUDIO_MODELS[slug] ? /not a promise for every printer/ : /mockups, not photographs/);
    if (product.ledOnly) expect(document.body.textContent).toContain("For LED candles only.");
  });

  it("tells a search engine where it stands, without the product markup that would need a price", async () => {
    await open("crown-collection");
    const data = [...document.querySelectorAll('script[type="application/ld+json"]')].map((s) => JSON.parse(s.textContent!));
    expect(data.map((d) => d["@type"])).toEqual(["BreadcrumbList"]);
    expect(data[0].itemListElement.map((i: { name: string }) => i.name)).toEqual(["Home", "Studio", "Crown Collection"]);
    const meta = await generateMetadata({ params: Promise.resolve({ slug: "crown-collection" }) });
    expect(JSON.stringify(meta.openGraph?.images)).toContain("/images/studio/crown-collection/share.jpg");
    expect(meta.alternates?.canonical).toMatch(/\/studio\/crown-collection$/);
  });

  it("tells files and printed pieces apart", async () => {
    await open("tidal-arch");
    expect(screen.getByText("Get the files on")).toBeTruthy();
    expect(screen.getByText("Or have it printed")).toBeTruthy();
    cleanup();
    await open("lily-arch");
    expect(screen.getByText("Printed to order")).toBeTruthy();
    expect(document.body.textContent).toMatch(/shown at 11 × 14 inches, its smallest size/);
    cleanup();
    await open("monogram-mug");
    expect(document.body.textContent).not.toMatch(/11 × 14/);
  });
});
