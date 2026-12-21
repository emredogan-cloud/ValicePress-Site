"use client";

import { Menu, X } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useCallback, useRef, useState } from "react";
import { createPortal } from "react-dom";

import { SocialLinks } from "@/components/brand/social-links";
import type { ActiveNavSection } from "@/components/home/cinematic-header";
import { useOverlay } from "@/lib/overlay/use-overlay";

/**
 * <MobileNav> — the phone-width navigation for the cinematic header.
 *
 * WHY THIS EXISTS
 * The header's primary nav was `hidden … md:flex` (Phase 9 moved it to
 * `lg:flex`, the logo tile to `xl:flex`), and no drawer, hamburger or overflow menu existed anywhere in
 * the codebase. Below 768px that left four controls — wordmark, search,
 * cart, account — and **no browse destination at all**: All books, Ebooks,
 * Authors, Categories, Blog and About were unreachable from the header on a
 * phone. Measured on the Redmi at 392px:
 * `headerLinks: ["/", "/search", "/cart", "/account/library"]`,
 * `hasMenuButton: false`. That was the roadmap's only P0.
 *
 * SCOPE
 * Strictly `xl:hidden`. At 1280px and above the horizontal nav is the authority and
 * this component renders nothing — the desktop composition is untouched by design,
 * not by luck.
 *
 * The boundary was `md:` (768px) until Phase 9 measured the band it covers: the
 * desktop header needs 987px, so between 768 and 1023 it appeared, did not fit,
 * and pushed every route 219px wider than the viewport. That moved it to `lg:`
 * (1024px) with 37px to spare — and then the logo tile (56px with its gap) made
 * the row 159px wider than a 1024px screen. The drawer now carries navigation up
 * to 1279px, with the search pill, cart and account still beside it.
 *
 * ACCESSIBILITY CONTRACT
 *   - trigger is >= 44x44 CSS px, labelled, with aria-expanded/aria-controls
 *   - panel is role="dialog" aria-modal, labelled by its own heading
 *   - focus moves into the panel on open and returns to the trigger on close
 *   - Tab and Shift+Tab are trapped inside the panel
 *   - Escape closes; so does a backdrop tap; so does choosing a destination
 *     (closed at the tap, the route follows), and so does any other navigation
 *   - the page behind cannot scroll while the panel is open
 *   - aria-current="page" marks the active destination
 *   - honours prefers-reduced-motion (no slide, no fade)
 *
 * A hand-rolled dialog rather than <dialog>: the focus and scroll behaviour is
 * fully under our control and verifiable on the one device we actually have.
 * There is no iOS device in this project's matrix, so relying on <dialog>'s
 * platform behaviour would be an untested assumption.
 *
 * THE OVERLAY IS PORTALLED TO <body>, AND MUST STAY THAT WAY.
 * The header carries `backdrop-blur-xl`. A `backdrop-filter` establishes a
 * containing block for `position: fixed` descendants, so an overlay rendered
 * inside the header is positioned and sized against the 64px header rather
 * than the viewport. Measured on the Redmi before the portal: the panel came
 * out 338x64 at the header's origin, and `elementFromPoint` over every drawer
 * link returned the hero text behind it — the drawer looked right in a DOM
 * dump and was completely untappable. Only the real-device interaction test
 * caught it.
 */

type NavEntry = { key: ActiveNavSection; label: string; href: string; prefetch?: false };

