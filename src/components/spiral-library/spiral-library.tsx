"use client";

/**
 * The spiral library, the page `/library`: the catalogue as a tower of shelves, one per
 * collection, at the end of a gothic nave. The reader comes in at the door, walks up the
 * nave by scrolling the page, and goes on down the tower.
 *
 * THIS IS THE HTML HALF, AND IT IS THE WHOLE STORE. The heading, the shelf
 * rail, every book's link, the hover card, the shelf controls and Quick View
 * are HTML; the column, the covers and the light are a WebGL picture of them
 * (`library-canvas.tsx`), loaded after the page is interactive and only on a
 * device `chooseRenderMode` gives it to. Without it — no WebGL 2, a reader
 * saving data, a context that died on this visit, or a reader who chose the
 * list — the same shelves are a list of covers, with the same links and the
 * same Quick View.
 *
 * SCROLLING IS THE PAGE'S OWN. The section is a track with a sticky stage; a
 * passive scroll listener turns how far the track has scrolled into a shelf,
 * and the camera follows. No wheel or touch event is ever cancelled, so a
 * trackpad, the keyboard, the scrollbar and Find all work, and after the last
 * shelf the page simply goes on, to the way into the full catalogue. The track
 * is short — a little over a screen for the walk and at most one more for all
 * the shelves (`trackHeightCss`) — and the rail beside the tower jumps to any
 * shelf; when the scroll comes to rest between two shelves, the camera settles
 * on the nearer.
 *
 * ONE ENTRANCE. The same picture, title and count open both views: in 3D the
 * reader walks on into it, in 2D the shelves follow under it as rows of covers.
 * So the page has one heading, whichever view it turns out to show.
 *
 * WHAT IS ON THE SHELVES is `buildLibraryShelves()`'s: the catalogue's own
 * items, one shelf per real collection, no filler. Quick View opens on the
 * book's first Amazon edition (`prefer="amazon"`) — the purchase path — and a
 * book with no Amazon edition gets no Amazon button, only its own way to buy.
 */
