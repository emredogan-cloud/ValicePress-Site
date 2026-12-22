import { CinematicHeader } from "@/components/home/cinematic-header";
import { LIBRARY_PALETTE } from "@/components/spiral-library/palette";

/**
 * What a reader sees between choosing /books — "All books" in the header or
 * the phone menu — and its arriving, when that page
 * was not prefetched in full (a slow connection, a menu opened a moment ago).
 * Without it a tap that had to wait on the network changed nothing on screen,
 * and looked dead (2026-12-20).
 *
 * Next prefetches this with the route, so it is on screen at the tap. It never
 * appears in the HTML of a page that rendered in full — /books and the book
 * pages are prerendered.
 *
 * It lives in the `(index)` route group so that it wraps /books alone. A
 * `loading.js` wraps every route below its folder, and it used to sit beside
 * `[slug]`: a book page then streamed, and a streamed page cannot change its
 * status, so every missing or draft book answered 200 instead of 404
 * (2026-12-22). A book page's tap is acknowledged by <NavigationPending> in the
 * root layout instead.
 *
 * What it promises: the header /books opens with (`active="books"`), and one
 * quiet line, in the library's brass, where its content will stand.
 */
export default function BooksLoading() {
  return (
    <div className="cinematic-root">
      <CinematicHeader active="books" />
      <main id="main-content" className="relative z-10">
        <div role="status" className="grid min-h-[calc(100svh-4rem)] place-items-center px-4">
          <p
            className="text-[11px] uppercase tracking-[0.16em] sm:text-[12px]"
            style={{ color: LIBRARY_PALETTE.brass }}
          >
            Loading…
          </p>
        </div>
      </main>
    </div>
  );
}
