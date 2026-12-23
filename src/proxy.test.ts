// @vitest-environment node
import { unstable_doesMiddlewareMatch } from "next/experimental/testing/server";
import { NextRequest, type NextFetchEvent } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

import proxy, { config } from "./proxy";

/**
 * The proxy's rate-limit step, wired: a link prefetch or a page load never
 * reaches the limiter (one Redis call each, and a 429 that turned "All books"
 * into a plain-text error page), while forms, Server Actions and APIs do.
 * Clerk is stubbed: what it does with a request is not under test here.
 */

const limiter = vi.hoisted(() => ({ checkRateLimit: vi.fn(async (): Promise<Response | null> => null) }));
vi.mock("@/lib/rate-limit", () => limiter);
vi.mock("@clerk/nextjs/server", () => ({
  clerkMiddleware: () => async () => new Response("through clerk"),
  createRouteMatcher: () => () => false,
}));

const event = {} as NextFetchEvent;
const request = (path: string, init: { method?: string; headers?: Record<string, string> } = {}) =>
  new NextRequest(`https://valicepress.com${path}`, init);

beforeEach(() => {
  limiter.checkRateLimit.mockClear();
  limiter.checkRateLimit.mockResolvedValue(null);
});

describe("proxy — the perimeter rate limit", () => {
  it("does not consult the limiter for a page load, a client navigation or a link prefetch", async () => {
    await proxy(request("/"), event);
    await proxy(request("/books", { headers: { RSC: "1" } }), event);
    await proxy(request("/books?_rsc=a1b2", { headers: { RSC: "1", "Next-Router-Prefetch": "1" } }), event);
    await proxy(request("/books/kwaidan", { method: "HEAD" }), event);
    expect(limiter.checkRateLimit).not.toHaveBeenCalled();
  });

  it("serves the page even when the address is over its limit", async () => {
    limiter.checkRateLimit.mockResolvedValue(new Response("Too many requests. Please slow down.", { status: 429 }));
    const res = await proxy(request("/books", { headers: { RSC: "1", "Next-Router-Prefetch": "1" } }), event);
    expect(res?.status).not.toBe(429);
  });

  it("still answers 429 to a Server Action, a form post or an API call over the limit", async () => {
    limiter.checkRateLimit.mockResolvedValue(new Response("Too many requests. Please slow down.", { status: 429 }));
    const action = await proxy(request("/books/kwaidan", { method: "POST", headers: { "Next-Action": "abc" } }), event);
    const api = await proxy(request("/api/events", { method: "POST" }), event);
    const apiGet = await proxy(request("/api/cart"), event);
    expect([action?.status, api?.status, apiGet?.status]).toEqual([429, 429, 429]);
    expect(limiter.checkRateLimit).toHaveBeenCalledTimes(3);
  });
});

describe("proxy — what it is not asked about", () => {
  const asked = (path: string) => unstable_doesMiddlewareMatch({ config, nextConfig: {}, url: `https://valicepress.com${path}` });

  it("leaves pictures, films and meshes alone: they have no session, and a page asks for dozens", () => {
    const files = ["avif", "webp", "jpg", "png", "svg", "mp4", "bin"].map((kind) => `/images/studio/crown-collection/set-c847fe64-985.${kind}`);
    expect(files.filter(asked)).toEqual([]);
  });

  it("is asked about pages and the API", () => {
    expect(["/", "/studio", "/studio/crown-collection", "/api/cart"].filter((path) => !asked(path))).toEqual([]);
  });
});