export function MobileNav({
  items,
  active,
}: {
  items: readonly NavEntry[];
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

  // Scroll lock, focus in / trap / return and Escape (top overlay only) come
  // from the shared overlay hook — the same one the `Dialog` uses — instead of
  // a private copy of each.
  //
  // `history: false` — THE DRAWER ADDS NO HISTORY ENTRY. Every link in it
  // leaves the page, and the entry it used to push (so that Back would close
  // it) broke exactly that: closing the drawer while the chosen page was still
  // loading took the entry off with `history.back()`, and Next.js treats the
  // popstate that follows as a Back navigation, which discards the navigation
  // still in flight — the reader tapped "All books" and stayed where they were
  // (2026-12-20). An entry left behind by a navigation that did complete was a
  // copy of the page underneath, so the next Back press appeared to do nothing.
  // Back now does what Back does on any page; the drawer closes as the route
  // changes.
  //
  // What this component learned first and the hook now encodes for everyone:
  // `overflow: hidden` on <body> alone is not enough, because `html` carries
  // `h-full` and IS the scrolling element (measured on the Redmi:
  // window.scrollBy(0,400) moved the page from 0 to 400 with body locked), so
  // html is locked too; and `position: fixed` on body is avoided because it
  // jumps the reader's scroll position to the top.
  //
  // `returnFocusRef`: a tap often does not focus the hamburger, so
  // `document.activeElement` at open time is <body> and "return to where you
  // were" would return nowhere.
  useOverlay({ open, onClose: close, panelRef, returnFocusRef: triggerRef, history: false });

  return (
    <div className="xl:hidden">
      <button
        ref={triggerRef}
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-label="Menu"
        aria-expanded={open}
        aria-controls="mobile-nav-panel"
        aria-haspopup="dialog"
        className="flex h-11 w-11 items-center justify-center rounded-full border border-white/[0.08] bg-white/[0.03] text-fg-mid transition-colors hover:text-fg-hi focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-bright/60"
      >
        <Menu aria-hidden className="h-5 w-5" />
      </button>

      {/* `open` can only become true from a click, i.e. after hydration, so the
          portal never renders during SSR and there is no hydration mismatch. */}
      {open && createPortal(
        <>
          {/* Backdrop. Sits above the sticky header (z-50) so nothing behind
              the panel is reachable by touch. */}
          <div
            aria-hidden
            onClick={close}
            className="fixed inset-0 z-[60] bg-black/70 backdrop-blur-sm motion-safe:animate-in motion-safe:fade-in motion-safe:duration-200"
          />

          <div
            ref={panelRef}
            id="mobile-nav-panel"
            role="dialog"
            aria-modal="true"
            aria-labelledby="mobile-nav-heading"
            // Focusable so the overlay hook can move focus INTO the panel on open (a <div> ignores
            // .focus() without a tabindex — the drawer opened with focus left on the page behind it).
            tabIndex={-1}
            className="fixed inset-y-0 right-0 z-[70] flex w-[86%] max-w-sm flex-col outline-none border-l border-white/[0.08] bg-[#0a1410] shadow-[0_0_60px_-10px_rgba(0,0,0,0.9)] motion-safe:animate-in motion-safe:slide-in-from-right motion-safe:duration-300"
            style={{
              // Phase 2 turned on `viewport-fit=cover`, so these are live.
              // The panel is flush to the right edge, hence the right inset;
              // the bottom one clears the gesture bar.
              paddingTop: "env(safe-area-inset-top)",
              paddingBottom: "env(safe-area-inset-bottom)",
              paddingRight: "env(safe-area-inset-right)",
            }}
          >
            {/* Emerald hairline, matching the house card treatment */}
            <div
              aria-hidden
              className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-[#33f0aa]/40 to-transparent"
            />

            <div className="flex h-16 shrink-0 items-center justify-between px-5">
              <h2
                id="mobile-nav-heading"
                className="font-serif text-[15px] font-medium text-fg-hi"
              >
                Browse
              </h2>
              <button
                type="button"
                onClick={close}
                aria-label="Close menu"
                className="flex h-11 w-11 items-center justify-center rounded-full border border-white/[0.08] bg-white/[0.03] text-fg-mid transition-colors hover:text-fg-hi focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-bright/60"
              >
                <X aria-hidden className="h-5 w-5" />
              </button>
            </div>

            <nav
              aria-label="Primary"
              className="flex-1 overflow-y-auto overscroll-contain px-3 pb-6"
            >
              <ul className="flex flex-col gap-1">
                {items.map((item) => {
                  const isActive = item.key === active;
                  return (
                    <li key={item.key}>
                      <Link
                        href={item.href}
                        prefetch={item.prefetch}
                        aria-current={isActive ? "page" : undefined}
                        /* Closed at the tap. Next's <Link> runs this first and
                           dispatches the navigation in the same handler; the
                           close is a state update React applies afterwards, so
                           the navigation is already under way when the anchor
                           unmounts. (A close here used to lose the navigation —
                           tap landed, panel closed, route never changed. That
                           was the history entry's `history.back()` cancelling
                           it, not the unmount; see `history: false` above.)
                           Waiting for the pathname instead left the drawer open
                           over a page that had not changed yet — and for good
                           when the link was the page already open. */
                        onClick={close}
                        className={`relative flex min-h-12 items-center rounded-xl px-4 text-[15px] transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-bright/60 ${
                          isActive
                            ? "bg-white/[0.05] text-fg-hi"
                            : "text-fg-mid hover:bg-white/[0.03] hover:text-fg-hi"
                        }`}
                      >
                        {isActive && (
                          <span
                            aria-hidden
                            className="absolute left-0 top-1/2 h-5 w-[2px] -translate-y-1/2 rounded-full bg-[#33f0aa] shadow-[0_0_10px_#33f0aa]"
                          />
                        )}
                        {item.label}
                      </Link>
                    </li>
                  );
                })}
              </ul>
            </nav>

            {/* The press's four networks — the same list the footer and About page read. */}
            <div className="shrink-0 border-t border-white/[0.07] px-5 pb-4 pt-4">
              <p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-fg-soft">Follow Valice Press</p>
              <SocialLinks className="-ml-2 mt-1" itemClassName="h-12 w-12" />
            </div>
          </div>
        </>,
        document.body,
      )}
    </div>
  );
}
