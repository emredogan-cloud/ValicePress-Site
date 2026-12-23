import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { STUDIO_MODELS } from "@/lib/studio-models";

import type { LayerScene } from "./layer-scene";
import { LayerView } from "./layer-view";

/**
 * What a product's first screen owes a visitor before, with and without its 3D view.
 * The scene itself is a stand-in here: jsdom has no WebGL.
 */
const createLayerScene = vi.hoisted(() => vi.fn());
vi.mock("./layer-scene", () => ({ createLayerScene }));

const parts = STUDIO_MODELS["crown-collection"]!.parts;
const view = <LayerView slug="crown-collection" parts={parts} title={<h1 id="product-title">Crown Collection</h1>}>shops</LayerView>;

const scene = { show: vi.fn<LayerScene["show"]>(async () => true), paint: vi.fn(), apart: vi.fn(), turn: vi.fn(), resize: vi.fn(), rest: vi.fn(), destroy: vi.fn() };
const media: Record<string, boolean> = {};
const quiet = () => act(async () => void (await vi.advanceTimersByTimeAsync(3000)));
const stage = () => document.querySelector("[data-stage]")!.getAttribute("data-stage");
const slider = () => screen.getByRole("slider", { name: "Pull it apart" }) as HTMLInputElement;

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout", "requestAnimationFrame", "cancelAnimationFrame", "performance"] });
  const watcher = class {
    observe() {}
    disconnect() {}
  };
  vi.stubGlobal("ResizeObserver", watcher);
  vi.stubGlobal("IntersectionObserver", watcher);
  vi.stubGlobal("matchMedia", (query: string) => ({ matches: media[query] ?? false, addEventListener() {}, removeEventListener() {} }));
  createLayerScene.mockReset().mockReturnValue(scene);
  Object.values(scene).forEach((f) => f.mockClear());
});
afterEach(() => {
  cleanup();
  for (const k of Object.keys(media)) delete media[k];
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

describe("a product's first screen", () => {
  it("is complete as the server sends it: the part, its numbers, its pieces and colours", () => {
    const html = renderToStaticMarkup(view);
    expect(html).toContain('data-say="1,050"');
    expect(html, "the ornament's number, in words").toContain("1,050 layers of 0.2 mm");
    expect(html).toMatch(/<img[^>]+fetchPriority="high"[^>]*>/i);
    expect(html).toMatch(/124 × 124 × 210 mm/);
    expect(html).toMatch(/310 g of filament, 25\.2 hours to print/);
    expect(html).toMatch(/Start in ivory, change to gold at 144\.4 mm\./);
    for (const p of parts) expect(html).toContain(`<span>${p.name}</span>`);
  });

  it("fetches the 3D view only when the page is quiet, and shows once by itself that it opens", async () => {
    render(view);
    expect(createLayerScene).not.toHaveBeenCalled();
    expect(stage()).toBe("waiting");
    await quiet();
    expect(createLayerScene).toHaveBeenCalledTimes(1);
    expect(stage()).toBe("drawn");
    const pulled = scene.apart.mock.calls.map(([v]) => v as number);
    expect(Math.max(...pulled)).toBeCloseTo(0.62, 1);
    await act(async () => void (await vi.advanceTimersByTimeAsync(4000)));
    expect(scene.apart.mock.calls.at(-1)![0], "and it closes again").toBeCloseTo(0, 2);
    expect(slider().value).toBe("0");
  });

  it("moves nothing by itself for a visitor who asked for less motion", async () => {
    media["(prefers-reduced-motion: reduce)"] = true;
    render(view);
    await quiet();
    expect(stage()).toBe("drawn");
    expect(scene.apart).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Turn the monument to the right" }));
    await act(async () => {});
    expect(scene.turn).toHaveBeenLastCalledWith(Math.PI / 6);
  });

  it("waits for a touch where data is saved, and then comes at once", async () => {
    media["(prefers-reduced-data: reduce)"] = true;
    render(view);
    await quiet();
    expect(createLayerScene).not.toHaveBeenCalled();
    fireEvent.input(slider(), { target: { value: "70" } });
    await quiet();
    expect(createLayerScene).toHaveBeenCalledTimes(1);
    expect(scene.apart).toHaveBeenLastCalledWith(0.7);
  });

  it("stops its own show as soon as a hand is on the slider", async () => {
    render(view);
    await act(async () => void (await vi.advanceTimersByTimeAsync(600)));
    await act(async () => {});
    fireEvent.pointerDown(slider());
    fireEvent.input(slider(), { target: { value: "30" } });
    await quiet();
    expect(scene.apart).toHaveBeenLastCalledWith(0.3);
    expect(slider().value).toBe("30");
  });

  it("changes the number, the facts and the part together, and starts with the piece's first colours", async () => {
    render(view);
    await quiet();
    fireEvent.click(screen.getByRole("radio", { name: "Ivory" }));
    expect(scene.paint).toHaveBeenLastCalledWith(parts[0].versions.find((v) => v.name === "Ivory")!.bands);
    expect(document.querySelector("[aria-live]")!.textContent).toContain("One filament: ivory.");

    const seed = parts.find((p) => p.name === "Seed")!;
    fireEvent.click(screen.getByRole("radio", { name: "Seed" }));
    await act(async () => {});
    expect(scene.show).toHaveBeenLastCalledWith(seed, seed.versions[0].bands);
    expect(document.querySelector("[data-say]")!.getAttribute("data-say")).toBe(String(seed.layers));
    expect(document.querySelector("[aria-live]")!.textContent).toMatch(/^Seed /);
    expect((screen.getByRole("radio", { name: seed.versions[0].name }) as HTMLInputElement).checked).toBe(true);
  });

  it.each([
    ["the browser has no WebGL", () => void createLayerScene.mockReturnValue(null)],
    ["the part cannot be fetched", () => void scene.show.mockRejectedValueOnce(new Error("404"))],
  ])("keeps the pictures and says so when %s", async (_, arrange) => {
    vi.spyOn(console, "warn").mockImplementation(() => {});
    arrange();
    render(view);
    await quiet();
    expect(stage()).toBe("none");
    expect(screen.getByText("The part could not be drawn in 3D here, so this is its picture.")).toBeTruthy();
    fireEvent.click(screen.getByRole("radio", { name: "Chalice" }));
    expect(screen.getByAltText("Chalice, 3D render of its file")).toBeTruthy();
  });

  it("follows a visitor who chooses another piece while the first one is still on its way", async () => {
    // The scene answers false for a part that was overtaken by another.
    let overtaken!: (drawn: boolean) => void;
    scene.show.mockImplementationOnce(() => new Promise((done) => (overtaken = done)));
    render(view);
    await quiet();
    expect(stage()).toBe("waiting");
    fireEvent.click(screen.getByRole("radio", { name: "Chalice" }));
    await act(async () => overtaken(false));
    expect(scene.show.mock.calls.map(([part]) => part)).toEqual([parts[0], parts.find((p) => p.name === "Chalice")]);
    expect(stage()).toBe("drawn");
    expect(scene.apart, "and nothing moves by itself any more").not.toHaveBeenCalled();
  });

  it("paints a colour that was chosen while the piece was still on its way", async () => {
    let arrived!: (drawn: boolean) => void;
    scene.show.mockImplementationOnce(() => new Promise((done) => (arrived = done)));
    render(view);
    await quiet();
    fireEvent.click(screen.getByRole("radio", { name: "Ivory" }));
    scene.paint.mockClear();
    await act(async () => arrived(true));
    expect(scene.paint).toHaveBeenLastCalledWith(parts[0].versions.find((v) => v.name === "Ivory")!.bands);
  });

  it("shows the picture of a piece that never arrived, and the next piece in 3D again", async () => {
    render(view);
    await quiet();
    scene.show.mockRejectedValueOnce(new TypeError("offline"));
    fireEvent.click(screen.getByRole("radio", { name: "Spire" }));
    await act(async () => {});
    expect(stage()).toBe("none");
    fireEvent.click(screen.getByRole("radio", { name: "Rise" }));
    await act(async () => {});
    expect(stage()).toBe("drawn");
  });

  it("lets the graphics go when the visitor leaves", async () => {
    const { unmount } = render(view);
    await quiet();
    unmount();
    expect(scene.destroy).toHaveBeenCalledTimes(1);
  });
});
