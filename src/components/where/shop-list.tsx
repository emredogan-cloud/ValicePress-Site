import { IntentLink } from "@/components/navigation/intent-link";
import { CutPicture } from "@/components/studio/cut-picture";
import { StudioOutboundLink } from "@/components/studio/studio-outbound-link";
import { PLATFORM_NAME } from "@/lib/studio";
import { studioPath } from "@/lib/studio-rooms";
import { STUDIO_SETS, setCuts } from "@/lib/studio-sets";
import { shopsFor, type SoldThing } from "@/lib/where-to-buy";

import styles from "./shop-list.module.css";

/** Files: every set with each shop that has it, and a choice of the shop. */
export function FilesByShop({ things }: { things: readonly SoldThing[] }) {
  const shops = shopsFor(things);
  return (
    <div className={styles.board}>
      <fieldset className={styles.ask}>
        <legend className="mb-2 text-fg-mid">Show what is on</legend>
        <div>
          <label>
            <input type="radio" name="shop" value="all" defaultChecked className="sr-only" />
            Every shop <span>{things.length}</span>
          </label>
          {shops.map((shop) => (
            <label key={shop.platform}>
              <input type="radio" name="shop" value={shop.platform} className="sr-only" />
              {shop.name} <span>{shop.count}</span>
            </label>
          ))}
        </div>
      </fieldset>
      <div className={styles.told}>
        <p data-shop="all" className="py-2">
          The files are the same in every shop.
        </p>
        {shops.map((shop) => (
          <p key={shop.platform} data-shop={shop.platform}>
            {shop.arrives}{" "}
            <StudioOutboundLink href={shop.url} product="shop" platform={shop.platform} group="shop" label={`Our shop on ${shop.name}`} />
          </p>
        ))}
      </div>
      <ul className={`mt-4 ${styles.list}`}>
        {things.map((thing) => (
          <Thing key={thing.product.slug} thing={thing}>
            <ul className={styles.shops}>
              {thing.links.map((link) => (
                <li key={link.url}>
                  <StudioOutboundLink
                    href={link.url}
                    product={thing.product.slug}
                    platform={link.platform}
                    group={thing.product.group}
                    kind={link.kind}
                    label={PLATFORM_NAME[link.platform]}
                    context={thing.product.name}
                  />
                </li>
              ))}
            </ul>
          </Thing>
        ))}
      </ul>
    </div>
  );
}

/** Printed things: what each is made as, all in one shop. */
export function PrintedThings({ things }: { things: readonly SoldThing[] }) {
  return (
    <ul className={styles.list}>
      {things.map((thing) => (
        <Thing key={thing.product.slug} thing={thing}>
          <ul className={styles.shops}>
            {thing.links.map((link) => (
              <li key={link.url}>
                <StudioOutboundLink
                  href={link.url}
                  product={thing.product.slug}
                  platform={link.platform}
                  group={thing.product.group}
                  kind={link.kind}
                  label={link.label ?? "Printed piece"}
                  context={`${thing.product.name}, on ${PLATFORM_NAME[link.platform]}`}
                />
              </li>
            ))}
          </ul>
        </Thing>
      ))}
    </ul>
  );
}

function Thing({ thing: { product, kind, links }, children }: { thing: SoldThing; children: React.ReactNode }) {
  const set = STUDIO_SETS[product.slug];
  return (
    <li className={styles.thing} data-shops={[...new Set(links.map((link) => link.platform))].join(" ")}>
      <div aria-hidden className={styles.picture}>
        {set && <CutPicture cuts={setCuts(set)} sizes="(min-width: 520px) 144px, 100px" alt="" />}
      </div>
      <div>
        <p className={styles.name}>
          <IntentLink href={studioPath(product.slug)}>{product.name}</IntentLink>
          <span>{kind}</span>
        </p>
        {children}
      </div>
    </li>
  );
}
