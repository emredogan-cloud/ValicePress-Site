"use client";

import type { ComponentProps } from "react";

/**
 * An `<img>` for a page's first screen: not lazy, and not a burden on other pages.
 *
 * It is a Client Component for one reason. React turns an eager `<img>` in a Server
 * Component into a preload hint inside the page's RSC payload, and a page that merely
 * LINKS here prefetches that payload: a visitor to the home page was downloading the
 * studio's opening pictures (209 KB) and the logo of /about, ahead of the home page's
 * own. From a Client Component no such hint is written, while the page's own HTML
 * still carries the picture where the browser finds it at once.
 */
export function EagerImage(props: ComponentProps<"img">) {
  // eslint-disable-next-line @next/next/no-img-element, jsx-a11y/alt-text -- the caller passes `alt`, and files already cut to size
  return <img {...props} />;
}
