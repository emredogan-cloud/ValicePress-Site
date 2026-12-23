import Link from "next/link";
import type { CSSProperties, ReactNode } from "react";

import { IntentLink } from "@/components/navigation/intent-link";
import { SetPicture } from "@/components/studio/wall/set-picture";
import { studioProduct, type StudioProduct } from "@/lib/studio";
import { STUDIO_ROOMS, studioPage, studioPath, studioRoomOf, studioUnplaced, type StudioRoom } from "@/lib/studio-rooms";
import { LEDGE_MM, STUDIO_SETS } from "@/lib/studio-sets";

import styles from "./studio-wall.module.css";

/**
 * The wall of /studio: rooms, each with a shelf or two, and on them every product as a
 * whole set. One scale for all of it: `--mm` is a millimetre, and the marks cut into
 * the ledge under a thing are ten of them apart, so the page is its own ruler.
 *
 * On a wide window a shelf is as wide as the window; below 960 px each shelf is a row
 * to swipe. Server Component; no script but its links'. `children`: the page's title, on the stone
 * above the first shelf.
 */
export function StudioWall({ children }: { children?: ReactNode }) {
  const rest = studioUnplaced();
  const rooms: readonly StudioRoom[] = rest.length ? [...STUDIO_ROOMS, { key: "new", heading: "Just finished", text: "Not in a room yet.", shelves: [rest] }] : STUDIO_ROOMS;
  return (
    <div className={styles.wall} style={{ "--deep": LEDGE_MM } as CSSProperties}>
      {children && <div className={styles.opening}>{children}</div>}
      {rooms.map((room, r) => (
        <Room key={room.key} room={room} first={r === 0} />
      ))}
    </div>
  );
}

/** Which of the home page's windows throws its light into a room. */
const GLASS: Record<string, string> = { gifts: "objects", flowers: "books", desk: "objects", clay: "shirts", table: "objects", walls: "books" };

function Room({ room, first }: { room: StudioRoom; first: boolean }) {
  return (
    <section id={room.key} className={styles.room} aria-labelledby={`${room.key}-heading`}>
      {room.formerly?.map((name) => (
        <span key={name} id={name} className={styles.formerly} />
      ))}
      <div className={styles.heading}>
        <h2 id={`${room.key}-heading`}>{room.heading}</h2>
        <p>{room.text}</p>
      </div>
      {room.shelves.map((shelf, s) => (
        <Shelf key={shelf[0]} slugs={shelf} bay={s === 0} first={first && s === 0} light={s === room.shelves.length - 1 ? room.key : undefined} />
      ))}
    </section>
  );
}

function Shelf({
  slugs,
  bay = false,
  first = false,
  light,
  current,
}: {
  slugs: readonly string[];
  /** The first shelf of a room: it leaves a place for the room's words. */
  bay?: boolean;
  /** On the first screen, with the ruler's legend. */
  first?: boolean;
  /** The room whose window throws its light on it. */
  light?: string;
  /** The product whose page this is. */
  current?: string;
}) {
  const things = slugs.map((slug) => studioProduct(slug)).filter((p): p is StudioProduct => Boolean(p) && Boolean(STUDIO_SETS[p!.slug]));
  return (
    <div className={styles.shelf} data-first={bay || undefined}>
      <span className={styles.ledge} aria-hidden />
      {first && (
        <p className={styles.legend}>
          <span className={styles.ruler} style={{ "--w": 50 } as CSSProperties} aria-hidden />
          One mark is 10 mm
        </p>
      )}
      <ul className={styles.things}>
        {things.map((product, k) => (
          <Thing key={product.slug} product={product} first={first && k === 0} here={product.slug === current} anchor={!current} />
        ))}
      </ul>
      {light && (
        <span className={styles.beam} aria-hidden>
          <span style={{ backgroundImage: `url(/images/home/ledge/${GLASS[light] ?? "objects"}-window-s.webp)` }} />
        </span>
      )}
    </div>
  );
}

function Thing({ product, first, here, anchor }: { product: StudioProduct; first: boolean; here: boolean; anchor: boolean }) {
  const set = STUDIO_SETS[product.slug]!;
  const wide = Math.round(set.to - set.from);
  return (
    <li
      id={anchor ? product.slug : undefined}
      className={styles.thing}
      data-glows={product.ledOnly || undefined}
      style={{ "--w": wide, "--high": set.high } as CSSProperties}
    >
      <IntentLink href={studioPath(product.slug)} aria-current={here ? "page" : undefined}>
        <span className={styles.stand}>
          <SetPicture set={set} name={here ? undefined : product.slug} first={first} />
        </span>
        <span className={styles.front}>
          <span className={styles.ruler} aria-hidden />
          <h3>{product.name}</h3>
          <span>{studioPage(product).kind}</span>
        </span>
      </IntentLink>
    </li>
  );
}

/** The end of a product's own page: the shelf it was taken from, with its neighbours. */
export function BackOnItsShelf({ slug }: { slug: string }) {
  const room = studioRoomOf(slug);
  const shelf = room?.shelves.find((s) => s.includes(slug));
  if (!room || !shelf) return null;
  return (
    <section aria-labelledby="shelf-heading" className={`on-stone text-ink ${styles.wall}`} style={{ "--deep": LEDGE_MM } as CSSProperties}>
      <div className={styles.back}>
        <h2 id="shelf-heading">Back on its shelf</h2>
        <p>
          Everything here stands at one scale, and one mark is 10 mm. <Link href={`/studio#${room.key}`}>{`All of ${room.heading}`}</Link>
        </p>
      </div>
      <Shelf slugs={shelf} light={room.key} current={slug} />
    </section>
  );
}
