import type { CSSProperties, ReactNode } from "react";

import styles from "@/components/studio/layers/layer-view.module.css";
import { Carried } from "@/components/studio/layers/carried";
import { Letters } from "@/components/studio/layers/letters";
import type { StudioProduct } from "@/lib/studio";
import { studioPage } from "@/lib/studio-rooms";
import { STUDIO_SETS } from "@/lib/studio-sets";

/**
 * The first screen of a product that is not printed layer by layer: art files, posters,
 * bags, a mug. The same screen as a design's (`LayerView`), with the picture from its
 * shelf in place of the part.
 */
export function PictureView({ product, title, children }: { product: StudioProduct; title: ReactNode; children: ReactNode }) {
  const set = STUDIO_SETS[product.slug];
  const { letters, kind } = studioPage(product);
  const poster = product.links.some((l) => l.label === "Poster");
  return (
    <section className={styles.hero} data-plain aria-labelledby="product-title">
      {letters && <Letters of={letters} />}
      <div className={styles.title}>{title}</div>
      {set && (
        <div className={styles.stage}>
          <Carried name={product.slug}>
            {/* eslint-disable-next-line @next/next/no-img-element -- three fixed cuts with transparency, made by scripts/studio */}
            <img
              src={`${set.src}-${set.widths[1]}.webp`}
              srcSet={set.widths.map((w) => `${set.src}-${w}.webp ${w}w`).join(", ")}
              sizes={`(min-width: 900px) min(50vw, calc(74svh * ${(set.width / set.height).toFixed(2)})), min(90vw, calc(40svh * ${(set.width / set.height).toFixed(2)}))`}
              alt={`${product.name}: ${kind.toLowerCase()}, digital mockup`}
              width={set.widths[2]}
              height={Math.round((set.widths[2] * set.height) / set.width)}
              fetchPriority="high"
              decoding="async"
              className={styles.whole}
              style={{ "--shape": (set.width / set.height).toFixed(3) } as CSSProperties}
            />
          </Carried>
        </div>
      )}
      <div className={styles.rest}>{children}</div>
      <div className={styles.facts}>
        <p>Digital mockup.{poster && " The poster is shown at 11 × 14 inches, its smallest size; the rods it hangs from are not part of it."}</p>
      </div>
    </section>
  );
}
