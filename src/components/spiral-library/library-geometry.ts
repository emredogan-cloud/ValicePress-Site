/**
 * Where everything in the spiral library stands, as arithmetic.
 *
 * The scene (`scene/*`) draws what these functions say and the page
 * (`spiral-library.tsx`) scrolls by them, so the two cannot disagree about which
 * shelf is in front of the reader. Nothing here touches a DOM or a GPU.
 *
 * UNITS. 1 = one cover's height. Proportions come from the reference picture
 * (`AUDIT/SPIRAL-LIBRARY-PHASE-1-FOUNDATION-AND-IMPLEMENTATION-PLAN.md` §3): its
 * column is about 4.4 cover heights across and its tiers about 1.3 cover
 * heights apart.
 *
 * THE SPIRAL. Each shelf's books are centred a little further round the column
 * than the shelf above's, and the camera turns with them as it descends — so a
 * reader at any shelf sees that shelf's books in front, and the runs above and
 * below wind away round the column.
 */

/** Gap between a shelf's cover tops and the band that carries its name. */
const GAP_ABOVE_BOOKS = 0.08;
/** The band above each shelf (dark wood, the collection's name in gold). */
export const BAND_HEIGHT = 0.24;
/** One shelf to the next, book centre to book centre: a cover, the gap above it, the band. */
export const TIER_PITCH = 1 + GAP_ABOVE_BOOKS + BAND_HEIGHT;

export const RADIUS = {
  /** The column's core, behind the books. */
  core: 1.78,
  /** The front face of a cover. */
  books: 2.0,
  /** The shelf board's outer edge. */
  board: 2.14,
  /** The name band, standing proud of everything below it. */
  band: 2.25,
} as const;

/** A book's depth: the page block behind the cover. */
export const BOOK_DEPTH = 0.13;
/** The widest cover in the catalogue is 2:3. Every slot is that wide, so a ring turns by whole books. */
export const SLOT_WIDTH = 2 / 3;
const BOOK_GAP = 0.075;
/** Angle between neighbouring books on a ring. */
export const BOOK_STEP = (SLOT_WIDTH + BOOK_GAP) / RADIUS.books;
/** How much further round the column each shelf's books are centred than the shelf above's. */
export const SPIRAL_STEP = (12 * Math.PI) / 180;

/** Height of shelf `index`'s cover centres. Shelf 0 is the top. */
export function shelfY(index: number): number {
  return -index * TIER_PITCH;
}

/** Where shelf `index` faces the reader, round the column (radians). */
export function shelfAzimuth(index: number): number {
  return index * SPIRAL_STEP;
}

/**
 * The centre height of band `index`. Band i hangs above shelf i and carries its
 * name; band `shelfCount` is the last shelf's floor. Each band's top is the
 * board the shelf below it stands on.
 */
export function bandY(index: number): number {
  return shelfY(index) + 0.5 + GAP_ABOVE_BOOKS + BAND_HEIGHT / 2;
}

/**
 * Where book `j` of a shelf stands round the column, when the book at index
 * `centre` is in front. `centre` may be fractional while the ring is turning.
 */
export function bookAzimuth(shelf: number, j: number, centre: number): number {
  return shelfAzimuth(shelf) + (j - centre) * BOOK_STEP;
}

/* ------------------------------------------------------------- the camera */

/** Where the reader stands for a given stage size. */
export interface CameraFrame {
  /** Vertical field of view, degrees. */
  fov: number;
  /** From the column's axis to the camera. */
  distance: number;
  /** Share of the stage's width the column takes (above 1: it runs past both edges). */
  columnShare: number;
  /** Height of the slice of column in view, at the column's front. */
  visibleHeight: number;
  /** Half the width in view at the books' front face. */
  halfWidthAtBooks: number;
  /** How far down the stage (0 = top, 1 = bottom) the shelf in front stands. */
  shelfAt: number;
}

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

/** Wide stages (the reference is 1.85:1) and phone portrait (about 0.5:1). Between them, it blends. */
const WIDE_ASPECT = 1.6;
const TALL_ASPECT = 0.6;

