import type { CSSProperties, ReactNode } from "react";

import { CutPicture, bringAlong, sizesOf } from "@/components/studio/cut-picture";
import styles from "@/components/studio/layers/layer-view.module.css";
import { Letters } from "@/components/studio/layers/letters";
import type { StudioProduct } from "@/lib/studio";
import { studioPage } from "@/lib/studio-rooms";
import { STUDIO_SETS, setCuts } from "@/lib/studio-sets";

/**
 * The first screen of a product that is not printed layer by layer: art files, posters,
 * bags, a mug. The same screen as a design's (`LayerView`), with the picture from its
 * shelf in place of the part.
 */
export function PictureView({ product, title, children }: { product: StudioProduct; title: ReactNode; children: ReactNode }) {
  const set = STUDIO_SETS[product.slug];
  const { letters, kind } = studioPage(product);
  const shape = set ? (set.width / set.height).toFixed(3) : "1";
  const sizes = sizesOf([["(min-width: 900px)", `min(50vw, 74svh * ${shape})`], ["", `min(90vw, 40svh * ${shape})`]]);
  if (set) bringAlong(setCuts(set), sizes);
  const poster = product.links.some((l) => l.label === "Poster");
  return (
    <section className={styles.hero} data-plain aria-labelledby="product-title">
      {letters && <Letters of={letters} />}
      <div className={styles.title}>{title}</div>
      {set && (
        <div className={styles.stage}>
          <CutPicture
            cuts={setCuts(set)}
            sizes={sizes}
            alt={`${product.name}: ${kind.toLowerCase()}, digital mockup`}
            first
            name={product.slug}
            className={styles.whole}
            style={{ "--shape": shape } as CSSProperties}
          />
        </div>
      )}
      <div className={styles.rest}>{children}</div>
      <div className={styles.facts}>
        <p>Digital mockup.{poster && " The poster is shown at 11 × 14 inches, its smallest size; the rods it hangs from are not part of it."}</p>
      </div>
    </section>
  );
}
