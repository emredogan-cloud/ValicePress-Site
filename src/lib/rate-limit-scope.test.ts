import { describe, expect, it } from "vitest";

import { rateLimitApplies } from "./rate-limit-scope";

const get = (pathname: string, search = "") => rateLimitApplies({ method: "GET", pathname, search });

describe("rateLimitApplies — a reader turning pages is not counted", () => {
  it("leaves out a GET or HEAD of a public page: a document, a client navigation, a prefetch", () => {
    for (const p of [
      "/",
      "/books",
      "/books/kwaidan",
      "/ebooks",
      "/authors/lafcadio-hearn",
      "/categories/myth-and-folklore",
      "/blog/royal-game-of-ur-rules",
      "/about",
      "/studio",
      "/studio/crown-collection",
      "/shirts",
      "/contact",
      "/unsubscribe",
      "/companion/world-games",
      "/sitemap.xml",
    ]) {
      expect(get(p), p).toBe(false);
      expect(rateLimitApplies({ method: "HEAD", pathname: p, search: "" }), `HEAD ${p}`).toBe(false);
    }
    // What a Next prefetch or client navigation looks like on the wire: the page's own path, with `_rsc`.
    expect(get("/books", "?_rsc=1x2y3")).toBe(false);
    expect(get("/", "?utm_source=newsletter")).toBe(false);
  });

  it("still counts every API route and everything behind sign-in, GETs included", () => {
    for (const p of [
      "/api/events",
      "/api/cart",
      "/api/free-book",
      "/api/webhooks/lemonsqueezy",
      "/trpc/x",
      "/account",
      "/account/library",
      "/admin/books",
      "/order/abc",
      "/read/123",
    ]) {
      expect(get(p), p).toBe(true);
    }
  });

  it("still counts forms, Server Actions and every other non-GET request, on any path", () => {
    for (const method of ["POST", "PUT", "PATCH", "DELETE", "OPTIONS"]) {
      expect(rateLimitApplies({ method, pathname: "/books/kwaidan", search: "" }), method).toBe(true);
      expect(rateLimitApplies({ method, pathname: "/", search: "" }), method).toBe(true);
    }
  });

  it("still counts the pages that hit the database on every request, and Clerk's handshake return trips", () => {
    expect(get("/download/abc123")).toBe(true);
    expect(get("/download")).toBe(true);
    expect(get("/search", "?q=myth")).toBe(true);
    expect(get("/search")).toBe(true);
    expect(get("/cart")).toBe(true);
    expect(rateLimitApplies({ method: "HEAD", pathname: "/search", search: "?q=myth" })).toBe(true);
    expect(get("/downloads-faq")).toBe(false); // a prefix matches on a path boundary only
    expect(get("/cartography")).toBe(false);
    expect(get("/books", "?__clerk_handshake=eyJ")).toBe(true);
  });
});
