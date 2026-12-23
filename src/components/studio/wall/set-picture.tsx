import type { CSSProperties } from "react";

import { Carried } from "@/components/studio/layers/carried";
import type { StudioSet } from "@/lib/studio-sets";

/** How wide a millimetre is, by media query: `--mm` in studio-wall.module.css says the same. */
const MM = [
  ["(min-width: 2100px)", "2.1px"],
  ["(min-width: 960px)", "0.1vw"],
  ["(min-width: 520px)", "1.4px"],
  ["", "0.27vw"],
] as const;

/**
 * A whole set as it stands on its shelf. The box it is put in is as wide as the things
 * themselves and stands on the front edge of the ledge; the picture lies in it where
 * the drawing has it, so its shadow reaches out to the right.
 *
 * `name`: its product. Following the link, the browser carries the set over to the part
 * on the product's page.
 */
export function SetPicture({ set, name, first }: { set: StudioSet; name?: string; first?: boolean }) {
  const last = set.widths[set.widths.length - 1];
  const picture = (
    // eslint-disable-next-line @next/next/no-img-element -- three fixed cuts with transparency, made by scripts/studio
    <img
      src={`${set.src}-${set.widths[1] ?? last}.webp`}
      srcSet={set.widths.map((w) => `${set.src}-${w}.webp ${w}w`).join(", ")}
      sizes={MM.map(([media, mm]) => `${media} calc(${set.width} * ${mm})`.trim()).join(", ")}
      alt=""
      width={last}
      height={Math.round((last * set.height) / set.width)}
      loading={first ? "eager" : "lazy"}
      fetchPriority={first ? "high" : undefined}
      decoding="async"
      draggable={false}
      style={{ "--pw": set.width, "--ph": set.height, "--from": set.from, "--above": set.above } as CSSProperties}
    />
  );
  return <Carried name={name}>{picture}</Carried>;
}
