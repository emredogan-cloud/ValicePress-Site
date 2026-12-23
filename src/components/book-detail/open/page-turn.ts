import type { BookSpread } from "@/lib/open-book";

/**
 * How the book lies when it is opened as far as `at`: 0 is closed on its front, 1 the
 * first two pages, and so on; with a back there is one more, closed on its back. Between
 * two whole numbers one leaf is in the air. Plain numbers in, plain numbers out: the
 * component puts them on the elements.
 */

/** A leaf bends along this many joints. */
export const STRIPS = 9;
/** Halfway over, the free edge of a leaf is this far ahead of the middle, and its spine side as far behind. */
const LAG = 27;

export interface LeafPose {
  /** Degrees at the spine: 0 lies on the right, -180 on the left. */
  turn: number;
  /** Degrees more at every joint outwards. */
  bend: number;
  /** 0 to 1: how much a leaf in the air keeps the light from this one, on its front and on its back. */
  over: number;
  under: number;
}
export interface BookPose {
  /** 0 closed, 1 lying open. */
  open: number;
  /** In widths of a page: a closed book stands in the middle, not beside it. */
  shift: number;
  leaves: LeafPose[];
}

const part = (v: number) => Math.min(1, Math.max(0, v));
const air = (t: number) => Math.sin(Math.PI * part(t));

/** `leaves`: the two boards of the cover and the leaves between them. The boards do not bend. */
export function poseAt(at: number, leaves: number): BookPose {
  const back = leaves - 1;
  const opened = part(at);
  const closed = part(at - back);
  return {
    open: opened - closed,
    shift: (opened - 1 + closed) / 2,
    leaves: Array.from({ length: leaves }, (_, k) => {
      const t = part(at - k);
      const lag = k === 0 || k === back ? 0 : LAG * air(t);
      return { turn: lag - 180 * t, bend: (-2 * lag) / (STRIPS - 1), over: air(at - k + 1), under: air(at - k - 1) };
    }),
  };
}

/** Where the book can lie: what is written under the slider, and what is said aloud. */
export interface Stop {
  label: string;
  says: string;
}

export function stopsOf(spreads: readonly BookSpread[], back: boolean): Stop[] {
  if (spreads.length === 0) return [{ label: "Cover", says: "Closed, front cover" }];
  return [
    { label: "Cover", says: "Closed, front cover" },
    ...spreads.map(([left, right]) =>
      left && right ? { label: `${left.page}–${right.page}`, says: `Open at pages ${left.page} and ${right.page}` } : { label: `${(left ?? right)!.page}`, says: `Open at page ${(left ?? right)!.page}` },
    ),
    ...(back ? [{ label: "Back", says: "Closed, back cover" }] : []),
  ];
}

/** How much of the book lies on the left at each stop, from 0 to 1. */
export function readAt(at: number, spreads: readonly BookSpread[], back: boolean, pageCount: number | null): number {
  const marks = [0, ...spreads.map(([left, right]) => part((left ?? right)!.page / (pageCount || 300))), ...(back ? [1] : [])];
  const low = Math.min(marks.length - 1, Math.max(0, Math.floor(at)));
  const high = Math.min(marks.length - 1, low + 1);
  return marks[low]! + (marks[high]! - marks[low]!) * part(at - low);
}
