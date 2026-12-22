import { render, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { apparelColourLine, type StudioApparelDesign } from "@/lib/studio";

import { StudioApparelCard } from "./studio-apparel-card";

/**
 * An apparel card shows a design that is not on Amazon yet: its pictures say
 * what they are (a digital mockup, the artwork preview), its description sits
 * in a native disclosure, and it links nowhere.
 */

const DESIGN: StudioApparelDesign = {
  slug: "a-heart-in-glass",
  number: 8,
  name: "A Heart in Glass",
  subtitle: "A crimson heart of leaded glass set in the tracery of a pointed Gothic window.",
  summary: "A Valentine's design in the Gothic manner.",
  collection: "Seasonal",
  season: "Valentine's Day",
  colours: ["Black", "Navy"],
  mockup: {
    kind: "digital-mockup",
    alt: "A Heart in Glass on a t-shirt, digital mockup",
    src: "/images/studio/apparel/a-heart-in-glass/mockup-1200.webp",
    small: "/images/studio/apparel/a-heart-in-glass/mockup-600.webp",
    width: 1200,
    height: 1440,
  },
  art: {
    kind: "artwork",
    alt: "A Heart in Glass, artwork preview",
    src: "/images/studio/apparel/a-heart-in-glass/art-1200.webp",
    small: "/images/studio/apparel/a-heart-in-glass/art-600.webp",
    width: 1200,
    height: 1440,
  },
};

describe("StudioApparelCard", () => {
  it("names the design, its place in the collection and what each picture is", () => {
    render(<StudioApparelCard design={DESIGN} />);
    const card = screen.getByRole("article", { name: "A Heart in Glass" });
    expect(within(card).getByText("No. 08 · Seasonal · Valentine's Day")).toBeTruthy();
    expect(within(card).getByRole("img", { name: "A Heart in Glass on a t-shirt, digital mockup" })).toBeTruthy();
    expect(within(card).getByRole("img", { name: "A Heart in Glass, artwork preview" })).toBeTruthy();
    expect(within(card).getByText("Digital mockup")).toBeTruthy();
    expect(within(card).getByText("Artwork preview")).toBeTruthy();
  });

  it("keeps the description and the shirt colours in a native disclosure", () => {
    const { container } = render(<StudioApparelCard design={DESIGN} />);
    const details = container.querySelector("details");
    expect(details).not.toBeNull();
    expect(details!.open).toBe(false);
    expect(within(details as HTMLElement).getByText("About the design").tagName).toBe("SUMMARY");
    expect(within(details as HTMLElement).getByText("Prepared for black and navy shirts.")).toBeTruthy();
  });

  it("links nowhere and names no price: the design is not on Amazon yet", () => {
    const { container } = render(<StudioApparelCard design={DESIGN} />);
    expect(screen.queryAllByRole("link")).toHaveLength(0);
    expect(container.textContent).not.toMatch(/[$€£]\s?\d|amazon\.com/i);
  });
});

describe("apparelColourLine", () => {
  it("lists one, two or three colours in plain English", () => {
    expect(apparelColourLine(["Black"])).toBe("Prepared for black shirts.");
    expect(apparelColourLine(["Black", "Navy"])).toBe("Prepared for black and navy shirts.");
    expect(apparelColourLine(["Black", "Navy", "Dark Heather"])).toBe("Prepared for black, navy and dark heather shirts.");
  });
});
