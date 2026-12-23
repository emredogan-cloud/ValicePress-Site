"use client";

import { usePathname } from "next/navigation";
import { type CSSProperties, useEffect, useState } from "react";

import { LIBRARY_PALETTE } from "@/components/spiral-library/palette";

/**
 * NavigationPending — a thin brass line along the top of the window while a
 * page the visitor asked for is on its way.
 *
 * WHY THIS EXISTS, AND NO `loading.tsx`
 * A tap that waits on a slow connection has to be seen to have been heard. A
 * loading screen did that for the books (2026-12-20) and cost more than it gave:
 *  - it makes the page stream, and a streamed page cannot change its status once
 *    it has started: every missing or draft book answered 200 with a "Book not
 *    found" body instead of 404 (Next's own docs, loading.js § Status Codes);
 *  - on a long page it is in the HTML, before the page. React then shows the
 *    waiting screen to everyone who opens the address, and puts the page in its
 *    place 300 ms or more later, header and all (/books, 2026-12-23).
 * This line gives every internal link the same signal, and no page is held back.
 *
 * HOW IT KNOWS A TAP IS A NAVIGATION
 * It listens on the window, so it hears a click after React's own handlers on
 * the document: a handler that stopped the click (the gift box on a card) is
 * never heard. It cannot go by `defaultPrevented` — Next's <Link> prevents the
 * default of every click it navigates itself — so a link whose plain click
 * opens something in place instead (Quick View, the 3D library's book list)
 * says so with `data-opens-in-place`. The line appears only after a beat, so a
 * prefetched page that arrives at once never flashes it.
 */

/** Put on a link whose plain click opens something in place, not the page it names. */
export const OPENS_IN_PLACE = "data-opens-in-place";

/** The fields of a click this needs: what `MouseEvent` carries. */
type Click = Pick<MouseEvent, "button" | "metaKey" | "ctrlKey" | "shiftKey" | "altKey">;
type Anchor = { href: string; target: string; hasAttribute(name: string): boolean };

/**
 * The path a click is about to navigate to inside this site, or null when the
 * click starts no such navigation: a modified or non-primary click, a new tab,
 * a download, a link that opens something in place, another origin, or a link
 * to the page already open (a hash or a query on the same path).
 */
export function navigationTarget(
  click: Click,
  anchor: Anchor | null,
  here: { origin: string; pathname: string },
): string | null {
  if (!anchor) return null;
  if (click.button !== 0 || click.metaKey || click.ctrlKey || click.shiftKey || click.altKey) return null;
  if (anchor.target && anchor.target !== "_self") return null;
  if (anchor.hasAttribute("download") || anchor.hasAttribute(OPENS_IN_PLACE)) return null;
  let url: URL;
  try {
    url = new URL(anchor.href, here.origin);
  } catch {
    return null;
  }
  if (url.origin !== here.origin) return null;
  if (url.pathname === here.pathname) return null;
  return url.pathname;
}

/** A navigation that never lands (offline, a refused request) must not leave the line running. */
const GIVE_UP_MS = 12_000;

export function NavigationPending() {
  const pathname = usePathname();
  // The path the visitor was on when they clicked. The line shows while they
  // are still on it; arriving anywhere else ends it without an effect.
  const [startedOn, setStartedOn] = useState<string | null>(null);
  const [seenPath, setSeenPath] = useState(pathname);
  if (seenPath !== pathname) {
    setSeenPath(pathname);
    setStartedOn(null);
  }
  const pending = startedOn !== null && startedOn === pathname;

  useEffect(() => {
    function onClick(e: MouseEvent) {
      const anchor = e.target instanceof Element ? e.target.closest("a") : null;
      if (navigationTarget(e, anchor, window.location)) setStartedOn(pathname);
    }
    window.addEventListener("click", onClick);
    return () => window.removeEventListener("click", onClick);
  }, [pathname]);

  useEffect(() => {
    if (!pending) return;
    const t = window.setTimeout(() => setStartedOn(null), GIVE_UP_MS);
    return () => window.clearTimeout(t);
  }, [pending]);

  return (
    <>
      <div
        aria-hidden="true"
        data-navigation-pending={pending ? "true" : "false"}
        className="navigation-pending"
        style={{ "--navigation-pending-colour": LIBRARY_PALETTE.brass } as CSSProperties}
      />
      <span role="status" className="sr-only">
        {pending ? "Loading…" : ""}
      </span>
    </>
  );
}
