import type { StudioApparelDesign } from "@/lib/studio";
import { apparelColourLine } from "@/lib/studio";
import { SHIRT_LOOKS, SHIRT_PICTURE } from "@/lib/studio-shirts";

import { Drawing } from "./drawing";
import { ShirtStill, type ShirtScale } from "./shirt-still";
import styles from "./shirts.module.css";

/** `--u` of `.rack` in shirts.module.css. */
const SCALE: ShirtScale = [
  ["(min-width: 2100px)", "62px"],
  ["(min-width: 960px)", "2.95vw"],
  ["(min-width: 600px)", "3.95vw"],
  ["", "7.8vw"],
];

/** A line about each group; a new one hangs without. */
const ABOUT: Record<string, string> = {
  "Gothic Forms": "Rose windows, a garden, a reliquary and the front of a cathedral.",
  Seasonal: "For Valentine’s Day, Pride and Halloween.",
  "For cat people": "One at the window, one on the parapet, one in the tracery itself.",
  "For teachers": "An initial, a niche of books and a window of rulers and pencils.",
};

/** The designs with a drawing on the front only, group by group on their rails. Server Component. */
export function Rack({ designs }: { designs: readonly StudioApparelDesign[] }) {
  const groups = [...new Set(designs.map((d) => d.collection))];
  return (
    <>
      {groups.map((group) => {
        const id = `rack-${group.toLowerCase().replaceAll(" ", "-")}`;
        return (
          <section key={group} aria-labelledby={id} className={styles.rack}>
            <div className={styles.group}>
              <h3 id={id}>{group}</h3>
              {ABOUT[group] && <p>{ABOUT[group]}</p>}
            </div>
            <ul>
              {designs
                .filter((d) => d.collection === group && SHIRT_LOOKS[d.slug]?.sides.front)
                .map((d) => {
                  const look = SHIRT_LOOKS[d.slug]!;
                  return (
                    <li key={d.slug}>
                      <article id={d.slug} aria-labelledby={`${d.slug}-name`} className={styles.shirt}>
                        <div className={styles.stage}>
                          <div className={styles.frame}>
                            <ShirtStill path={look.sides.front!.still[look.cloth]} widths={look.widths} picture={SHIRT_PICTURE} scale={SCALE} alt={d.mockup.alt} />
                          </div>
                        </div>
                        <div className={styles.words}>
                          <h4 id={`${d.slug}-name`}>{d.name}</h4>
                          <p>{d.subtitle}</p>
                          <Drawing id={`${d.slug}-drawing`} name={d.name} text={`${d.summary} ${apparelColourLine(d.colours)}`} pictures={[d.art]} />
                        </div>
                      </article>
                    </li>
                  );
                })}
            </ul>
          </section>
        );
      })}
    </>
  );
}
