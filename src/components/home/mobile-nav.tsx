"use client";

import { Menu, X } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useCallback, useRef, useState } from "react";
import { createPortal } from "react-dom";

import { SocialLinks } from "@/components/brand/social-links";
import type { ActiveNavSection, NavItem } from "@/components/home/cinematic-header";
import { LightChoice } from "@/components/light/light-switch";
import { useOverlay } from "@/lib/overlay/use-overlay";

/**
 * The menu, for every screen without room for the header's row of links (under
 * 1024px). It lists what the row lists, plus Search and the pages under "Books",
 * the choice of light, and the four networks.
 *
 * ACCESSIBILITY CONTRACT (`mobile-nav.test.tsx` and the device suite hold it)
 *   - the trigger is 44px, labelled, with aria-expanded and aria-controls
 *   - the panel is a labelled modal dialog
 *   - focus moves into it on open, stays inside, and returns to the trigger
 *   - Escape, the backdrop and choosing a destination all close it
 *   - the page behind cannot scroll
 *   - reduced motion: no slide, no fade
 *
 * THE OVERLAY IS PORTALLED TO <body>, AND MUST STAY THAT WAY. The header has a
 * `backdrop-filter`, which makes it the containing block of any `position: fixed`
 * descendant: a panel rendered inside it is laid out against the bar, not the
 * window. It once looked right in a DOM dump and could not be tapped at all.
 */

export function MobileNav({
  items,
  active,
}: {
  items: readonly NavItem[];
  active?: ActiveNavSection;
}) {
  const [open, setOpen] = useState(false);
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const panelRef = useRef<HTMLDivElement | null>(null);
  const pathname = usePathname();

  const close = useCallback(() => setOpen(false), []);

  // Close on navigation. The header persists across route changes, so without
  // this the panel would still be open on the page the reader just chose —
  // including on a browser back/forward, which no onClick would catch.
  // Adjusting state during render (React's documented pattern) rather than in
  // an effect: it closes a frame earlier and avoids setState-in-effect.
  const [renderedPath, setRenderedPath] = useState(pathname);
  if (renderedPath !== pathname) {
    setRenderedPath(pathname);
    if (open) setOpen(false);
  }

  // Scroll lock, focus in, trap and return, and Escape come from the shared hook.
  //
  // `history: false`: the menu adds no history entry. It used to, so that Back would
  // close it; taking that entry off again with `history.back()` while the chosen page
  // was still loading made Next.js discard the navigation, and the reader stayed
  // where they were. The menu closes as the route changes instead.
  //
  // `returnFocusRef`: a tap often does not focus the button, so "where focus was"
  // would be nowhere.
  useOverlay({ open, onClose: close, panelRef, returnFocusRef: triggerRef, history: false });

  const link =
    "flex min-h-11 items-center underline-offset-[0.25em] hover:underline aria-[current=page]:font-bold aria-[current=page]:underline aria-[current=page]:decoration-glow aria-[current=page]:decoration-[3px]";

  return (
    <div className="lg:hidden">
      <button
        ref={triggerRef}
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-label="Menu"
        aria-expanded={open}
        aria-controls="mobile-nav-panel"
        aria-haspopup="dialog"
        className="flex h-11 w-11 cursor-pointer items-center justify-center rounded-[3px_3px_12px_3px] text-ink transition-colors hover:bg-ink/10"
      >
        <Menu aria-hidden className="h-6 w-6" />
      </button>

      {/* `open` can only become true from a click, after hydration, so the portal is never part of server HTML. */}
      {open &&
        createPortal(
          <>
            <div
              aria-hidden
              onClick={close}
              className="fixed inset-0 z-[60] bg-black/55 motion-safe:animate-in motion-safe:fade-in motion-safe:duration-200"
            />
            <div
              ref={panelRef}
              id="mobile-nav-panel"
              role="dialog"
              aria-modal="true"
              aria-labelledby="mobile-nav-heading"
              // Focusable, so the overlay hook can move focus into it: a <div> ignores .focus() without a tabindex.
              tabIndex={-1}
              className="chrome fixed inset-y-0 right-0 z-[70] flex w-[88%] max-w-md flex-col overflow-y-auto overscroll-contain bg-ground font-text text-ink outline-none motion-safe:animate-in motion-safe:slide-in-from-right motion-safe:duration-300"
              style={{
                paddingTop: "env(safe-area-inset-top)",
                paddingBottom: "env(safe-area-inset-bottom)",
                paddingRight: "env(safe-area-inset-right)",
              }}
            >
              <div className="flex h-[4.5rem] shrink-0 items-center justify-between pl-6 pr-3">
                <h2 id="mobile-nav-heading" className="text-[1.125rem] text-fg-soft">
                  Browse
                </h2>
                <button
                  type="button"
                  onClick={close}
                  aria-label="Close menu"
                  className="flex h-11 w-11 cursor-pointer items-center justify-center rounded-[3px_3px_12px_3px] transition-colors hover:bg-ink/10"
                >
                  <X aria-hidden className="h-6 w-6" />
                </button>
              </div>

              <nav aria-label="Primary" className="px-6 pb-8">
                <ul>
                  {items.map((item) => (
                    <li key={item.key} className="border-t border-ink/15 py-1.5">
                      {/* Closed at the tap: Next dispatches the navigation in the same handler, and React applies this
                          close after it. Waiting for the route would leave the menu open over the old page, and for
                          good when the link is the page already open. */}
                      <Link
                        href={item.href}
                        aria-current={item.key === active ? "page" : undefined}
                        onClick={close}
                        className={`${link} font-serif text-[1.75rem] leading-tight tracking-[-0.01em]`}
                      >
                        {item.label}
                      </Link>
                      {item.within && (
                        <ul className="flex flex-wrap gap-x-5 pb-1 text-[1.0625rem]">
                          {item.within.map((page) => (
                            <li key={page.key}>
                              <Link href={page.href} aria-current={page.key === active ? "page" : undefined} onClick={close} className={link}>
                                {page.label}
                              </Link>
                            </li>
                          ))}
                        </ul>
                      )}
                    </li>
                  ))}
                </ul>
              </nav>

              <div className="mt-auto shrink-0 px-6 pb-6">
                <LightChoice className="mb-6" />
                {/* The four networks: the same list the footer and the About page read. */}
                <p className="text-fg-soft">Follow Valice Press</p>
                <SocialLinks className="-ml-3" itemClassName="h-12 w-12" />
              </div>
            </div>
          </>,
          document.body,
        )}
    </div>
  );
}
