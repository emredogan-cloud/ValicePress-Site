import type { CSSProperties } from "react";

import { CutPicture, sizesOf, type Lengths } from "@/components/studio/cut-picture";
import { setCuts, type StudioSet } from "@/lib/studio-sets";

/** How wide a millimetre is, by media query: `--mm` in studio-wall.module.css says the same. */
const MM: Lengths = [
  ["(min-width: 2100px)", "2.1px"],
  ["(min-width: 960px)", "0.1vw"],
  ["(min-width: 520px)", "1.4px"],
  ["", "0.27vw"],
];

/**
 * A whole set as it stands on its shelf. The box it is put in is as wide as the things
 * themselves and stands on the front edge of the ledge; the picture lies in it where
 * the drawing has it, so its shadow reaches out to the right.
 *
 * `name`: its product. Following the link, the browser carries the set over to the part
 * on the product's page.
 */
export function SetPicture({ set, name, first }: { set: StudioSet; name?: string; first?: boolean }) {
  return (
    <CutPicture
      cuts={setCuts(set)}
      sizes={sizesOf(MM, set.width)}
      alt=""
      first={first}
      name={name}
      style={{ "--pw": set.width, "--ph": set.height, "--from": set.from, "--above": set.above } as CSSProperties}
    />
  );
}
