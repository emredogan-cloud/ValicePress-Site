/**
 * What stands on the ledge: three rooms, their words, and the names under the
 * things. Each name links to the thing itself; `ledge-rooms.test.ts` checks that
 * every address exists and that the notes agree with the catalogue.
 */
import type { Room, RoomPictures } from "./ledge-scene";

export interface LedgeThing {
  name: string;
  /** A few plain words under the name; dropped on a phone. */
  note: string;
  href: string;
  /** Where it stands, in scene units from the middle of the picture (100 mm each). */
  x: number;
  /** How far up the wall the light is held while the name is pointed at. */
  y: number;
}

export interface LedgeRoom {
  key: Room;
  heading: string;
  text: string;
  things: LedgeThing[];
}

export const LEDGE_ROOMS: LedgeRoom[] = [
  {
    key: "books",
    heading: "Books to read",
    text: "Myths, puzzles, classics and new fiction, in print and for Kindle.",
    things: [
      { name: "Kwaidan", note: "Lafcadio Hearn", href: "/books/kwaidan", x: 0.02, y: 0 },
      { name: "Codex Mythologica", note: "76 myths", href: "/books/codex-mythologica", x: 1.72, y: 0.1 },
      { name: "World Myths", note: "ages 8 to 12", href: "/books/the-great-book-of-world-myths", x: 3.42, y: 0 },
    ],
  },
  {
    key: "objects",
    heading: "Objects to print",
    text: "Vases, frames and lanterns as files for your own 3D printer. Buy once, print as often as you like.",
    things: [
      { name: "Cathedral Light", note: "LED lantern", href: "/studio#cathedral-light", x: -0.1, y: 0.1 },
      { name: "Crown Collection", note: "four vases and a bowl", href: "/studio#crown-collection", x: 1.46, y: 0 },
      { name: "Gallery Frames", note: "three sizes", href: "/studio#gothic-gallery-frames", x: 3.46, y: 0.1 },
    ],
  },
  {
    key: "shirts",
    heading: "Shirts to wear",
    text: "Two-sided drawings that sit on the shoulders like vaulting. The designs are finished; they are not on sale yet.",
    things: [
      { name: "The Vaulted Mushroom", note: "front", href: "/studio#the-vaulted-mushroom-capsule", x: 0.46, y: 0.3 },
      { name: "The Cathedral Moth", note: "back", href: "/studio#the-cathedral-moth-capsule", x: 2.8, y: 0.3 },
    ],
  },
];

/** Shown first, and what the still picture shows. */
export const FIRST_ROOM: Room = "objects";

/** Where the names stand: on the front of the ledge, below the things. */
const FRONT = { y: -2.1, z: 1.55 };

/** A point of the scene as fractions of the picture, from its top left. The shader's own projection. */
export function onPicture(x: number, y: number, z: number): [number, number] {
  return [x / 9.2 + 0.5, 0.5 - (y * 0.9902681 - z * 0.1391731) / 5.75];
}

export const NAMES_AT = onPicture(0, FRONT.y, FRONT.z)[1];

export const LEDGE_FILES = "/images/home/ledge";

/** The pictures the light is worked out from; `small` is the phone's set, a third of the bytes. */
export function roomPictures(small: boolean): Record<Room, RoomPictures> {
  const of = (room: Room): RoomPictures => {
    const file = (kind: string) => `${LEDGE_FILES}/${room}-${kind}${small ? "-s" : ""}.webp`;
    return {
      colour: file("colour"),
      normal: file("normal"),
      height: `${LEDGE_FILES}/${room}-height.webp`,
      candle: room === "shirts" ? null : `${LEDGE_FILES}/${room}-candle.webp`,
      window: file("window"),
    };
  };
  return { books: of("books"), objects: of("objects"), shirts: of("shirts") };
}

/** The tall crop of the still: any screen so upright that the picture's box is narrower than 1.15:1. */
export const TALL = "(max-aspect-ratio: 73/100)";
/** Screens too small to show what the large maps hold. */
export const PHONE = "(max-width: 600px)";