/**
 * How far away the camera stands, and how wide its lens is, for a stage of
 * `width` × `height` CSS pixels.
 *
 * On a wide screen the column takes 40 % of the width, as in the reference: a
 * monument with the room round it. On a phone held upright that would make a
 * cover 30 px wide, so the camera comes in until the column runs past both
 * edges and the three covers in front are big enough to read and to tap.
 */
export function frameFor(width: number, height: number): CameraFrame {
  const aspect = width / Math.max(1, height);
  const t = clamp((WIDE_ASPECT - aspect) / (WIDE_ASPECT - TALL_ASPECT), 0, 1);
  const columnShare = lerp(0.4, 1.25, t);
  const fov = lerp(30, 38, t);
  // A wide screen keeps its headings in a corner, so the shelf can stand high,
  // with the tiers below it in view; a phone's heading spans the top.
  const shelfAt = lerp(0.4, 0.46, t);
  const tanHalfV = Math.tan((fov * Math.PI) / 360);
  const tanHalfH = tanHalfV * aspect;
  // A cylinder's outline is where a line of sight grazes it — at half-angle
  // asin(R / D) from the axis, BEHIND its front face. Measuring the width at the
  // front face instead draws a "40 %" column at 34 %.
  const distance = RADIUS.band / Math.sin(Math.atan(columnShare * tanHalfH));
  return {
    fov,
    distance,
    columnShare,
    visibleHeight: 2 * (distance - RADIUS.band) * tanHalfV,
    halfWidthAtBooks: (distance - RADIUS.books) * tanHalfH,
    shelfAt,
  };
}

/** The camera's eye stands this far above the cover centres of the shelf it is at: a reader's eye, a little above the books. */
export const EYE_ABOVE_SHELF = 0.22;

/**
 * The camera at scroll progress `p` (0 = the top shelf, n − 1 = the last). It
 * tilts down just enough to put the shelf's cover centres at `frame.shelfAt` of
 * the stage's height.
 */
export function cameraAt(p: number, frame: CameraFrame): { x: number; y: number; z: number; lookY: number } {
  const azimuth = p * SPIRAL_STEP;
  const y = shelfY(p) + EYE_ABOVE_SHELF;
  const tanHalfV = Math.tan((frame.fov * Math.PI) / 360);
  const below = Math.atan(-EYE_ABOVE_SHELF / (frame.distance - RADIUS.books));
  const pitch = below - Math.atan(2 * (0.5 - frame.shelfAt) * tanHalfV);
  return {
    x: frame.distance * Math.sin(azimuth),
    y,
    z: frame.distance * Math.cos(azimuth),
    lookY: y + frame.distance * Math.tan(pitch),
  };
}

/* --------------------------------------------------------- the way in */

/**
 * THE WALK. The tower stands in a round hall at the end of a nave, and the page opens at
 * the nave's door. Progress is −1 at the door and 0 at the top shelf; the reader walks
 * straight down the middle, at the height of the eye that later looks at the shelf.
 */

/** From the tower's axis to the reader at the door. */
export const DOOR_DISTANCE = 41;
/** At the door the reader looks a little up, into the vault. */
const DOOR_PITCH = (3.4 * Math.PI) / 180;

/**
 * The still picture of the first view (`library-poster.tsx`) is laid over the stage as
 * `object-fit: cover`. The lens at the door does the same sum, so the live scene takes
 * the picture's place without a jump: `aspect` and `fov` are the picture's own.
 */
export const DOOR_VIEW = {
  wide: { aspect: 1920 / 920, fov: 41 },
  tall: { aspect: 824 / 1240, fov: 58 },
} as const;

/** The lens at the door for a stage of that shape, in degrees. `tall`: the window is shown the tall picture. */
export function doorLens(aspect: number, tall: boolean): number {
  const view = tall ? DOOR_VIEW.tall : DOOR_VIEW.wide;
  return (360 / Math.PI) * Math.atan(Math.tan((view.fov * Math.PI) / 360) * Math.min(1, view.aspect / aspect));
}

