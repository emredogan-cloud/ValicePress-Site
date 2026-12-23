import { captureException, captureRouterTransitionStart, init } from "@sentry/nextjs";

/**
 * Sentry in the browser. Only `src/instrumentation-client.ts` fetches this file, and it
 * does so with `import()`: 60 KB that no page needs in order to open.
 */
export function startSentry(dsn: string, early: readonly unknown[]) {
  init({
    dsn,
    // Sample 10% of transactions; raise temporarily when chasing a specific
    // regression. Free-tier-friendly, and the same figure the server uses.
    tracesSampleRate: 0.1,
    // Never ship form values or other personal data by default — the same PII
    // discipline as everywhere else in this codebase.
    sendDefaultPii: false,
    environment: process.env.NODE_ENV,
  });
  // What went wrong while the library was on its way. Nobody caught it, and the report says so.
  for (const error of early) captureException(error, { mechanism: { handled: false, type: "generic" } });
  return { captureRouterTransitionStart };
}
