import { NextResponse, type NextRequest } from "next/server";

import { db } from "@/lib/db";
import { analyticsEvents, libraryEvents } from "@/lib/db/schema";
import { validateEventPayload } from "@/lib/event-payload";
import { isInternalRequest } from "@/lib/internal-traffic";
import { isLibraryEvent, toLibraryEventRow } from "@/lib/library-events";

/**
 * POST /api/events — first-party funnel event sink.
 *
 * Why it exists: Vercel Web Analytics custom events are dropped on the Hobby
 * plan, so `trackEvent` also beacons here. This route is the only place the
 * events are actually recorded.
 *
 * Contract, enforced not advised:
 *   - `event` must be one of ANALYTICS_EVENTS; anything else is dropped.
 *   - `props` is an object of at most 12 keys, each a string (≤ 120 chars),
 *     number, boolean or null; keys that look like PII (`email`, `name`,
 *     `address`, `phone`, `query`, `q`, `search`) are refused outright.
 *   - `path` is a pathname (no query string, ≤ 200 chars) or nothing.
 *   - The referrer HOST is taken from the Referer header; never the URL.
 *   - Body over 2 KB → 413. Bad body → 204 anyway: a beacon is fire-and-
 *     forget and the page must never see an error from analytics.
 *
 * The response is always 204 unless the payload is oversize; a database
 * failure is logged and swallowed for the same reason.
 *
 * A library event (`library_*`) is also written, typed, to `library_events`
 * (2026-12-22; see the table in the schema). The two writes are independent:
 * the `analytics_events` row is written as before — the admin's per-event
 * counts read it — and a `library_events` row that cannot be written (before
 * that table's migration is applied, say) is logged and loses nothing.
 */

const MAX_BODY_BYTES = 2048;
function referrerHost(req: NextRequest): string | null {
  const ref = req.headers.get("referer");
  if (!ref) return null;
  try {
    return new URL(ref).host.slice(0, 120);
  } catch {
    return null;
  }
}

export async function POST(req: NextRequest) {
  // Internal traffic is acknowledged and discarded. The Founder checking the
  // storefront is not a customer, and neither is a verification script.
  if (isInternalRequest(req.headers)) return new NextResponse(null, { status: 204 });
  const len = Number(req.headers.get("content-length") ?? "0");
  if (len > MAX_BODY_BYTES) {
    return new NextResponse(null, { status: 413 });
  }
  let raw: unknown;
  try {
    const text = await req.text();
    if (text.length > MAX_BODY_BYTES) return new NextResponse(null, { status: 413 });
    raw = JSON.parse(text);
  } catch {
    return new NextResponse(null, { status: 204 });
  }
  const v = validateEventPayload(raw);
  if (!v.ok) return new NextResponse(null, { status: 204 });

  const writes: Array<[string, Promise<unknown>]> = [
    [
      "analytics_events",
      db.insert(analyticsEvents).values({
        event: v.event,
        props: v.props,
        path: v.path,
        referrerHost: referrerHost(req),
        bookSlug: v.bookSlug,
        source: "client",
      }),
    ],
  ];
  if (isLibraryEvent(v.event)) {
    writes.push(["library_events", db.insert(libraryEvents).values(toLibraryEventRow(v.event, v.props, v.path, v.bookSlug))]);
  }
  const results = await Promise.allSettled(writes.map(([, write]) => write));
  results.forEach((r, i) => {
    if (r.status === "rejected") {
      console.error(
        `[api/events] ${writes[i][0]} insert failed:`,
        r.reason instanceof Error ? r.reason.message : r.reason,
      );
    }
  });
  return new NextResponse(null, { status: 204 });
}