/** Where the reader stands and looks, and through which lens. */
export interface Eye {
  x: number;
  y: number;
  z: number;
  /** Radians above the horizon. */
  pitch: number;
  /** Round the tower's axis: 0 looks down the nave at it. */
  azimuth: number;
  /** Vertical, in degrees. */
  fov: number;
}

/** The reader at any progress, from the door (−1) to the last shelf (n − 1). `door`: the lens there. */
export function eyeAt(p: number, frame: CameraFrame, door: number): Eye {
  const at = cameraAt(Math.max(0, p), frame);
  const pitch = Math.atan((at.lookY - at.y) / frame.distance);
  if (p >= 0) return { x: at.x, y: at.y, z: at.z, pitch, azimuth: p * SPIRAL_STEP, fov: frame.fov };
  // Quick at first, then slower and slower: the tower grows evenly to the eye, and the reader comes to rest before it.
  const t = 1 - Math.min(1, -p);
  const along = 1 - (1 - t) ** 1.7;
  const eased = t * t * (3 - 2 * t);
  return {
    x: 0,
    y: at.y,
    z: lerp(DOOR_DISTANCE, frame.distance, along),
    pitch: lerp(DOOR_PITCH, pitch, eased),
    azimuth: 0,
    fov: lerp(door, frame.fov, eased),
  };
}

/* ------------------------------------------------------- turning a shelf */

/** The steepest angle at which a cover still reads as a cover rather than a sliver. */
const LEGIBLE_ANGLE = (48 * Math.PI) / 180;
/** A book counts as in front while its centre is within this share of the half-width in view. */
const FRONT_SHARE = 0.62;

/**
 * How many books a shelf shows in front at once: always odd, so one is centred.
 * 5 on a wide screen, 3 on a phone. The rest of a longer shelf is reached by
 * turning the ring.
 */
export function shelfCapacity(frame: CameraFrame): number {
  const byWidth = Math.asin(clamp((FRONT_SHARE * frame.halfWidthAtBooks) / RADIUS.books, 0, 1));
  const half = Math.min(LEGIBLE_ANGLE, byWidth);
  return 1 + 2 * Math.floor(half / BOOK_STEP + 1e-9);
}

/** The range `centre` may take on a shelf of `count` books showing `capacity` at once. */
export function centreRange(count: number, capacity: number): [number, number] {
  if (count <= capacity) return [(count - 1) / 2, (count - 1) / 2];
  const half = (capacity - 1) / 2;
  return [half, count - 1 - half];
}

export function clampCentre(count: number, capacity: number, centre: number): number {
  const [lo, hi] = centreRange(count, capacity);
  return clamp(centre, lo, hi);
}

/** A shelf starts with its middle book in front, so its run is balanced round the column. */
export function initialCentre(count: number, capacity: number): number {
  return clampCentre(count, capacity, Math.floor((count - 1) / 2));
}

/** The books (0-based, inclusive) in front when the book at `centre` is. */
export function frontWindow(count: number, capacity: number, centre: number): { first: number; last: number } {
  const half = (capacity - 1) / 2;
  return {
    first: Math.max(0, Math.ceil(centre - half - 1e-6)),
    last: Math.min(count - 1, Math.floor(centre + half + 1e-6)),
  };
}

/** Turn a shelf by a frontful of books, less one so the reader keeps their place. */
export function turnedCentre(count: number, capacity: number, centre: number, direction: 1 | -1): number {
  return clampCentre(count, capacity, Math.round(centre) + direction * Math.max(1, capacity - 1));
}

/** The smallest turn that brings book `j` into the front window. */
export function centreShowing(count: number, capacity: number, centre: number, j: number): number {
  const { first, last } = frontWindow(count, capacity, centre);
  const half = (capacity - 1) / 2;
  if (j < first) return clampCentre(count, capacity, j + half);
  if (j > last) return clampCentre(count, capacity, j - half);
  return centre;
}

/* ---------------------------------------------------------------- scroll */

/** The scroll a stage's track is made of, in CSS px: first the walk from the door, then a stretch per shelf. */
export interface Track {
  walk: number;
  segment: number;
}

