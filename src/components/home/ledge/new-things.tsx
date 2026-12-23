import { IntentLink } from "@/components/navigation/intent-link";

import { LEDGE_FILES } from "./ledge-rooms";
import styles from "./new-things.module.css";

/**
 * Four new things, each standing in its own niche. Pointing at one lets the window
 * of its room fall across it.
 */
export const NEW_THINGS = [
  {
    name: "Cathedral Suncatchers",
    text: "Five window panels and a stand, as files for your printer.",
    href: "/studio/cathedral-suncatchers",
    picture: "suncatchers",
    window: "objects",
  },
  {
    name: "Kwaidan",
    text: "Lafcadio Hearn’s ghost stories, complete and annotated.",
    href: "/books/kwaidan",
    picture: "kwaidan",
    window: "books",
  },
  {
    name: "Gothic Gallery Frames",
    text: "Three frames and a bud vase, as files for your printer.",
    href: "/studio/gothic-gallery-frames",
    picture: "gallery-frames",
    window: "objects",
  },
  {
    name: "The Crowned Rose",
    text: "A two-sided shirt from the first capsule. Not on sale yet.",
    href: "/shirts#the-crowned-rose-capsule",
    picture: "crowned-rose",
    window: "shirts",
  },
] as const;

export function NewThings() {
  return (
    <section className={styles.section} aria-labelledby="new-heading">
      <h2 id="new-heading">New on the ledge</h2>
      <ul className={styles.row}>
        {NEW_THINGS.map((thing) => (
          <li key={thing.href}>
            <IntentLink href={thing.href}>
              <span className={styles.niche} style={{ "--glass": `url(${LEDGE_FILES}/${thing.window}-window-s.webp)` } as React.CSSProperties}>
                {/* The name follows as text, so the picture has nothing to add for a screen reader. */}
                {/* eslint-disable-next-line @next/next/no-img-element -- two fixed sizes with transparency, made by scripts/home */}
                <img
                  src={`/images/home/new/${thing.picture}-400.webp`}
                  srcSet={`/images/home/new/${thing.picture}-400.webp 400w, /images/home/new/${thing.picture}-720.webp 720w`}
                  sizes="(max-width: 820px) 38vw, 22vw"
                  alt=""
                  width={720}
                  height={900}
                  loading="lazy"
                  decoding="async"
                />
              </span>
              <h3>{thing.name}</h3>
              <p>{thing.text}</p>
            </IntentLink>
          </li>
        ))}
      </ul>
      <p className={styles.note}>Objects are shown as 3D renders of their own files, the shirt as a digital mockup.</p>
    </section>
  );
}
