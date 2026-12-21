/**
 * Telling a GPU that gave up apart from a canvas that is being put away.
 *
 * A WebGL context can be lost while the page is open — a driver reset, the
 * browser reclaiming contexts, a laptop switching GPUs. three.js asks for it
 * back and usually gets it within a moment; when it does not, the library has
 * no picture left to show, and the list must stand in.
 *
 * React Three Fiber ALSO loses the context, on purpose, every time the scene
 * unmounts: it disposes the renderer and calls `forceContextLoss()`, so the
 * browser's ration of contexts is not used up. That fires the same
 * `webglcontextlost` event, on a canvas that has already left the page. Read
 * as a failure, it switched the library to the list 2.5 s after the reader
 * left /books or chose the List view — and, the failure being remembered for
 * the whole page, every later visit opened on the list with "Library"
 * disabled until a reload (reported 2026-12-20).
 *
 * So: a loss counts only on a canvas that is still in the document, it is
 * checked again when the grace period runs out, and the watch ends — listener
 * removed, timer cleared — when the scene does, which is before fiber releases
 * the context.
 */

/** How long a lost context has to come back before the list takes over. */
export const CONTEXT_LOSS_GRACE_MS = 2500;

export interface ContextLossOptions {
  /** The context was lost while the canvas was on the page, and did not come back in time. */
  onLost: () => void;
  /** The context came back: draw again. */
  onRestored?: () => void;
  graceMs?: number;
}

/** Watches `canvas` for a real loss of its context. Returns the function that ends the watch. */
export function watchContextLoss(
  canvas: HTMLCanvasElement,
  { onLost, onRestored, graceMs = CONTEXT_LOSS_GRACE_MS }: ContextLossOptions,
): () => void {
  let timer: ReturnType<typeof setTimeout> | undefined;

  const lost = (event: Event) => {
    // A canvas that has left the page is being put away, not failing.
    if (!canvas.isConnected) return;
    // Ask the browser for the context back (three.js asks too; asking twice is harmless).
    event.preventDefault();
    clearTimeout(timer);
    timer = setTimeout(() => {
      timer = undefined;
      if (canvas.isConnected) onLost();
    }, graceMs);
  };
  const restored = () => {
    clearTimeout(timer);
    timer = undefined;
    onRestored?.();
  };

  canvas.addEventListener("webglcontextlost", lost);
  canvas.addEventListener("webglcontextrestored", restored);
  return () => {
    clearTimeout(timer);
    timer = undefined;
    canvas.removeEventListener("webglcontextlost", lost);
    canvas.removeEventListener("webglcontextrestored", restored);
  };
}
