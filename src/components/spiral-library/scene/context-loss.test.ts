import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { CONTEXT_LOSS_GRACE_MS, watchContextLoss } from "./context-loss";

/**
 * The library fell back to its list after ordinary browsing (2026-12-20): React
 * Three Fiber loses the WebGL context on purpose when the scene unmounts, and
 * the listener took that for a failing GPU. These pin the difference.
 */

const lose = (canvas: HTMLCanvasElement) => {
  const event = new Event("webglcontextlost", { cancelable: true });
  canvas.dispatchEvent(event);
  return event;
};
const restore = (canvas: HTMLCanvasElement) => canvas.dispatchEvent(new Event("webglcontextrestored"));

let canvas: HTMLCanvasElement;

beforeEach(() => {
  vi.useFakeTimers();
  canvas = document.createElement("canvas");
  document.body.append(canvas);
});

afterEach(() => {
  canvas.remove();
  vi.useRealTimers();
});

describe("watchContextLoss", () => {
  it("hands over to the list when a context lost on the page does not come back", () => {
    const onLost = vi.fn();
    watchContextLoss(canvas, { onLost });
    const event = lose(canvas);
    expect(event.defaultPrevented, "asks for the context back").toBe(true);
    vi.advanceTimersByTime(CONTEXT_LOSS_GRACE_MS - 1);
    expect(onLost).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1);
    expect(onLost).toHaveBeenCalledTimes(1);
  });

  it("does nothing when the context comes back in time, and asks for a frame", () => {
    const onLost = vi.fn();
    const onRestored = vi.fn();
    watchContextLoss(canvas, { onLost, onRestored });
    lose(canvas);
    vi.advanceTimersByTime(1000);
    restore(canvas);
    vi.advanceTimersByTime(CONTEXT_LOSS_GRACE_MS * 2);
    expect(onLost).not.toHaveBeenCalled();
    expect(onRestored).toHaveBeenCalledTimes(1);
  });

  it("ignores the loss fiber causes on a canvas that has left the page (the unmount's forceContextLoss)", () => {
    const onLost = vi.fn();
    watchContextLoss(canvas, { onLost });
    canvas.remove();
    lose(canvas);
    vi.advanceTimersByTime(CONTEXT_LOSS_GRACE_MS * 2);
    expect(onLost).not.toHaveBeenCalled();
  });

  it("ignores a loss whose canvas leaves the page before the grace period ends", () => {
    const onLost = vi.fn();
    watchContextLoss(canvas, { onLost });
    lose(canvas);
    canvas.remove();
    vi.advanceTimersByTime(CONTEXT_LOSS_GRACE_MS * 2);
    expect(onLost).not.toHaveBeenCalled();
  });

  it("stops watching when the scene ends: no listener left behind, no timer left running", () => {
    const onLost = vi.fn();
    const stop = watchContextLoss(canvas, { onLost });
    lose(canvas); // a real loss, its grace period running…
    stop(); // …when the reader leaves /books
    vi.advanceTimersByTime(CONTEXT_LOSS_GRACE_MS * 2);
    lose(canvas); // and the teardown's own loss, even on a canvas still attached, reaches nobody
    vi.advanceTimersByTime(CONTEXT_LOSS_GRACE_MS * 2);
    expect(onLost).not.toHaveBeenCalled();
  });
});
