import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const DSN = "https://key@example.ingest.sentry.io/1";

const sentry = vi.hoisted(() => ({ loads: 0, init: vi.fn(), captureException: vi.fn(), captureRouterTransitionStart: vi.fn() }));
vi.mock("@sentry/nextjs", () => {
  sentry.loads += 1;
  return sentry;
});

/** The page is loaded, and idle only when the test says so. */
let idle: (() => void) | undefined;

function fail(error: Error) {
  window.dispatchEvent(new ErrorEvent("error", { error, message: error.message, cancelable: true }));
}

beforeEach(() => {
  vi.resetModules();
  vi.clearAllMocks();
  sentry.loads = 0;
  idle = undefined;
  Object.assign(window, { requestIdleCallback: vi.fn((run: () => void) => ((idle = run), 1)), cancelIdleCallback: vi.fn() });
});

afterEach(() => vi.unstubAllEnvs());

describe("Sentry in the browser", () => {
  it("is not fetched at all without an address to report to", async () => {
    vi.stubEnv("NEXT_PUBLIC_SENTRY_DSN", "");
    const { onRouterTransitionStart } = await import("./instrumentation-client");
    expect(idle).toBeUndefined();
    expect(() => onRouterTransitionStart("/studio", "push")).not.toThrow();
    expect(sentry.loads).toBe(0);
  });

  it("waits until the page is quiet, and starts with the settings the server has", async () => {
    vi.stubEnv("NEXT_PUBLIC_SENTRY_DSN", DSN);
    const { onRouterTransitionStart } = await import("./instrumentation-client");
    onRouterTransitionStart("/early", "push");
    await new Promise((done) => setTimeout(done, 20));
    expect(sentry.loads).toBe(0);

    idle!();
    await vi.waitFor(() => expect(sentry.init).toHaveBeenCalledOnce());
    expect(sentry.init).toHaveBeenCalledWith(expect.objectContaining({ dsn: DSN, tracesSampleRate: 0.1, sendDefaultPii: false }));
    expect(sentry.captureException).not.toHaveBeenCalled();

    await vi.waitFor(() => {
      onRouterTransitionStart("/studio", "push");
      expect(sentry.captureRouterTransitionStart).toHaveBeenCalledWith("/studio", "push");
    });
    expect(sentry.captureRouterTransitionStart).not.toHaveBeenCalledWith("/early", "push");
  });

  it("comes at once when something goes wrong, and reports what went wrong before it was here", async () => {
    vi.stubEnv("NEXT_PUBLIC_SENTRY_DSN", DSN);
    await import("./instrumentation-client");
    const [first, second] = [new Error("first"), new Error("second")];
    fail(first);
    window.dispatchEvent(Object.assign(new Event("unhandledrejection"), { reason: second }));

    await vi.waitFor(() => expect(sentry.captureException).toHaveBeenCalledTimes(2));
    expect(sentry.captureException).toHaveBeenNthCalledWith(1, first, { mechanism: { handled: false, type: "generic" } });
    expect(sentry.captureException).toHaveBeenNthCalledWith(2, second, { mechanism: { handled: false, type: "generic" } });
    expect(sentry.init.mock.invocationCallOrder[0]).toBeLessThan(sentry.captureException.mock.invocationCallOrder[0]);

    // From here on the library listens by itself: nothing is reported twice. (Vitest wants somebody to listen.)
    const itself = vi.fn();
    window.addEventListener("error", itself, { once: true });
    fail(new Error("third"));
    expect(itself).toHaveBeenCalledOnce();
    idle?.();
    await new Promise((done) => setTimeout(done, 20));
    expect(sentry.captureException).toHaveBeenCalledTimes(2);
    expect(sentry.init).toHaveBeenCalledOnce();
  });

  it("takes no notice of a picture that did not load", async () => {
    vi.stubEnv("NEXT_PUBLIC_SENTRY_DSN", DSN);
    await import("./instrumentation-client");
    window.dispatchEvent(new Event("error"));
    await new Promise((done) => setTimeout(done, 20));
    expect(sentry.loads).toBe(0);
  });
});
