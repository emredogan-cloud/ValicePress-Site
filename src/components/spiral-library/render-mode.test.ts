import { describe, expect, it } from "vitest";

import { type RenderEnvironment, chooseRenderMode, openingView, probeWebGL2 } from "./render-mode";

/** A capable desktop browser. Each test changes one fact about it. */
const desktop: RenderEnvironment = {
  webgl2: true,
  prefersReducedMotion: false,
  saveData: false,
  deviceMemoryGb: 8,
  logicalCores: 8,
  coarsePointer: false,
  viewportWidth: 1440,
};

describe("chooseRenderMode", () => {
  it("draws the shelves in full on a capable desktop", () => {
    expect(chooseRenderMode(desktop)).toEqual({ renderer: "webgl", quality: "high", motion: "full" });
  });

  it("gives the list to a browser without WebGL 2, a visitor saving data, or a device under 2 GB", () => {
    expect(chooseRenderMode({ ...desktop, webgl2: false }).renderer).toBe("list");
    expect(chooseRenderMode({ ...desktop, saveData: true }).renderer).toBe("list");
    expect(chooseRenderMode({ ...desktop, deviceMemoryGb: 1 }).renderer).toBe("list");
  });

  it("honours a visitor who chose the list", () => {
    expect(chooseRenderMode(desktop, "list").renderer).toBe("list");
  });

  it("keeps the shelves for reduced motion, and only takes the motion away", () => {
    expect(chooseRenderMode({ ...desktop, prefersReducedMotion: true })).toEqual({
      renderer: "webgl",
      quality: "high",
      motion: "reduced",
    });
  });

  it("lowers the quality for a finger, a narrow screen, little memory or few cores", () => {
    expect(chooseRenderMode({ ...desktop, coarsePointer: true }).quality).toBe("low");
    expect(chooseRenderMode({ ...desktop, viewportWidth: 767 }).quality).toBe("low");
    expect(chooseRenderMode({ ...desktop, deviceMemoryGb: 2 }).quality).toBe("low");
    expect(chooseRenderMode({ ...desktop, logicalCores: 2 }).quality).toBe("low");
  });

  // Safari and Firefox do not report memory; an unanswered question is not a "no".
  it("treats an unreported memory or core count as unknown, not as low", () => {
    expect(chooseRenderMode({ ...desktop, deviceMemoryGb: null, logicalCores: null })).toEqual({
      renderer: "webgl",
      quality: "high",
      motion: "full",
    });
  });

  it("reads the project's test phone (Redmi Note 8: 4 GB, 8 cores, 393 px, touch) as low-quality WebGL", () => {
    expect(
      chooseRenderMode({ ...desktop, coarsePointer: true, viewportWidth: 393, deviceMemoryGb: 4 }),
    ).toEqual({ renderer: "webgl", quality: "low", motion: "full" });
  });
});

describe("openingView", () => {
  const wide = { ...desktop, phone: false };
  const phone = { ...desktop, phone: true, coarsePointer: true, viewportWidth: 393, deviceMemoryGb: 4 };

  it("opens a capable desktop on the tower", () => {
    expect(openingView(wide, null)).toEqual({ view: "3d", because: "default" });
  });

  it("opens a phone on the 2D shelves — even a phone that could draw the tower", () => {
    expect(openingView(phone, null)).toEqual({ view: "2d", because: "phone" });
  });

  it("keeps a reader's own choice: the 3D view on a phone, the 2D view on a desktop", () => {
    expect(openingView(phone, "3d")).toEqual({ view: "3d", because: "chosen" });
    expect(openingView(wide, "2d")).toEqual({ view: "2d", because: "chosen" });
  });

  it("cannot keep a choice of 3D the browser cannot draw", () => {
    expect(openingView({ ...wide, webgl2: false }, "3d")).toEqual({ view: "2d", because: "no-webgl" });
  });

  it("opens on the 2D shelves where the processor has to draw, and leaves the tower to whoever asks for it", () => {
    expect(openingView({ ...wide, software: true }, null)).toEqual({ view: "2d", because: "no-gpu" });
    expect(openingView({ ...wide, software: true }, "3d")).toEqual({ view: "3d", because: "chosen" });
  });

  it("opens on the 2D shelves for a visitor saving data, or a device under 2 GB, and says why", () => {
    expect(openingView({ ...wide, saveData: true }, null)).toEqual({ view: "2d", because: "save-data" });
    expect(openingView({ ...wide, deviceMemoryGb: 1 }, null)).toEqual({ view: "2d", because: "low-memory" });
  });
});

describe("probeWebGL2", () => {
  type Ask = (options?: { failIfMajorPerformanceCaveat?: boolean }) => unknown;
  const documentWith = (getContext: Ask, canvas: { width?: number; height?: number } = {}) =>
    ({ createElement: () => Object.assign(canvas, { getContext: (_: string, options?: object) => getContext(options) }) }) as unknown as Pick<
      Document,
      "createElement"
    >;

  it("asks a one-pixel canvas, once, and does not lose the context it is given (Firefox reports a lost one)", () => {
    let asked = 0;
    let lost = false;
    const canvas: { width?: number; height?: number } = {};
    const doc = documentWith(() => {
      asked++;
      return { getExtension: () => ({ loseContext: () => (lost = true) }) };
    }, canvas);
    expect(probeWebGL2(doc)).toEqual({ webgl2: true, software: false });
    expect(canvas).toMatchObject({ width: 1, height: 1 });
    expect(asked).toBe(1);
    expect(lost).toBe(false);
  });

  it("tells a browser that would draw without a graphics card from one that cannot draw at all", () => {
    expect(probeWebGL2(documentWith((options) => (options?.failIfMajorPerformanceCaveat ? null : {})))).toEqual({ webgl2: true, software: true });
    expect(probeWebGL2(documentWith(() => null))).toEqual({ webgl2: false, software: false });
  });

  it("says no, rather than throwing, when the canvas refuses", () => {
    expect(
      probeWebGL2(
        documentWith(() => {
          throw new Error("blocked");
        }),
      ),
    ).toEqual({ webgl2: false, software: false });
  });
});
