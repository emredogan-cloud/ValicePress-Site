import { describe, expect, it, vi } from "vitest";

import { shareByKey } from "./share";

/** A load the test finishes by hand. */
function loads() {
  const started: Array<{ key: string; signal: AbortSignal; priority: number; finish: (v: string) => void; fail: (e: unknown) => void }> = [];
  const load = vi.fn((key: string, signal: AbortSignal, priority: number) =>
    new Promise<string>((finish, fail) => started.push({ key, signal, priority, finish, fail })),
  );
  return { started, load };
}
const settle = () => new Promise((r) => setTimeout(r, 0));

describe("shareByKey — a cover on two shelves is loaded once", () => {
  it("starts one load per key, at the first asker's priority, and hands every holder the same value", async () => {
    const { started, load } = loads();
    const dispose = vi.fn();
    const acquire = shareByKey(load, dispose);
    const a = acquire("/c.webp", 0);
    const b = acquire("/c.webp", 5);
    expect(load).toHaveBeenCalledTimes(1);
    expect(started[0].priority).toBe(0);
    started[0].finish("texture");
    expect(await a.value).toBe("texture");
    expect(await b.value).toBe("texture");
  });

  it("disposes only when the last holder lets go — and loads afresh after that", async () => {
    const { started, load } = loads();
    const dispose = vi.fn();
    const acquire = shareByKey(load, dispose);
    const a = acquire("/c.webp", 0);
    const b = acquire("/c.webp", 0);
    started[0].finish("texture");
    await settle();
    a.release();
    a.release(); // twice is once
    expect(dispose).not.toHaveBeenCalled();
    b.release();
    expect(dispose).toHaveBeenCalledWith("texture");
    expect(dispose).toHaveBeenCalledTimes(1);
    acquire("/c.webp", 0);
    expect(load).toHaveBeenCalledTimes(2);
  });

  it("aborts a load nobody holds any more, and disposes one that finishes after all let go", async () => {
    const { started, load } = loads();
    const dispose = vi.fn();
    const acquire = shareByKey(load, dispose);
    const a = acquire("/c.webp", 0);
    a.release();
    expect(started[0].signal.aborted).toBe(true);
    started[0].finish("late"); // decoded before the abort could stop it
    await settle();
    expect(dispose).toHaveBeenCalledWith("late");
  });

  it("keeps keys apart, and a failed load disposes nothing", async () => {
    const { started, load } = loads();
    const dispose = vi.fn();
    const acquire = shareByKey(load, dispose);
    const a = acquire("/a.webp", 0);
    const b = acquire("/b.webp", 0);
    expect(load).toHaveBeenCalledTimes(2);
    started[0].fail(new Error("HTTP 404"));
    await expect(a.value).rejects.toThrow("HTTP 404");
    a.release();
    started[1].finish("b");
    await settle();
    b.release();
    expect(dispose.mock.calls).toEqual([["b"]]);
  });
});
