"use client";

import { usePathname } from "next/navigation";
import { useEffect, useLayoutEffect } from "react";

import { followClock, subscribeLight } from "@/lib/light";

/** The browser's own bar takes the colour the page is painted in. */
function matchBrowserBar() {
  const ground = getComputedStyle(document.documentElement).backgroundColor;
  for (const meta of document.querySelectorAll<HTMLMetaElement>('meta[name="theme-color"]')) {
    if (meta.content !== ground) meta.content = ground;
  }
}

/**
 * Keeps the page's light true after the first paint. Renders nothing.
 *
 * `LIGHT_SCRIPT` decides day or night while the page is parsed; from then on
 *  - time passes: once a minute, and when the tab is looked at again, the hour
 *    follows the clock, so a page left open at dusk turns to night;
 *  - the browser's bar follows the ground of each page and each change of light.
 */
export function LightKeeper() {
  const pathname = usePathname();

  // Development only: React's strict-mode remount clears the attributes it did not
  // write on <html>. In production the script's value stands and this repeats it.
  useLayoutEffect(followClock, []);

  useEffect(() => {
    // The new page is in the tree now; its colours are computed a frame later.
    const frame = requestAnimationFrame(matchBrowserBar);
    return () => cancelAnimationFrame(frame);
  }, [pathname]);

  useEffect(() => {
    const onSight = () => {
      if (document.visibilityState === "visible") followClock();
    };
    const timer = window.setInterval(onSight, 60_000);
    document.addEventListener("visibilitychange", onSight);
    const stop = subscribeLight(() => requestAnimationFrame(matchBrowserBar));
    return () => {
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", onSight);
      stop();
    };
  }, []);

  return null;
}