/**
 * Scroll progress: −1 at the door, 0 when the top shelf is in front, 1 at the next, up
 * to `shelfCount − 1`. `scrollTop` is how far the track has scrolled under the sticky top.
 */
export function progressAt(scrollTop: number, { walk, segment }: Track, shelfCount: number): number {
  if (scrollTop < walk) return Math.max(0, scrollTop) / walk - 1;
  if (shelfCount <= 1 || segment <= 0) return 0;
  return clamp((scrollTop - walk) / segment, 0, shelfCount - 1);
}

/** The scroll offset into the track at which shelf `index` is in front. */
export function stopFor(index: number, { walk, segment }: Track): number {
  return walk + Math.max(0, index) * segment;
}

/**
 * Where a scroll that has come to rest settles: the nearest shelf, also from the last
 * steps of the walk. Anywhere else on the walk the reader may stand and look: null.
 */
export function restingShelf(p: number): number | null {
  return p < -0.12 ? null : Math.max(0, Math.round(p));
}

/** Without motion there is no walking: the door until half the way is scrolled, then the nearest shelf. */
export function cutTo(p: number): number {
  return Math.round(p) + 0; // never −0
}

/*
 * THE TRACK IS SHORT. The tower used to take a long scroll per shelf (up to
 * 44rem), and the 3D section ran to four or five screens; a reader who wanted
 * the shelf at the bottom scrolled past all the others to reach it, and one who
 * did not want the tower at all had to scroll past it. Now a shelf takes a
 * seventh of the screen's height (between 6 and 10rem) and the whole descent
 * never more than one more stage: the section is one and a half to two screens
 * tall, however many shelves it holds. The rail beside it jumps to any shelf;
 * the scroll is for walking past them.
 *
 * So little scroll per shelf means a scroll rarely stops exactly on one — so
 * once it rests (`SETTLE_MS`), the camera settles on the nearest, and the page
 * is put exactly on that shelf's stop. The stage is pinned there, so nothing
 * on screen moves; what it buys is that the next turn of a mouse wheel starts
 * from a shelf. Without it, with a dozen shelves — about 76px each on a laptop —
 * 100px notches rest at 1.3, 2.6, 3.9 shelves: the camera settles on 1, 3, 4,
 * and shelf 2 can't be reached with the wheel at all.
 */

/** The scroll a reader spends per shelf, as CSS, and its bounds. */
export const SHELF_SCROLL_CSS = "clamp(6rem, 14svh, 10rem)";
/** The stage: the viewport less the site's header and the line under it. */
export const STAGE_HEIGHT_CSS = "100svh - 4.5rem - 1px";
const HEADER_PX = 73;
/** After the last scroll event, how long before the camera — and the page — settle on the nearest shelf. */
export const SETTLE_MS = 160;

/** The scroll from the door to the top shelf, as CSS: a little more than a screen. */
export const WALK_CSS = "clamp(38rem, 125svh, 76rem)";

/**
 * The track's height, as CSS: the stage, the walk, and the descent — a share of a screen
 * per shelf, at most one more stage.
 */
export function trackHeightCss(shelfCount: number): string {
  const steps = Math.max(0, shelfCount - 1);
  const descent = steps === 0 ? "" : ` + min(${STAGE_HEIGHT_CSS}, ${steps} * ${SHELF_SCROLL_CSS})`;
  return `calc(${STAGE_HEIGHT_CSS} + ${WALK_CSS}${descent})`;
}

/**
 * The same height in pixels, for a viewport `viewportHeight` tall (1rem = 16px)
 * — what `trackHeightCss` resolves to, for the tests and for reasoning about it.
 */
export function trackHeightPx(shelfCount: number, viewportHeight: number): number {
  const stage = viewportHeight - HEADER_PX;
  const perShelf = clamp(0.14 * viewportHeight, 96, 160);
  return stage + walkPx(viewportHeight) + Math.min(stage, Math.max(0, shelfCount - 1) * perShelf);
}

/** `WALK_CSS` in pixels. */
export function walkPx(viewportHeight: number): number {
  return clamp(1.25 * viewportHeight, 608, 1216);
}