import { ChevronLeft, ChevronRight } from "lucide-react";
import dynamic from "next/dynamic";
import { Component, type CSSProperties, type ReactNode, useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";

import type { CatalogItem } from "@/components/catalog/catalog-item";
import { MAIN_BUTTON, SECOND_BUTTON } from "@/components/book-detail/look";
import { useBookLooks } from "@/components/books/use-book-looks";
import { QuickView } from "@/components/catalog/quick-view";
import { trackEvent } from "@/lib/analytics";
import { useOverlayOpen } from "@/lib/overlay/use-overlay";

import { CollectionRail } from "./collection-rail";
import { HoverCard } from "./hover-card";
import type { Pointer, StageRect } from "./library-canvas";
import {
  type Track,
  WALK_CSS,
  centreShowing,
  clampCentre,
  frameFor,
  frontWindow,
  initialCentre,
  progressAt,
  restingShelf,
  SETTLE_MS,
  shelfCapacity,
  stopFor,
  trackHeightCss,
  turnedCentre,
} from "./library-geometry";
import { LibraryList, type OpenVia } from "./library-list";
import { PENDING, chooseView, failScene, probeDevice, readMode, retryScene, subscribeMode } from "./library-mode";
import { LibraryPoster } from "./library-poster";
import { LibraryStrips } from "./library-strips";
import { type LibraryBook, type LibraryShelves, shelfIndexFor } from "./library-shelves";
import css from "./library.module.css";

const LibraryCanvas = dynamic(() => import("./library-canvas"), { ssr: false, loading: () => null });

const subscribeNever = () => () => {};
const readStats = () => /[?&]library-stats(=|&|$)/.test(window.location.search);

/** If the scene throws — the chunk would not load, the GPU refused a context — the list takes over. */
class SceneBoundary extends Component<{ onError: (reason: string) => void; children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  componentDidCatch(error: unknown) {
    // Short, and without "@" (module paths): `/api/events` drops a value that looks like an address.
    const what = error instanceof Error ? `${error.name} ${error.message}` : String(error);
    this.props.onError(`threw: ${what.replace(/[@:]/g, " ").slice(0, 90)}`);
  }
  render() {
    return this.state.failed ? null : this.props.children;
  }
}

/* -------------------------------------------------------------------------- */
/* The island                                                                 */
/* -------------------------------------------------------------------------- */

/** How far a scene on the page has come — see `progressOf` in the island. */
interface SceneProgress {
  scene: number;
  ready: boolean;
  revealed: boolean;
  faded: boolean;
}
const freshScene = (scene: number): SceneProgress => ({ scene, ready: false, revealed: false, faded: false });
const sceneOf = (p: SceneProgress, scene: number): SceneProgress => (p.scene === scene ? p : freshScene(scene));

/** Stage edge, in px, a hover card keeps clear of. */
const CARD_MARGIN = 16;
/**
 * After the scene's first frame, how long the poster waits for the front
 * covers before handing over anyway — a cover that will not come must not
 * keep the reader on a picture.
 */
const REVEAL_WAIT_MS = 5000;

declare global {
  interface Window {
    /** With `?library-stats`: when the scene drew its first frame and when it replaced the poster, ms after the island mounted. */
    __libraryTimings?: { firstFrame: number | null; revealed: number | null; via: "covers" | "timeout" | null };
  }
}

/** The track as it stands on the page: where it begins to scroll under the stage, and what its scroll is made of. */
function measureTrack(track: HTMLElement, stage: HTMLElement, walk: HTMLElement, shelves: number): Track & { top: number; travel: number } {
  const stickyTop = parseFloat(getComputedStyle(stage).top) || 0;
  const travel = track.offsetHeight - stage.offsetHeight;
  return {
    top: track.getBoundingClientRect().top + window.scrollY - stickyTop,
    travel,
    walk: walk.offsetHeight,
    segment: Math.max(1, (travel - walk.offsetHeight) / Math.max(1, shelves - 1)),
  };
}

/** Where the reader is: at the nave's door, on the way to the tower, or at its shelves. */
type Place = "door" | "way" | "shelves";
/** How much of the walk the title stays for. */
const DOORSTEP = 0.1;

export function SpiralLibrary({ library }: { library: LibraryShelves }) {
  const { shelves, crossShelfCategories, unshelved } = library;
  const mode = useSyncExternalStore(subscribeMode, readMode, () => PENDING);
  const { quality, motion } = mode;
  const pending = mode.view === "pending";
  const webgl = mode.view === "3d";
  const listMode = mode.view === "2d";
  /** For analytics and the browser tests: the names the library has always reported. */
  const renderer = webgl ? "webgl" : listMode ? "list" : "pending";
  const reduced = motion === "reduced";
  const stats = useSyncExternalStore(subscribeNever, readStats, () => false);
  const overlayOpen = useOverlayOpen();

  const trackRef = useRef<HTMLDivElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const walkRef = useRef<HTMLDivElement>(null);
  const posterRef = useRef<HTMLImageElement>(null);
  const cardRef = useRef<HTMLDivElement>(null);
  const progressRef = useRef(-1);
  const invalidateRef = useRef<(() => void) | null>(null);
  const hoverTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const sectionRef = useRef<HTMLElement>(null);
  const reportedRenderer = useRef<string | null>(null);
  const hashHandled = useRef(false);
  /** A shelf named in the address on arrival, waiting for the track to have its full height. */
  const arrivalRef = useRef<number | null>(null);
  const seenShelves = useRef(new Set<string>());
  const movedFromStart = useRef(false);

  const [stage, setStage] = useState<{ width: number; height: number } | null>(null);
  const [place, setPlace] = useState<Place>("door");
  /** The shelf in front; null while the reader is still in the nave. */
  const [active, setActive] = useState<number | null>(null);
  const [turns, setTurns] = useState<Record<number, number>>({});
  const [hovered, setHovered] = useState<string | null>(null);
  const [focused, setFocused] = useState<string | null>(null);
  const [highlight, setHighlight] = useState<string | null>(null);
  const [selected, setSelected] = useState<CatalogItem | null>(null);
  const { looks, fetchLooks } = useBookLooks();
  /**
   * How far the scene now on the page has come: it has drawn a frame
   * (`ready`), it has replaced the poster (`revealed`: its front covers are in,
   * or `REVEAL_WAIT_MS` passed), the poster has finished fading (`faded`). Kept
   * with the number of the scene it is about, so a scene asked for again starts
   * from the poster.
   */
  const [progressOf, setProgressOf] = useState<SceneProgress>(() => freshScene(0));
  const sceneNo = mode.scene;
  const shown = progressOf.scene === sceneNo ? progressOf : freshScene(sceneNo);
  const { ready, revealed } = shown;
  const sceneStartedAt = useRef(0);
  const firstFrameAt = useRef<number | null>(null);
  const reportedScene = useRef<number | null>(null);
  const [announcement, setAnnouncement] = useState("");

  const frame = useMemo(() => (stage ? frameFor(stage.width, stage.height) : null), [stage]);
  const capacity = frame ? shelfCapacity(frame) : 5;
  const centres = useMemo(
    () =>
      shelves.map((s, i) =>
        clampCentre(s.books.length, capacity, turns[i] ?? initialCentre(s.books.length, capacity)),
      ),
    [shelves, capacity, turns],
  );

  /**
   * Every copy on the tower by its key (`LibraryBook.key`), with the shelf it
   * stands on and its place there. A book on the New shelf has two copies — two
   * entries, one book.
   */
  const placed = useMemo(() => {
    const map = new Map<string, { book: LibraryBook; shelf: number; index: number }>();
    shelves.forEach((s, shelf) => s.books.forEach((book, index) => map.set(book.key, { book, shelf, index })));
    return map;
  }, [shelves]);

  /** The books themselves, each once: by slug. */
  const titles = useMemo(() => {
    const map = new Map<string, LibraryBook>();
    for (const { book } of placed.values()) if (!map.has(book.item.slug)) map.set(book.item.slug, book);
    return map;
  }, [placed]);

  const total = titles.size + unshelved.length;
  const collections = useMemo(
    () =>
      crossShelfCategories.map((category) => ({
        category,
        count: [...titles.values()].filter((b) => b.categorySlugs.includes(category.slug)).length,
      })),
    [crossShelfCategories, titles],
  );

  // ---- a visit: the device asked once per page, after paint --------------------
  useEffect(() => {
    probeDevice();
  }, []);

  // ---- a scene asked for: its clock starts ------------------------------------
  useEffect(() => {
    if (!webgl) return;
    sceneStartedAt.current = performance.now();
    firstFrameAt.current = null;
  }, [webgl, sceneNo]);

  // ---- the poster gives way: the front covers are in, or the wait is over ----
  useEffect(() => {
    if (!ready || revealed) return;
    const t = setTimeout(() => setProgressOf((p) => ({ ...sceneOf(p, sceneNo), revealed: true })), REVEAL_WAIT_MS);
    return () => clearTimeout(t);
  }, [ready, revealed, sceneNo]);

  // ---- how long it took, once per scene --------------------------------------
  useEffect(() => {
    if (!revealed || firstFrameAt.current === null || reportedScene.current === sceneNo) return;
    reportedScene.current = sceneNo;
    const revealedAfter = Math.round(performance.now() - sceneStartedAt.current);
    const via = revealedAfter - firstFrameAt.current >= REVEAL_WAIT_MS - 50 ? "timeout" : "covers";
    if (stats) {
      window.__libraryTimings = {
        firstFrame: Math.round(sceneStartedAt.current + firstFrameAt.current),
        revealed: Math.round(sceneStartedAt.current + revealedAfter),
        via,
      };
    }
    trackEvent("library_ready", { first_frame_ms: firstFrameAt.current, revealed_ms: revealedAfter, via, quality });
  }, [revealed, sceneNo, stats, quality]);

  // ---- the mode, reported once per renderer --------------------------------
  useEffect(() => {
    if (pending || reportedRenderer.current === renderer) return;
    reportedRenderer.current = renderer;
    trackEvent("library_mode", {
      renderer,
      quality,
      motion,
      ...(mode.because ? { because: mode.because } : {}),
      ...(mode.failure ? { reason: mode.failure } : {}),
    });
  }, [pending, renderer, quality, motion, mode.because, mode.failure]);

  // ---- scroll → shelf --------------------------------------------------------
  useEffect(() => {
    if (!webgl) return;
    const track = trackRef.current;
    const stageEl = stageRef.current;
    const walkEl = walkRef.current;
    if (!track || !stageEl || !walkEl) return;
    const count = shelves.length;
    let at = { top: 0, travel: 0, walk: 1, segment: 1 };
    let settle: ReturnType<typeof setTimeout> | undefined;
    let touching = false;

    const update = () => {
      const into = window.scrollY - at.top;
      const p = progressAt(into, at, count);
      progressRef.current = p;
      invalidateRef.current?.();
      const shelf = restingShelf(p);
      setActive(shelf);
      setPlace(shelf !== null ? "shelves" : p < DOORSTEP - 1 ? "door" : "way");
      // Until the scene is there to walk through, its photograph comes nearer.
      const picture = posterRef.current;
      if (picture && !reduced) picture.style.transform = p >= 0 ? "scale(3)" : `scale(${(1 + 2 * (1 + p) ** 2).toFixed(3)})`;
      // A shelf is a short scroll: a scroll that comes to rest between two
      // leaves the camera on the nearer, not halfway down the column — and the
      // page on that shelf's stop, so the next wheel notch starts from a shelf
      // (`library-geometry.ts`). Only inside the track, where the stage is
      // pinned and the correction cannot be seen; never under a finger. In the
      // nave the reader may stand wherever they stop.
      clearTimeout(settle);
      if (shelf !== null && p !== shelf) {
        settle = setTimeout(() => {
          const nearest = restingShelf(progressRef.current);
          if (nearest === null) return;
          progressRef.current = nearest;
          invalidateRef.current?.();
          const now = window.scrollY - at.top;
          if (touching || now <= 0 || now >= at.travel) return;
          window.scrollTo({ top: at.top + stopFor(nearest, at), behavior: "instant" });
        }, SETTLE_MS);
      }
    };
    const touchDown = () => {
      touching = true;
    };
    const touchUp = (e: TouchEvent) => {
      touching = e.touches.length > 0;
    };
    // Measured by the observer — which also fires once as soon as it starts.
    const observer = new ResizeObserver(() => {
      at = measureTrack(track, stageEl, walkEl, count);
      const width = stageEl.clientWidth;
      const height = stageEl.clientHeight;
      setStage((s) => (s && s.width === width && s.height === height ? s : { width, height }));
      // A shelf from the address goes in once the track is tall enough to have
      // a stop for it — which can be a frame after the track is told its height.
      const arrival = arrivalRef.current;
      if (arrival !== null && at.travel > 0) {
        arrivalRef.current = null;
        window.scrollTo({ top: at.top + stopFor(arrival, at), behavior: "instant" });
      }
      update();
    });
    observer.observe(track);
    observer.observe(stageEl);
    // The walk gets its length in the same render, but under reduced motion a hair's breadth later: `globals.css` gives
    // every change of a size a transition of a hundredth of a millisecond there.
    observer.observe(walkEl);
    window.addEventListener("scroll", update, { passive: true });
    window.addEventListener("touchstart", touchDown, { passive: true });
    window.addEventListener("touchend", touchUp, { passive: true });
    window.addEventListener("touchcancel", touchUp, { passive: true });
    return () => {
      clearTimeout(settle);
      observer.disconnect();
      window.removeEventListener("scroll", update);
      window.removeEventListener("touchstart", touchDown);
      window.removeEventListener("touchend", touchUp);
      window.removeEventListener("touchcancel", touchUp);
    };
  }, [webgl, reduced, shelves.length]);

  /** Scroll the page so shelf `i` is in front. */
  const goToShelf = useCallback(
    (i: number, smooth: boolean) => {
      const behavior: ScrollBehavior = smooth && !reduced ? "smooth" : "instant";
      if (listMode) {
        document.getElementById(`shelf-${shelves[i]?.category.slug}`)?.scrollIntoView({ behavior, block: "start" });
        return;
      }
      const [track, stageEl, walkEl] = [trackRef.current, stageRef.current, walkRef.current];
      if (!track || !stageEl || !walkEl) return;
      const at = measureTrack(track, stageEl, walkEl, shelves.length);
      window.scrollTo({ top: at.top + stopFor(i, at), behavior });
    },
    [listMode, reduced, shelves],
  );

  /** A shelf chosen on the rail: go there, and put it in the address so the view can be shared. */
  const onShelf = useCallback(
    (i: number) => {
      goToShelf(i, true);
      const slug = shelves[i]?.category.slug;
      if (slug) window.history.replaceState(window.history.state, "", `#shelf-${slug}`);
    },
    [goToShelf, shelves],
  );

  // ---- a #shelf-<slug> typed or followed while the page is open --------------
  useEffect(() => {
    if (pending) return;
    const onHash = () => {
      const slug = decodeURIComponent(window.location.hash.replace(/^#shelf-/, ""));
      const i = shelfIndexFor(shelves, slug);
      if (i >= 0) goToShelf(i, true);
    };
    window.addEventListener("hashchange", onHash);
    return () => window.removeEventListener("hashchange", onHash);
  }, [pending, shelves, goToShelf]);

  // ---- arriving at /library#shelf-<slug> --------------------------------------
  useEffect(() => {
    if (pending || hashHandled.current) return;
    hashHandled.current = true;
    const slug = decodeURIComponent(window.location.hash.replace(/^#shelf-/, ""));
    const i = shelfIndexFor(shelves, slug);
    if (i < 0) return;
    if (listMode) goToShelf(i, false);
    else arrivalRef.current = i; // the track's observer takes it from here
  }, [pending, listMode, shelves, goToShelf]);

  // ---- arriving at a shelf: said aloud, and counted once ---------------------
  useEffect(() => {
    if (!webgl) return;
    if (active === null) {
      movedFromStart.current = true;
      return;
    }
    if (active !== 0) movedFromStart.current = true;
    const shelf = shelves[active];
    if (!shelf) return;
    const t = setTimeout(() => {
      if (movedFromStart.current) {
        setAnnouncement(`${shelf.category.name}, ${shelf.books.length} ${shelf.books.length === 1 ? "book" : "books"}`);
      }
      if (!seenShelves.current.has(shelf.category.slug)) {
        seenShelves.current.add(shelf.category.slug);
        trackEvent("library_shelf_view", { shelf: shelf.category.slug, position: active + 1 });
      }
    }, 700);
    return () => clearTimeout(t);
  }, [active, webgl, shelves]);

  // ---- choosing a book -------------------------------------------------------
  const open = useCallback(
    (key: string, via: Pointer | OpenVia) => {
      const entry = placed.get(key);
      if (!entry) return;
      clearTimeout(hoverTimer.current);
      setHovered(null);
      // Chosen on the canvas: focus the copy's own link first, so Quick View
      // hands focus back to it when it closes.
      if (via !== "keyboard") document.getElementById(`library-book-${key}`)?.focus({ preventScroll: true });
      fetchLooks();
      setSelected(entry.book.item);
      trackEvent("library_book_open", {
        slug: entry.book.item.slug,
        shelf: shelves[entry.shelf].category.slug,
        input: via,
        view: webgl ? "3d" : "2d",
      });
    },
    [placed, shelves, fetchLooks, setSelected, webgl],
  );

  const onHover = useCallback((slug: string | null, pointer: Pointer) => {
    if (pointer === "touch") return; // a finger has no hover; a tap opens the book
    clearTimeout(hoverTimer.current);
    hoverTimer.current = setTimeout(() => setHovered(slug), slug ? 120 : 80);
  }, []);
  useEffect(() => () => clearTimeout(hoverTimer.current), []);

  /** The scene says where the hovered cover is; the card stands beside it, on whichever side has room. */
  const onHoverRect = useCallback((rect: StageRect | null) => {
    const card = cardRef.current;
    const stageEl = stageRef.current;
    if (!card || !stageEl) return;
    if (!rect) {
      card.style.visibility = "hidden";
      return;
    }
    const sw = stageEl.clientWidth;
    const sh = stageEl.clientHeight;
    const cw = card.offsetWidth;
    const ch = card.offsetHeight;
    let left = rect.left + rect.width + CARD_MARGIN;
    if (left + cw > sw - CARD_MARGIN) left = rect.left - cw - CARD_MARGIN;
    left = Math.max(CARD_MARGIN, Math.min(sw - cw - CARD_MARGIN, left));
    const top = Math.max(CARD_MARGIN, Math.min(sh - ch - CARD_MARGIN, rect.top + rect.height / 2 - ch / 2));
    card.style.transform = `translate3d(${Math.round(left)}px, ${Math.round(top)}px, 0)`;
    card.style.visibility = "visible";
  }, []);

  const onFocusBook = useCallback(
    (shelf: number, index: number, slug: string, visible: boolean) => {
      // Focus put back after a dialog, or after a click, is not the keyboard moving.
      if (!visible) return;
      setFocused(slug);
      const count = shelves[shelf].books.length;
      setTurns((t) => {
        const current = clampCentre(count, capacity, t[shelf] ?? initialCentre(count, capacity));
        const next = centreShowing(count, capacity, current, index);
        return next === current ? t : { ...t, [shelf]: next };
      });
      if (webgl && restingShelf(progressRef.current) !== shelf) goToShelf(shelf, false);
    },
    [shelves, capacity, webgl, goToShelf],
  );
  const onBlurBook = useCallback(() => setFocused(null), []);

  const onTurn = useCallback((shelf: number, centre: number) => setTurns((t) => ({ ...t, [shelf]: centre })), []);

  const turnActive = (direction: 1 | -1) => {
    if (active === null) return;
    const count = shelves[active].books.length;
    setTurns((t) => ({ ...t, [active]: turnedCentre(count, capacity, centres[active], direction) }));
  };

  /** From the door. The button stays behind, so the focus goes along: the next Tab is at the shelves. */
  const walkIn = () => {
    stageRef.current?.focus({ preventScroll: true });
    goToShelf(0, true);
  };

  const onHighlight = (slug: string | null) => {
    setHighlight(slug);
    if (!slug) return;
    // To the first shelf, from the top, that holds one of its books; that book to the front.
    for (const [i, s] of shelves.entries()) {
      const j = s.books.findIndex((b) => b.categorySlugs.includes(slug));
      if (j === -1) continue;
      setTurns((t) => ({ ...t, [i]: centreShowing(s.books.length, capacity, centres[i], j) }));
      goToShelf(i, true);
      return;
    }
  };

  const onFailure = useCallback((reason: string) => failScene(reason), []);
  const onReady = useCallback(() => {
    firstFrameAt.current = Math.round(performance.now() - sceneStartedAt.current);
    setProgressOf((p) => ({ ...sceneOf(p, sceneNo), ready: true }));
  }, [sceneNo]);
  const onCoversReady = useCallback(() => setProgressOf((p) => ({ ...sceneOf(p, sceneNo), revealed: true })), [sceneNo]);
  const onPosterFaded = useCallback(() => setProgressOf((p) => ({ ...sceneOf(p, sceneNo), faded: true })), [sceneNo]);
  const onInvalidate = useCallback((invalidate: () => void) => {
    invalidateRef.current = invalidate;
  }, []);

  const railShelves = useMemo(
    () => shelves.map((s) => ({ category: s.category, count: s.books.length, kind: s.kind })),
    [shelves],
  );
  const activeShelf = active === null ? undefined : shelves[active];
  const front = active !== null && activeShelf ? frontWindow(activeShelf.books.length, capacity, centres[active]) : null;
  const turnable = webgl && revealed && activeShelf !== undefined && activeShelf.books.length > capacity;
  const hoveredBook = hovered ? (placed.get(hovered)?.book ?? null) : null;

  /** The tower in 3D or the shelves in 2D: one control, in the entrance's corner in both views. */
  const viewSwitch = (
    <div
      role="group"
      aria-label="Show the library as"
      className="pointer-events-auto inline-flex shrink-0 rounded-[3px_3px_12px_3px] bg-[rgb(5_24_28/0.72)] p-1"
    >
      {(
        [
          { view: "3d", label: "3D", name: "3D view" },
          { view: "2d", label: "2D", name: "2D view" },
        ] as const
      ).map((option) => {
        // Before the device is known neither is marked: the page is about to choose.
        const on = !pending && option.view === mode.view;
        const unavailable = option.view === "3d" && !mode.capable;
        return (
          <button
            key={option.view}
            type="button"
            aria-label={option.name}
            aria-pressed={on}
            disabled={unavailable}
            onClick={() => {
              if (on) return;
              chooseView(option.view);
              // Once the other view has rendered, start it from its top.
              requestAnimationFrame(() => sectionRef.current?.scrollIntoView({ block: "start" }));
            }}
            className={`min-h-11 min-w-12 rounded-[2px_2px_10px_2px] px-3 text-[1rem] font-bold transition-colors disabled:cursor-not-allowed disabled:opacity-40 ${
              on ? "bg-[rgb(247_239_221)] text-[rgb(9_44_50)]" : "hover:bg-white/15"
            }`}
          >
            {option.label}
          </button>
        );
      })}
    </div>
  );

  /**
   * Why the 3D view is not on, when it should have been: the scene failed on
   * this page, or a browser that is not a phone's has no WebGL 2. Said in so
   * many words, with a way to try again — never a silent drop to 2D. (A phone
   * opens on 2D by design, and a reader who chose 2D knows why.)
   */
  const unavailable =
    mode.because === "failed" || (mode.because === "no-webgl" && !mode.phone) ? (
      <div role="status" data-library-notice="" className="flex flex-wrap items-center gap-x-5 gap-y-3 px-[var(--gutter)] pt-8">
        <p className="max-w-[60ch]">
          {mode.retryFailed
            ? "Still no 3D in this browser. The shelves below hold every book."
            : mode.because === "failed"
              ? "The 3D library stopped working in this browser, so the shelves are shown in 2D."
              : "This browser could not open the 3D library, so the shelves are shown in 2D."}
        </p>
        <button
          type="button"
          onClick={() => {
            const before = mode.failure ?? "no-webgl";
            retryScene();
            trackEvent("library_retry", { reason: before, outcome: readMode().view === "3d" ? "scene" : "no-webgl" });
          }}
          className={SECOND_BUTTON}
        >
          Retry 3D
        </button>
      </div>
    ) : null;

  const turnButton = (direction: 1 | -1, disabled: boolean) => (
    <button
      type="button"
      onClick={() => turnActive(direction)}
      disabled={disabled}
      aria-label={`Turn ${activeShelf?.category.name ?? "the shelf"} to ${direction === 1 ? "later" : "earlier"} books`}
      className="flex h-11 w-11 items-center justify-center rounded-[2px_2px_10px_2px] transition-colors hover:bg-white/15 disabled:opacity-30"
    >
      {direction === 1 ? <ChevronRight aria-hidden className="h-5 w-5" /> : <ChevronLeft aria-hidden className="h-5 w-5" />}
    </button>
  );

  const rail = (layout: "column" | "chips") => (
    <CollectionRail
      shelves={railShelves}
      collections={collections}
      active={active}
      highlight={highlight}
      onShelf={onShelf}
      onHighlight={onHighlight}
      layout={layout}
    />
  );

  return (
    <section
      ref={sectionRef}
      aria-labelledby="library-title"
      data-holds-popup
      // What the library is doing, for the browser tests: pending (server HTML), loading (the still picture), ready
      // (the live scene has taken its place) or list (the 2D view).
      data-library={pending ? "pending" : listMode ? "list" : revealed ? "ready" : "loading"}
      // Why the 2D view, for the tests and the console; and, when the scene failed on this visit, what happened.
      data-library-because={listMode ? (mode.because ?? undefined) : undefined}
      data-library-reason={listMode ? (mode.failure ?? undefined) : undefined}
      className="relative scroll-mt-[calc(4.5rem+1px)]"
    >
      <a
        href="#library-end"
        className="sr-only z-40 rounded-[3px_3px_14px_3px] bg-ink font-bold text-on-ink focus:not-sr-only focus:absolute focus:left-[var(--gutter)] focus:top-4 focus:px-6 focus:py-3"
      >
        Skip the shelves
      </a>
      <div
        ref={trackRef}
        data-library-track=""
        data-view={mode.view}
        className={css.track}
        style={{ "--track": trackHeightCss(shelves.length) } as CSSProperties}
      >
        {/* As tall as the walk from the door is long: what the scroll is measured by. */}
        <div ref={walkRef} aria-hidden data-library-walk="" className="pointer-events-none absolute left-0 top-0 w-px" style={{ height: webgl ? WALK_CSS : 0 }} />
        <div ref={stageRef} tabIndex={-1} role="group" aria-label="The nave and its shelves" data-place={webgl ? place : "door"} className={`${css.stage} focus:outline-none`}>
          {/* The first view as a photograph, from the server's HTML on, until the live one can show the same. */}
          {!(webgl && revealed && (reduced || shown.faded)) ? (
            <LibraryPoster ref={posterRef} shown={!(webgl && revealed)} instant={reduced} onFaded={onPosterFaded} />
          ) : null}

          {webgl ? (
            <SceneBoundary onError={onFailure}>
              <div
                className={`absolute inset-0 ${reduced ? "" : "transition-opacity duration-700 ease-out"} ${
                  revealed ? "opacity-100" : "pointer-events-none opacity-0"
                }`}
              >
                <LibraryCanvas
                  shelves={shelves}
                  quality={quality === "high" ? "high" : "low"}
                  motion={reduced ? "reduced" : "full"}
                  progress={progressRef}
                  centres={centres}
                  capacity={capacity}
                  hovered={overlayOpen ? null : hovered}
                  focused={focused}
                  highlight={highlight}
                  stats={stats}
                  onHover={onHover}
                  onOpen={open}
                  onTurn={onTurn}
                  onHoverRect={onHoverRect}
                  onReady={onReady}
                  onCoversReady={onCoversReady}
                  onFailure={onFailure}
                  onInvalidate={onInvalidate}
                />
              </div>
            </SceneBoundary>
          ) : null}

          <div aria-hidden className={`${css.shade} ${css.atDoor}`} />
          <div className="pointer-events-none absolute inset-x-0 bottom-0 px-[var(--gutter)] pb-[clamp(1.5rem,5.5svh,3.5rem)]">
            <div className={css.atDoor}>
              <h1 id="library-title" className="font-serif text-[clamp(3.25rem,8.2vw,7.75rem)] font-semibold leading-[0.94] tracking-[-0.03em]">
                The library
              </h1>
              <p className="mt-3 max-w-[32ch] text-[clamp(1.125rem,1.45vw,1.375rem)] leading-[1.45] text-pretty sm:mt-4">
                {total} books stand on {shelves.length} shelves, in a tower at the end of the nave.
              </p>
              <div className={`${css.walking} pt-6`}>
                <button type="button" onClick={walkIn} className={`${MAIN_BUTTON} pointer-events-auto`}>
                  Walk to the shelves
                </button>
              </div>
            </div>
          </div>

          {webgl ? (
            <div className={`${css.atShelves} pointer-events-none absolute inset-0`}>
              <div aria-hidden className={`${css.railGround} absolute inset-y-0 left-0 hidden w-[calc(var(--gutter)+19.5rem)] lg:block`} />
              <div aria-hidden className={`${css.chipsGround} absolute inset-x-0 top-0 h-44 lg:hidden`} />
              <div className="absolute left-[var(--gutter)] top-6 hidden lg:block">{rail("column")}</div>
              <div className="absolute inset-x-0 top-[4.5rem] lg:hidden">{rail("chips")}</div>
            </div>
          ) : null}

          <div className="pointer-events-none absolute right-[var(--gutter)] top-3 flex flex-col items-end gap-2 sm:top-5">
            {viewSwitch}
            {/* The picture is not yet the library: until the scene has taken over, a quiet line says so. Small, so it
                never becomes the page's largest paint. */}
            {webgl && !revealed ? (
              <p aria-hidden data-library-overlay="" className="rounded-[2px_2px_10px_2px] bg-[rgb(5_24_28/0.72)] px-3 py-1 text-[0.9375rem]">
                Opening the 3D view
              </p>
            ) : null}
          </div>

          {turnable && front && activeShelf ? (
            // Clear of the bottom 88 px a phone gives the assistant's launcher.
            <div className="absolute bottom-[6.5rem] left-1/2 flex -translate-x-1/2 items-center gap-2 rounded-[3px_3px_14px_3px] bg-[rgb(5_24_28/0.8)] p-1 sm:bottom-6">
              {turnButton(-1, front.first === 0)}
              <p className="min-w-[6.5rem] text-center tabular-nums" aria-live="polite">
                {front.first + 1}–{front.last + 1} of {activeShelf.books.length}
              </p>
              {turnButton(1, front.last === activeShelf.books.length - 1)}
            </div>
          ) : null}

          {webgl ? <HoverCard ref={cardRef} book={overlayOpen ? null : hoveredBook} /> : null}

          {listMode ? null : (
            <LibraryList shelves={shelves} presentation="index" onOpen={open} onFocusBook={onFocusBook} onBlurBook={onBlurBook} />
          )}
          <p className="sr-only" aria-live="polite">
            {announcement}
          </p>
        </div>
      </div>

      {/* The library in 2D: the shelves by name, which stay in reach, and a row of covers for each. Before the page
          knows its device, a phone is shown this and a wide screen the track above (`library.module.css`). */}
      {webgl ? null : (
        <div className={css.flat} data-view={mode.view} data-library-flat="">
          {pending ? null : unavailable}
          <div className="sticky top-[calc(4.5rem+1px)] z-20 bg-ground/92 py-3 backdrop-blur-sm">
            <CollectionRail
              shelves={railShelves}
              collections={collections}
              active={null}
              highlight={highlight}
              onShelf={onShelf}
              onHighlight={setHighlight}
              collectionsAs="links"
              layout="chips"
            />
          </div>
          <LibraryStrips shelves={shelves} onOpen={open} />
        </div>
      )}

      <QuickView
        key={selected?.slug ?? "library-quick-view-closed"}
        book={selected}
        look={selected ? looks?.[selected.slug] : undefined}
        onClose={() => setSelected(null)}
        prefer="amazon"
        source="library"
      />
    </section>
  );
}
