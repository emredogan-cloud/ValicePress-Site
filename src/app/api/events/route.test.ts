import { NextRequest } from "next/server";
import { afterEach, describe, expect, it, vi } from "vitest";

import { analyticsEvents, libraryEvents } from "@/lib/db/schema";

/**
 * POST /api/events — where each event is written. The database is a stand-in
 * that keeps what it was asked to insert, and can be told to refuse a table
 * (as `library_events` refuses until its migration is applied).
 */
const store = vi.hoisted(() => ({
  rows: [] as Array<{ table: unknown; row: Record<string, unknown> }>,
  refuse: new Set<unknown>(),
}));

vi.mock("@/lib/db", () => ({
  db: {
    insert: (table: unknown) => ({
      values: async (row: Record<string, unknown>) => {
        if (store.refuse.has(table)) throw new Error('relation "library_events" does not exist');
        store.rows.push({ table, row });
      },
    }),
  },
}));

const { POST } = await import("./route");

function beacon(body: unknown, headers: Record<string, string> = {}) {
  const text = JSON.stringify(body);
  return new NextRequest("https://valicepress.com/api/events", {
    method: "POST",
    body: text,
    headers: { "content-type": "application/json", "content-length": String(text.length), referer: "https://valicepress.com/library", ...headers },
  });
}
const into = (table: unknown) => store.rows.filter((r) => r.table === table).map((r) => r.row);

afterEach(() => {
  store.rows = [];
  store.refuse.clear();
  vi.restoreAllMocks();
});

describe("POST /api/events — library events get their own table", () => {
  it("writes a library event to analytics_events as before, and to library_events with its columns", async () => {
    const res = await POST(
      beacon({ event: "library_book_open", props: { slug: "hold-short", shelf: "new", input: "pointer", view: "3d" }, path: "/library" }),
    );
    expect(res.status).toBe(204);
    expect(into(analyticsEvents)).toEqual([
      expect.objectContaining({ event: "library_book_open", bookSlug: "hold-short", path: "/library", source: "client", referrerHost: "valicepress.com" }),
    ]);
    expect(into(libraryEvents)).toEqual([
      expect.objectContaining({
        event: "library_book_open",
        view: "3d",
        shelf: "new",
        input: "pointer",
        bookSlug: "hold-short",
        path: "/library",
        props: { slug: "hold-short", shelf: "new", input: "pointer", view: "3d" },
      }),
    ]);
  });

  it("writes any other event to analytics_events only", async () => {
    await POST(beacon({ event: "quick_view_open", props: { slug: "hold-short", source: "library" }, path: "/library" }));
    expect(into(analyticsEvents)).toHaveLength(1);
    expect(into(libraryEvents)).toHaveLength(0);
  });

  it("still answers 204, and keeps the analytics_events row, when library_events cannot be written", async () => {
    store.refuse.add(libraryEvents);
    const logged = vi.spyOn(console, "error").mockImplementation(() => {});
    const res = await POST(beacon({ event: "library_ready", props: { first_frame_ms: 684, revealed_ms: 719, via: "covers", quality: "high" } }));
    expect(res.status).toBe(204);
    expect(into(analyticsEvents)).toHaveLength(1);
    expect(logged).toHaveBeenCalledWith("[api/events] library_events insert failed:", 'relation "library_events" does not exist');
  });

  it("writes nothing for internal traffic or an unknown event", async () => {
    await POST(beacon({ event: "library_mode", props: { renderer: "webgl" } }, { "x-valice-internal": "1" }));
    await POST(beacon({ event: "library_secret", props: {} }));
    expect(store.rows).toEqual([]);
  });
});
