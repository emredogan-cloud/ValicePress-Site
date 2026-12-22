/**
 * Which library this page shows — the tower in 3D, or the shelves in 2D — and
 * how: one small store for the page, read by the island through
 * `useSyncExternalStore`.
 *
 * THE DEVICE IS ASKED ONCE PER PAGE, and only after the island is on screen (an
 * effect, never a render):
 *  - the WebGL 2 probe spends a GPU context, which browsers ration, and on a
 *    busy GPU creating one can take long enough to hold up the very click that
 *    opened /library when it ran inside the render;
 *  - a connection estimate that wavers ("3g" for a moment) must not switch the
 *    library to 2D in the middle of a visit;
 *  - whether this is a phone is the answer the page began with: turning the
 *    phone, or crossing 768 px on a resize, would otherwise rebuild the scene and
 *    fetch every cover again at the other quality.
 * The view the page opens on is decided then, from those facts and the reader's
 * own earlier choice (`openingView`), and afterwards changes only when the
 * reader changes it — or when the 3D scene fails.
 *
 * A FAILURE IS SAID, NOT HIDDEN. When the scene cannot go on (its context was
 * lost and did not come back, it threw, or there is no WebGL 2 at all), the
 * page shows the 2D shelves with a line saying so and a "Retry 3D" button —
 * it used to drop to the list silently. The failure holds for the rest of the
 * page's life, through visits to other pages and back: the library does not try
 * a failing scene again on its own, only when the reader asks. (Leaving a page
 * is not a failure: `scene/context-loss.ts` ignores a context lost by a canvas
 * that has left the document.)
 *
 * Before it is asked the island renders as the server sent it ("pending").
 */
import { connectionIsExpensive } from "@/lib/connection";

import { type LibraryView, type ViewReason, canCreateWebGL2, chooseRenderMode, openingView } from "./render-mode";

/** Where the reader's choice of view is kept: "3d" or "2d" (an older "list" reads as "2d"). */
export const VIEW_KEY = "vp-library-view";
/** A phone, held either way: a narrow screen, or a finger on a short one. Kept in step with `globals.css`. */
export const PHONE_QUERY = "(max-width: 767px), (pointer: coarse) and (max-height: 599px)";
const REDUCED_MOTION = "(prefers-reduced-motion: reduce)";
const COARSE_POINTER = "(pointer: coarse)";

export interface ModeSnapshot {
  /** "pending" until the device has been asked: the server's HTML. */
  view: "pending" | LibraryView;
  quality: "high" | "low";
  /** The only part that follows the device live: a reader can turn reduced motion on mid-visit. */
  motion: "full" | "reduced";
  /** WebGL 2 is there: the 3D view can be offered. */
  capable: boolean;
  /** Why the page shows the view it does. */
  because: ViewReason | "failed" | null;
  /** The 3D scene failed on this page: what happened. */
  failure: string | null;
  /** The page opened on a phone (read once, with the rest). */
  phone: boolean;
  /** The reader pressed "Retry 3D" and the browser still could not draw. */
  retryFailed: boolean;
  /**
   * How many 3D scenes this page has asked for. A scene asked for again starts
   * again from the poster; the island keys what it knows about a scene's
   * progress by this number, so nothing has to be reset by hand.
   */
  scene: number;
}

export const PENDING: ModeSnapshot = {
  view: "pending",
  quality: "low",
  motion: "reduced",
  capable: true,
  because: null,
  failure: null,
  phone: false,
  retryFailed: false,
  scene: 0,
};

interface Opening {
  webgl2: boolean;
  phone: boolean;
  view: LibraryView;
  because: ViewReason;
  quality: "high" | "low";
}

let opening: Opening | null = null;
/** The view the reader chose on this page, if they have. */
let chosen: LibraryView | null = null;
/** Set when the 3D scene could not go on: its context was lost and did not come back, or it threw. Held for the page. */
let failure: string | null = null;
let retryFailed = false;
let scenes = 0;
let snapshot: ModeSnapshot = PENDING;
const listeners = new Set<() => void>();

function notify() {
  for (const l of listeners) l();
}

function storedView(): LibraryView | null {
  try {
    const v = window.localStorage.getItem(VIEW_KEY);
    return v === "3d" ? "3d" : v === "2d" || v === "list" ? "2d" : null;
  } catch {
    return null; // storage blocked: the default view
  }
}

/** Ask the device, once per page. */
export function probeDevice() {
  if (opening) return;
  const nav = navigator as Navigator & { deviceMemory?: number };
  const env = {
    webgl2: canCreateWebGL2(document),
    prefersReducedMotion: false, // motion is read live, in `readMode`
    saveData: connectionIsExpensive(),
    deviceMemoryGb: typeof nav.deviceMemory === "number" ? nav.deviceMemory : null,
    logicalCores: navigator.hardwareConcurrency || null,
    coarsePointer: window.matchMedia(COARSE_POINTER).matches,
    viewportWidth: window.innerWidth,
    phone: window.matchMedia(PHONE_QUERY).matches,
  };
  opening = { webgl2: env.webgl2, phone: env.phone, ...openingView(env, storedView()), quality: chooseRenderMode(env).quality };
  notify();
}

/** The current snapshot — the same object until something in it changes, which is what React compares. */
export function readMode(): ModeSnapshot {
  if (opening === null) return PENDING;
  const failed = failure !== null;
  const view: LibraryView = failed ? "2d" : (chosen ?? opening.view);
  const next: ModeSnapshot = {
    view: view === "3d" && !opening.webgl2 ? "2d" : view,
    quality: opening.quality,
    motion: window.matchMedia(REDUCED_MOTION).matches ? "reduced" : "full",
    capable: opening.webgl2,
    because: failed ? "failed" : chosen && opening.webgl2 ? "chosen" : opening.webgl2 ? opening.because : "no-webgl",
    failure,
    phone: opening.phone,
    retryFailed,
    scene: scenes,
  };
  const same = (Object.keys(next) as Array<keyof ModeSnapshot>).every((k) => next[k] === snapshot[k]);
  if (!same) snapshot = next;
  return snapshot;
}

export function subscribeMode(listener: () => void): () => void {
  listeners.add(listener);
  const motion = window.matchMedia(REDUCED_MOTION);
  motion.addEventListener("change", listener);
  return () => {
    listeners.delete(listener);
    motion.removeEventListener("change", listener);
  };
}

/** The reader chose a view: it applies now, and is remembered for their next visit. */
export function chooseView(view: LibraryView) {
  chosen = view;
  retryFailed = false;
  if (view === "3d") {
    // Asking for the tower is also asking a scene that failed this visit to try again — a new scene.
    failure = null;
    scenes++;
  }
  try {
    window.localStorage.setItem(VIEW_KEY, view);
  } catch {
    // Not remembered; it still applies to this visit through the notification below.
  }
  notify();
}

/** The scene could not go on. */
export function failScene(reason: string) {
  failure = reason;
  notify();
}

/**
 * "Retry 3D": ask the device again whether it can draw — a lost GPU may have
 * come back, a browser may have been given WebGL since — and start a new scene
 * if it can. Spends one GPU context, on the reader's request only.
 */
export function retryScene() {
  if (opening === null) return;
  const webgl2 = canCreateWebGL2(document);
  opening = { ...opening, webgl2 };
  if (!webgl2) {
    retryFailed = true;
    notify();
    return;
  }
  chooseView("3d");
}
