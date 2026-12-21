/**
 * Which requests the perimeter rate limit counts (`checkRateLimit` in
 * `src/proxy.ts`: 100 requests per 10 s per address).
 *
 * NOT A READER TURNING PAGES. Next.js prefetches every link that comes into
 * view — on the home page that is dozens of routes, each fetched in more than
 * one request — and every one of those prefetches was counted. A reader on a
 * link-heavy page could spend the whole budget without clicking anything. The
 * click that followed was answered 429; Next fell back to loading the page in
 * full, that load was answered 429 too, and "All books" either opened on a
 * plain-text "Too many requests" page or seemed to do nothing until a reload
 * (2026-12-20).
 *
 * So a GET or HEAD for a public page is not counted, whatever kind of request
 * it is — a document, a client navigation (`RSC: 1`), a prefetch
 * (`Next-Router-Prefetch: 1`, `?_rsc=`). The rule looks at the method and the
 * path only: those headers are the client's to set, so an exemption keyed on
 * them would exempt whoever sets them, and the paths it leaves out are the
 * same either way.
 *
 * What the limit is FOR stays counted:
 *  - every method but GET and HEAD — forms, Server Actions, webhooks, uploads;
 *  - every API route and everything behind sign-in (`routeNeedsClerkContext`:
 *    /api, /trpc, /account, /admin, /order, /read), so an abusive client still
 *    cannot spend Clerk's budget or the API's;
 *  - Clerk's handshake return trips;
 *  - the GETs outside /api that do real work on every request
 *    (`COUNTED_GET_PREFIXES`).
 * A public page is otherwise served from the prerendered cache, or does the
 * work any visitor's first look at it does.
 */

import { isClerkReturnTrip, routeNeedsClerkContext } from "@/lib/clerk-scope";

/**
 * GET routes outside /api whose every request does real work, counted like an
 * API: `/download/<token>` reads the database and streams a book from storage;
 * `/search?q=` runs a full-text query and `/cart` reads the database for the
 * cart's books, both uncached — the public pages a hostile client would hammer.
 * Each is a single header link, so a reader's prefetches of them cost a request
 * or two a page, not the dozens the catalogue's links do.
 */
const COUNTED_GET_PREFIXES = ["/download", "/search", "/cart"] as const;

export interface RateLimitScopeRequest {
  /** HTTP method, e.g. `"GET"`. */
  method: string;
  /** Path portion of the URL. */
  pathname: string;
  /** Query string including the leading `?`, or `""`. */
  search?: string | null;
}

/** `true` when the perimeter rate limit applies to this request. */
export function rateLimitApplies(req: RateLimitScopeRequest): boolean {
  if (req.method !== "GET" && req.method !== "HEAD") return true;
  if (routeNeedsClerkContext(req.pathname)) return true;
  if (COUNTED_GET_PREFIXES.some((p) => req.pathname === p || req.pathname.startsWith(`${p}/`))) return true;
  if (isClerkReturnTrip(req.search)) return true;
  return false;
}
