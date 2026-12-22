import { describe, expect, it } from "vitest";

import { ANALYTICS_EVENTS } from "@/lib/analytics";
import { validateEventPayload } from "@/lib/event-payload";

import { isLibraryEvent, toLibraryEventRow, type LibraryEvent } from "./library-events";

/** An event as the page sends it, through the route's own validation. */
function row(event: string, props: Record<string, unknown>, path = "/library") {
  const v = validateEventPayload({ event, props, path });
  if (!v.ok) throw new Error(v.reason);
  if (!isLibraryEvent(v.event)) throw new Error("not a library event");
  return toLibraryEventRow(v.event as LibraryEvent, v.props, v.path, v.bookSlug);
}

describe("library events, as library_events rows", () => {
  it("knows the five library events, and no other", () => {
    expect(ANALYTICS_EVENTS.filter(isLibraryEvent)).toEqual([
      "library_mode",
      "library_ready",
      "library_retry",
      "library_shelf_view",
      "library_book_open",
    ]);
    expect(isLibraryEvent("quick_view_open")).toBe(false);
  });

  it("library_mode: the renderer becomes the view, with why", () => {
    expect(row("library_mode", { renderer: "list", quality: "low", motion: "full", because: "phone" })).toMatchObject({
      event: "library_mode",
      view: "2d",
      because: "phone",
      quality: "low",
      motion: "full",
      reason: null,
      path: "/library",
    });
    expect(row("library_mode", { renderer: "webgl", quality: "high", motion: "reduced", because: "default" }).view).toBe("3d");
    expect(row("library_mode", { renderer: "list", because: "failed", reason: "context-lost" })).toMatchObject({
      view: "2d",
      because: "failed",
      reason: "context-lost",
    });
  });

  it("library_ready: the timings, in whole milliseconds", () => {
    expect(row("library_ready", { first_frame_ms: 684.4, revealed_ms: 719, via: "covers", quality: "high" })).toMatchObject({
      view: "3d",
      firstFrameMs: 684,
      revealedMs: 719,
      via: "covers",
      quality: "high",
    });
  });

  it("leaves a timing no page could take empty rather than store it", () => {
    const r = row("library_ready", { first_frame_ms: -5, revealed_ms: 9_999_999, via: "timeout" });
    expect(r.firstFrameMs).toBeNull();
    expect(r.revealedMs).toBeNull();
    expect(r.props).toEqual({ first_frame_ms: -5, revealed_ms: 9_999_999, via: "timeout" }); // kept as sent
  });

  it("library_retry, library_shelf_view and library_book_open", () => {
    expect(row("library_retry", { reason: "context-lost", outcome: "scene" })).toMatchObject({
      view: "2d",
      reason: "context-lost",
      outcome: "scene",
    });
    expect(row("library_shelf_view", { shelf: "series-tidemark", position: 2 })).toMatchObject({
      view: "3d",
      shelf: "series-tidemark",
      position: 2,
    });
    expect(row("library_book_open", { slug: "hold-short", shelf: "new", input: "touch", view: "2d" })).toMatchObject({
      view: "2d",
      bookSlug: "hold-short",
      shelf: "new",
      input: "touch",
    });
  });

  it("a prop of the wrong type stays out of its column", () => {
    const r = row("library_shelf_view", { shelf: 3, position: "2" });
    expect(r.shelf).toBeNull();
    expect(r.position).toBeNull();
  });
});
