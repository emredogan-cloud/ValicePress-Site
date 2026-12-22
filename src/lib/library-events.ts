import type { AnalyticsEvent, EventProps } from "@/lib/analytics";
import type { libraryEvents } from "@/lib/db/schema";

/**
 * A library event, as a `library_events` row (see the table's comment in the
 * schema). The props arrive validated by `validateEventPayload` — PII-free,
 * short strings, finite numbers — and are mapped onto the table's columns here:
 * a value of the wrong type, or a time no page could take, is left empty
 * rather than stored wrong. The props as sent are kept beside the columns.
 */

export type LibraryEvent = Extract<AnalyticsEvent, `library_${string}`>;
export type LibraryEventRow = typeof libraryEvents.$inferInsert;

export function isLibraryEvent(event: AnalyticsEvent): event is LibraryEvent {
  return event.startsWith("library_");
}

/** Ten minutes: a timing longer than that is not a page waiting for its scene. */
const MAX_MS = 600_000;

const text = (v: EventProps[string] | undefined): string | null =>
  typeof v === "string" && v.length > 0 ? v.slice(0, 60) : null;

const whole = (v: EventProps[string] | undefined, min: number, max: number): number | null =>
  typeof v === "number" && Number.isFinite(v) && v >= min && v <= max ? Math.round(v) : null;

/** Which library — "3d" or "2d" — an event happened in, where it can be known. */
function viewOf(event: LibraryEvent, props: EventProps): "3d" | "2d" | null {
  if (props.view === "3d" || props.view === "2d") return props.view;
  switch (event) {
    case "library_mode":
      return props.renderer === "webgl" ? "3d" : props.renderer === "list" ? "2d" : null;
    case "library_ready": // the 3D scene is what became ready
    case "library_shelf_view": // shelves are counted as the 3D camera reaches them
      return "3d";
    case "library_retry": // pressed on the 2D shelves' notice
      return "2d";
    default:
      return null;
  }
}

export function toLibraryEventRow(
  event: LibraryEvent,
  props: EventProps,
  path: string | null,
  bookSlug: string | null,
): LibraryEventRow {
  return {
    event,
    view: viewOf(event, props),
    because: text(props.because),
    reason: text(props.reason),
    quality: text(props.quality),
    motion: text(props.motion),
    shelf: text(props.shelf),
    position: whole(props.position, 1, 1000),
    bookSlug,
    input: text(props.input),
    firstFrameMs: whole(props.first_frame_ms, 0, MAX_MS),
    revealedMs: whole(props.revealed_ms, 0, MAX_MS),
    via: text(props.via),
    outcome: text(props.outcome),
    props,
    path,
  };
}
