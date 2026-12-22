"use client";

import { useEffect } from "react";

/**
 * Until 2026-12-22 the spiral library stood on `/books`, and its rail put the
 * shelf in front into the address (`/books#shelf-romance`) so a reader could
 * share it. The tower is `/library` now. A fragment never reaches the server,
 * so no redirect can see it: the page forwards such a link itself, keeping the
 * shelf. Any other fragment is left alone.
 */
export function forwardShelfLink(location: Pick<Location, "hash" | "replace">): boolean {
  if (!/^#shelf-[a-z0-9-]+$/.test(location.hash)) return false;
  location.replace(`/library${location.hash}`);
  return true;
}

/** Renders nothing; on arrival with `#shelf-<slug>`, goes on to the same shelf on `/library`. */
export function ShelfLinkForward() {
  useEffect(() => {
    forwardShelfLink(window.location);
  }, []);
  return null;
}
