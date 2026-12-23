"use client";

import Link from "next/link";
import { useState, type ComponentProps } from "react";

/**
 * A link whose page is fetched when somebody reaches for it, not when it scrolls into
 * sight. A product's page brings its first picture along, and nearly thirty products
 * hang on one wall: a phone that is only looking round should not have to pay for all
 * of them. A pointer over the link, a finger on it or the keyboard's focus is enough.
 */
export function IntentLink({ onPointerEnter, onTouchStart, onFocus, ...props }: Omit<ComponentProps<typeof Link>, "prefetch">) {
  const [near, setNear] = useState(false);
  /** The link's own handler still runs. */
  const reached =
    <E,>(own?: (event: E) => void) =>
    (event: E) => {
      setNear(true);
      own?.(event);
    };
  return (
    <Link {...props} prefetch={near ? null : false} onPointerEnter={reached(onPointerEnter)} onTouchStart={reached(onTouchStart)} onFocus={reached(onFocus)} />
  );
}
