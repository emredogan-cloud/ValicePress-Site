import { cleanup, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";

import { STUDIO, type StudioCapsuleDesign, type StudioImage } from "@/lib/studio";

import { StudioCapsulePanel } from "./studio-capsule-panel";

/**
 * A capsule panel shows a two-sided shirt that is not on Amazon yet: a native
 * radio pair turns it, every picture says what it is, and it links nowhere.
 */

const picture = (side: string, name: "mockup" | "art"): StudioImage => ({
  kind: name === "art" ? "artwork" : "digital-mockup",
  alt: name === "art" ? `The Cat at Vespers, ${side} artwork` : `The Cat at Vespers, ${side} of the shirt: a cat. Digital mockup`,
  src: `/images/studio/apparel/the-cat-at-vespers-capsule/${side}-${name}-1200.webp`,
  small: `/images/studio/apparel/the-cat-at-vespers-capsule/${side}-${name}-600.webp`,
  width: 1200,
  height: 1440,
});

const DESIGN: StudioCapsuleDesign = {
  slug: "the-cat-at-vespers-capsule",
  number: 2,
  name: "The Cat at Vespers",
  subtitle: "Two green eyes in the dark; on the back, the cat at its window.",
  summary: "On the back a cat sits in a pointed Gothic window.",
  group: "For cat people",
  colours: ["Black", "Navy"],
  back: { mockup: picture("back", "mockup"), art: picture("back", "art") },
  front: { mockup: picture("front", "mockup"), art: picture("front", "art") },
};

afterEach(cleanup);

describe("StudioCapsulePanel", () => {
  it("shows both sides, each picture labelled for what it is", () => {
    render(<StudioCapsulePanel design={DESIGN} />);
    const panel = screen.getByRole("article", { name: "The Cat at Vespers" });
    expect(within(panel).getByText("No. 02 · For cat people")).toBeTruthy();
    expect(within(panel).getByRole("img", { name: /back of the shirt.*Digital mockup/ })).toBeTruthy();
    expect(within(panel).getByRole("img", { name: /front of the shirt.*Digital mockup/ })).toBeTruthy();
    expect(within(panel).getByText("Digital mockup")).toBeTruthy();
    expect(within(panel).getByText("Back artwork")).toBeTruthy();
    expect(within(panel).getByText("Front artwork")).toBeTruthy();
    expect(within(panel).getByText("Prepared for black and navy shirts.")).toBeTruthy();
  });

  it("keeps the flat artwork in a closed disclosure whose name says which shirt it belongs to", () => {
    const { container } = render(<StudioCapsulePanel design={DESIGN} />);
    const details = container.querySelector("details");
    expect(details?.open).toBe(false);
    expect(details?.querySelector("summary")?.textContent).toMatch(/See the flat artwork.*: The Cat at Vespers$/);
    expect(details?.querySelectorAll("img[loading=lazy]")).toHaveLength(2);
  });

  it("turns the shirt with a named radio pair that starts on the back", () => {
    render(<StudioCapsulePanel design={DESIGN} />);
    const group = screen.getByRole("group", { name: "Side of the shirt: The Cat at Vespers" });
    const back = within(group).getByRole<HTMLInputElement>("radio", { name: "Back" });
    const front = within(group).getByRole<HTMLInputElement>("radio", { name: "Front" });
    expect(back.checked).toBe(true);
    front.click();
    expect(front.checked).toBe(true);
    expect(back.checked).toBe(false);
  });

  it("keeps the choices of two panels apart", () => {
    render(
      <>
        <StudioCapsulePanel design={DESIGN} />
        <StudioCapsulePanel design={{ ...DESIGN, slug: "littera-prima-capsule", name: "Littera Prima" }} />
      </>,
    );
    within(screen.getByRole("group", { name: /Littera Prima/ })).getByRole("radio", { name: "Front" }).click();
    expect(within(screen.getByRole("group", { name: /Vespers/ })).getByRole<HTMLInputElement>("radio", { name: "Back" }).checked).toBe(true);
  });

  it("links nowhere and names no price: the design is not on Amazon yet", () => {
    const { container } = render(<StudioCapsulePanel design={DESIGN} />);
    expect(screen.queryAllByRole("link")).toHaveLength(0);
    expect(container.textContent).not.toMatch(/[$€£]\s?\d|amazon\.com/i);
  });
});

describe("the capsule on the page", () => {
  it("says that the concepts came from an image generator and the artwork did not", () => {
    expect(STUDIO.capsule.designs.length).toBeGreaterThan(0);
    expect(STUDIO.capsule.made).toMatch(/explored with an AI image generator/);
    expect(STUDIO.capsule.made).toMatch(/drawn from scratch as vector shapes in code/);
  });
});
