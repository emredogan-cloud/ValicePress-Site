/**
 * The spiral library's colours, sampled from the reference picture
 * (`AUDIT/SPIRAL-LIBRARY-PHASE-1-FOUNDATION-AND-IMPLEMENTATION-PLAN.md` §3 and
 * §8). The page round the scene wears the site's own tokens (`light.css`); the
 * hall's stone, glass and gilt are in `scene/hall-look.ts`.
 */
export const LIBRARY_PALETTE = {
  /** The room: the darkness round the column, and the reference's header. */
  ground: "#100f0d",
  /** The name bands. */
  wood: "#26190f",
  /** The column's core and the boards — a step darker than the bands. */
  woodDeep: "#1b120b",
  /** A shelf's painted name. */
  gold: "#fbf4b5",
  /** The light strip under each band, and the glow it throws. */
  cove: "#fdefc4",
  /** Mouldings and rails. The site's gold call-to-action ends on the same colour. */
  brass: "#c9a25c",
  /** A book's page edges. */
  pages: "#e3d7bb",
} as const;
