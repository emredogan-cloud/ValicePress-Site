// @vitest-environment jsdom
import { cleanup, render } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const preload = vi.hoisted(() => vi.fn());
vi.mock("react-dom", async (original) => ({ ...(await original<typeof import("react-dom")>()), preload }));

import { CutPicture, sizesOf } from "./cut-picture";

const CUTS = { src: "/images/studio/a/set-01234567", widths: [300, 600, 900, 1200], height: 800 };

function show(first?: boolean) {
  const { container } = render(<CutPicture cuts={CUTS} sizes="50vw" alt="A set" first={first} />);
  const says = (element: Element) => (name: string) => element.getAttribute(name);
  return { source: says(container.querySelector("picture > source")!), img: says(container.querySelector("picture img")!) };
}

beforeEach(() => preload.mockClear());
afterEach(cleanup);

describe("sizesOf", () => {
  it("gives a share of every length, and a little less to the finest screens where no rule asks for more", () => {
    expect(sizesOf([["(min-width: 900px)", "min(48vw, 72svh)"], ["", "88vw"]], 0.5)).toBe(
      "(min-width: 900px) calc(min(48vw, 72svh) * 0.5), (min-resolution: 2.5dppx) calc(88vw * 0.36), calc(88vw * 0.5)",
    );
  });
});

describe("CutPicture", () => {
  it("offers every width as AVIF, and one WebP to a browser that knows no AVIF", () => {
    const { source, img } = show();
    expect(source("type")).toBe("image/avif");
    expect(source("srcset")).toBe(CUTS.widths.map((w) => `${CUTS.src}-${w}.avif ${w}w`).join(", "));
    expect(img("src")).toBe(`${CUTS.src}-900.webp`);
    expect(img("srcset")).toBeNull();
    expect([img("alt"), img("width"), img("height")]).toEqual(["A set", "1200", "800"]);
  });

  it("waits until it is near the screen", () => {
    expect(show().img("loading")).toBe("lazy");
    expect(preload).not.toHaveBeenCalled();
  });

  it("is asked for before the rest when it is on the first screen, by the same list and the same sizes", () => {
    const { source, img } = show(true);
    expect(img("loading")).toBe("eager");
    expect(img("fetchpriority")).toBe("high");
    // Another list or other sizes here, and the browser would fetch two of them.
    expect(preload).toHaveBeenCalledWith(
      `${CUTS.src}-300.avif`,
      expect.objectContaining({ as: "image", type: "image/avif", imageSrcSet: source("srcset"), imageSizes: source("sizes"), fetchPriority: "high" }),
    );
  });
});
