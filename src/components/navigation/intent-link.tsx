"use client";

import Link from "next/link";
import { useCallback, useState, type ComponentProps } from "react";

/**
 * A link whose page is fetched when somebody reaches for it, not when it scrolls into
 * sight. A product's page brings its first picture along, and nearly thirty products
 * hang on one wall: a phone that is only looking round should not have to pay for all
 * of them. A pointer over the link, a finger on it or the keyboard's focus is enough.
 */
export function IntentLink(props: Omit<ComponentProps<typeof Link>, "prefetch" | "onPointerEnter" | "onTouchStart" | "onFocus">) {
  const [near, setNear] = useState(false);
  const reach = useCallback(() => setNear(true), []);
  return <Link {...props} prefetch={near ? null : false} onPointerEnter={reach} onTouchStart={reach} onFocus={reach} />;
}
