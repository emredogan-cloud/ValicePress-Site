/**
 * Sentry — browser runtime init.
 *
 * ⚠ WHY THIS FILE EXISTS AND `sentry.client.config.ts` NO LONGER RUNS.
 * Up to @sentry/nextjs v8, the build plugin auto-loaded `sentry.client.config
 * .ts` into the client bundle, and that file's own header still says so. From
 * v9 the browser half moved to `instrumentation-client.ts`, which Next.js
 * loads itself — beside `app/`, which in this project means `src/`. This
 * repository is on @sentry/nextjs 10.55.0 and Next 16.2.6, so
 * `sentry.client.config.ts` has not been executing.
 *
 * It was invisible because the old file no-ops without a DSN, and there was no
 * DSN until 2026-09-19. When one was set, a search of every JavaScript chunk
 * the home page loads found no reference to the ingest host at all — which is
 * what sent us looking here.
 *
 * The server half had the mirror-image fault: `instrumentation.ts` sat at the
 * repository root rather than in `src/`, so `register()` never ran either.
 * Both halves were wired, neither was loaded, and nothing said so.
 *
 * ⚠ THE LIBRARY COMES LATE, ON PURPOSE. It is 60 KB, and it used to come before
 * the page's own code on every page: a third of a second of a slow phone's line,
 * taken from the picture the visitor came for. It is fetched when the page is
 * loaded and idle, or at once when something goes wrong. Until it is here this
 * file keeps every uncaught error itself and hands them over, so an error on the
 * first screen is reported as before.
 *
 * Graceful degradation is kept exactly as it was: no `NEXT_PUBLIC_SENTRY_DSN`,
 * no `init` — and now nothing is fetched either.
 */
import { whenQuiet } from "@/lib/when-quiet";

const dsn = process.env.NEXT_PUBLIC_SENTRY_DSN;

/** A page that fails in a loop does not fill the memory. */
const MOST = 20;

type Started = ReturnType<typeof import("@/lib/sentry-browser").startSentry>;
let started: Started | undefined;

if (dsn) {
  const early: unknown[] = [];
  let asked = false;

  const start = () => {
    if (asked) return;
    asked = true;
    import("@/lib/sentry-browser")
      .then(({ startSentry }) => {
        window.removeEventListener("error", onError);
        window.removeEventListener("unhandledrejection", onRejection);
        started = startSentry(dsn, early);
      })
      // A blocked or lost library is no reason to trouble the page.
      .catch(() => {});
  };
  const keep = (error: unknown) => {
    if (early.length < MOST) early.push(error);
    start();
  };
  // Without an `error` the event comes from a picture that did not load, or from a script of another origin.
  const onError = (event: ErrorEvent) => event.error && keep(event.error);
  const onRejection = (event: PromiseRejectionEvent) => keep(event.reason);

  window.addEventListener("error", onError);
  window.addEventListener("unhandledrejection", onRejection);
  whenQuiet(start);
}

/**
 * Router transition instrumentation. Without this, a client-side navigation is
 * invisible to Sentry's performance data and an error after a soft navigation
 * is attributed to the page the visitor first landed on.
 */
export function onRouterTransitionStart(href: string, kind: string) {
  started?.captureRouterTransitionStart(href, kind);
}
