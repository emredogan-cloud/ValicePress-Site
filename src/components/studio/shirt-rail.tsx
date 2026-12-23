import Link from "next/link";

import { IntentLink } from "@/components/navigation/intent-link";
import { ShirtStill, type ShirtScale } from "@/components/shirts/shirt-still";
import styles from "@/components/shirts/shirts.module.css";
import { STUDIO } from "@/lib/studio";
import { SHIRT_LOOKS, SHIRT_PICTURE } from "@/lib/studio-shirts";

/** `--u` of `.six` in shirts.module.css. */
const SCALE: ShirtScale = [
  ["(min-width: 2100px)", "41px"],
  ["(min-width: 960px)", "1.98vw"],
  ["(min-width: 600px)", "3.95vw"],
  ["", "7.8vw"],
];

/**
 * The two-sided shirts on /studio: their backs on one rail, each a link to its place on
 * /shirts. Before that page, all of them were on this one; a link to one of the others
 * still lands on the rail.
 */
export function ShirtRail() {
  const { apparel, capsule } = STUDIO;
  const shown = capsule.designs.filter((d) => SHIRT_LOOKS[d.slug]?.sides.back);
  return (
    <section id="shirts" aria-labelledby="shirts-heading" className={`${styles.wall} relative mt-[clamp(3rem,6vw,6rem)] scroll-mt-16`}>
      {["capsule", "apparel", ...apparel.map((d) => d.slug)].map((name) => (
        <span key={name} id={name} className="absolute top-0 scroll-mt-16" />
      ))}
      <div className={styles.between}>
        <h2 id="shirts-heading">Shirts</h2>
        <p>
          {apparel.length + capsule.designs.length} drawings to wear. They are finished, and not on sale yet.{" "}
          <Link href="/shirts" className="font-bold underline decoration-1 underline-offset-[0.22em] hover:decoration-2">
            See them all, and turn them round
          </Link>
          .
        </p>
      </div>
      <div className={`${styles.rack} ${styles.six}`}>
        <ul>
          {shown.map((design) => {
            const look = SHIRT_LOOKS[design.slug]!;
            return (
              <li key={design.slug} id={design.slug} className="scroll-mt-24">
                <IntentLink href={`/shirts#${design.slug}`}>
                  <span className={`${styles.stage} block`}>
                    <span className={`${styles.frame} block`}>
                      <ShirtStill path={look.sides.back!.still[look.cloth]} widths={look.widths} picture={SHIRT_PICTURE} scale={SCALE} alt="" />
                    </span>
                  </span>
                  <h3>{design.name}</h3>
                </IntentLink>
              </li>
            );
          })}
        </ul>
      </div>
    </section>
  );
}
