"use client";

import { usePathname } from "next/navigation";
import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";

import { Dialog, DialogBody, DialogClose } from "@/components/ui/dialog";
import { trackEvent } from "@/lib/analytics";
import { overlayCount } from "@/lib/overlay/overlay-stack";
import { POPUP_SEEN_COOKIE } from "@/lib/visitor";

/**
 * The newsletter popup — once per person, across the whole site.
 *
 * THE RULE THIS COMPONENT EXISTS TO KEEP: a visitor meets this dialog once.
 * Not once per page, not once per session — once. Someone who sees it on the
 * homepage and then opens ten companion pages must see it exactly the one
 * time, whether they subscribed, closed it, or simply scrolled past.
 *
 * That is why the state is not in this component, nor in `sessionStorage`,
 * nor keyed by route:
 *
 *   1. A first-party cookie (`vp_np`) is the fast path. It is readable here,
 *      it is sent with every navigation, and it makes a repeat page load cost
 *      exactly nothing — no fetch, no render, no timer.
 *   2. `/api/popup` is the durable path. It recognises the visitor by browser
 *      id, by signed-in user, and by known contact, so clearing a cookie or
 *      switching device does not reset the promise.
 *
 * WHY 10 SECONDS AND NOT ON LOAD: the offer is worth something to someone who
 * is reading, and nothing to someone who has not looked yet. The timer starts
 * only after the eligibility answer comes back, so a visitor who has already
 * met it never has a timer at all.
 *
 * ACCESSIBILITY IS NOT A SETTING HERE. It is the shared `Dialog`: labelled by
 * its own heading, focus moved in on open and returned on close, focus trapped,
 * Escape / backdrop / Back close it, the app behind it is inert and cannot
 * scroll. A modal that traps a keyboard user is worse than no modal.
 *
 * IT NEVER OPENS ON TOP OF SOMETHING THE READER IS DOING. The timer used to
 * fire into whatever was on screen — a book's quick view, a half-typed email on
 * a lead-magnet page — lock the page, and pull focus out of the field. Now it
 * waits until no other overlay is open, nobody is typing, and no section that
 * is explored by scrolling (`data-holds-popup`: the spiral library on /books)
 * is on screen — a dialog that locked the page in the middle of that descent
 * would take away the scroll the library is built on. Once the reader has
 * scrolled on past it, the popup is free to appear as anywhere else.
 *
 * WHAT IT PROMISES IS WHAT IT DOES. The consent sentence is the same sentence
 * stored on the subscriber record. There is no countdown, no "limited", no
 * "only today" — the press has no such offer, so the popup does not invent
 * one.
 */

const CONSENT_TEXT =
  "I agree to receive occasional email from Valice Press about new books and editions. I can unsubscribe at any time.";

const DELAY_MS = 10_000;

/**
 * Where a dialog asking for an email address would be an interruption rather
 * than an offer: somebody's cart, the book they are reading, their own
 * account, and the operator's console.
 *
 * `/order` is deliberately NOT on this list. A reader who has just bought a
 * book is the best-qualified person on the site to hear about the next one,
 * and the once-per-person rule already guarantees they only meet it if they
 * never have before.
 */
const SILENT_PREFIXES = [
  "/admin",
  "/cart",
  "/read",
  "/account",
  "/sign-in",
  "/sign-up",
  // The lead-magnet pages ARE an email form. A second one stacked on top of
  // the first, after ten seconds, is the page asking twice.
  "/bonus",
  "/long-way-back-bonus",
  "/weather-permitting-bonus",
];

function isSilent(pathname: string): boolean {
  return SILENT_PREFIXES.some((p) => pathname === p || pathname.startsWith(`${p}/`));
}

type Status = "idle" | "sending" | "ok" | "error";

function readCookie(name: string): string | null {
  if (typeof document === "undefined") return null;
  const match = document.cookie.match(
    new RegExp(`(?:^|;\\s*)${name}=([^;]*)`),
  );
  return match ? decodeURIComponent(match[1]) : null;
}

/** A person is typing: a text field, a textarea, or a contenteditable has focus. */
function isTyping(): boolean {
  const el = document.activeElement;
  if (!(el instanceof HTMLElement)) return false;
  if (el.isContentEditable) return true;
  if (el instanceof HTMLTextAreaElement) return true;
  if (el instanceof HTMLInputElement) {
    return !["button", "submit", "checkbox", "radio", "range", "reset", "image", "file"].includes(el.type);
  }
  return false;
}

/** Any part of a section marked `data-holds-popup` is inside the viewport. */
function heldBySection(): boolean {
  for (const el of document.querySelectorAll<HTMLElement>("[data-holds-popup]")) {
    const r = el.getBoundingClientRect();
    if (r.bottom > 0 && r.top < window.innerHeight && r.width > 0) return true;
  }
  return false;
}

const QUIET_RECHECK_MS = 3_000;

/**
 * Run `open` at the first moment nothing else has the reader's attention: no
 * overlay is open, no field has focus, and no section that holds the popup is
 * on screen. Returns a canceller.
 */
function whenQuiet(open: () => void): () => void {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const attempt = () => {
    if (overlayCount() === 0 && !isTyping() && !heldBySection()) open();
    else timer = setTimeout(attempt, QUIET_RECHECK_MS);
  };
  attempt();
  return () => clearTimeout(timer);
}

/** A mouse or trackpad, as opposed to a finger. */
const FINE_POINTER = "(pointer: fine)";
const subscribePointer = (notify: () => void) => {
  const mq = window.matchMedia(FINE_POINTER);
  mq.addEventListener("change", notify);
  return () => mq.removeEventListener("change", notify);
};

/** Fire-and-forget; the visitor's experience never waits on it. */
function report(action: "shown" | "dismissed" | "submitted") {
  try {
    void fetch("/api/popup", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ action, path: window.location.pathname }),
      keepalive: true,
    }).catch(() => undefined);
  } catch {
    /* best effort */
  }
}

const BUTTON =
  "inline-flex h-12 cursor-pointer items-center justify-center rounded-[3px_3px_14px_3px] bg-ink px-6 text-[1.125rem] font-bold text-on-ink transition-colors hover:bg-glow hover:text-on-glow";

export function NewsletterPopup() {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const [status, setStatus] = useState<Status>("idle");
  const [error, setError] = useState<string | null>(null);

  const inputRef = useRef<HTMLInputElement | null>(null);
  const reportedShown = useRef(false);
  // Autofocusing the email field is right for a mouse and wrong for a finger:
  // on a phone it throws the keyboard up over the dialog and scrolls it.
  const finePointer = useSyncExternalStore(
    subscribePointer,
    () => window.matchMedia(FINE_POINTER).matches,
    () => false,
  );

  // ---- eligibility, then the timer ---------------------------------------
  useEffect(() => {
    // Fast path: this browser has already met it. No request, no timer.
    if (readCookie(POPUP_SEEN_COOKIE) === "1") return;
    if (isSilent(pathname)) return;

    let cancelled = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let cancelQuiet: (() => void) | undefined;

    void (async () => {
      try {
        const res = await fetch("/api/popup", { headers: { accept: "application/json" } });
        if (!res.ok) return;
        const data: unknown = await res.json();
        const eligible =
          typeof data === "object" && data !== null && "eligible" in data
            ? Boolean((data as { eligible: unknown }).eligible)
            : false;
        if (!eligible || cancelled) return;
        timer = setTimeout(() => {
          if (cancelled) return;
          cancelQuiet = whenQuiet(() => {
            if (!cancelled) setOpen(true);
          });
        }, DELAY_MS);
      } catch {
        // Offline, blocked, or the route is unreachable. Showing the popup
        // anyway would risk showing it on every page, so we do not.
      }
    })();

    return () => {
      cancelled = true;
      if (timer) clearTimeout(timer);
      cancelQuiet?.();
    };
    // Deliberately keyed on the pathname: a visitor who lands on /cart and
    // then navigates to a book page should get the timer at that point, not
    // be excluded for the rest of the session by where they happened to
    // arrive. The once-per-person guard upstream is what stops this from
    // becoming once-per-navigation.
  }, [pathname]);

  // ---- record the impression exactly once --------------------------------
  useEffect(() => {
    if (!open || reportedShown.current) return;
    reportedShown.current = true;
    report("shown");
    trackEvent("email_popup_triggered", {
      source_page: window.location.pathname,
    });
  }, [open]);

  const close = useCallback(
    (reason: "dismissed" | "submitted") => {
      setOpen(false);
      if (reason === "dismissed") {
        report("dismissed");
        trackEvent("email_popup_closed", { source_page: window.location.pathname });
      }
    },
    [],
  );

  const onSubmit = useCallback(
    async (e: React.FormEvent<HTMLFormElement>) => {
      e.preventDefault();
      const form = e.currentTarget;
      const email = String(new FormData(form).get("email") ?? "").trim();

      // Validated here so the message is immediate and specific, and again on
      // the server, which is the check that counts.
      if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        setStatus("error");
        setError("That doesn’t look like an email address.");
        trackEvent("email_popup_validation_failed", { reason: "malformed" });
        inputRef.current?.focus();
        return;
      }

      setStatus("sending");
      setError(null);
      try {
        const res = await fetch("/api/newsletter", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({
            email,
            source: "popup",
            consentPath: window.location.pathname,
          }),
        });
        const data: { ok?: boolean; error?: string } = await res
          .json()
          .catch(() => ({}));

        if (res.ok && data.ok) {
          setStatus("ok");
          report("submitted");
          trackEvent("email_popup_submitted", {
            source_page: window.location.pathname,
          });
          return;
        }

        if (data.error === "invalid-email" || data.error === "disposable-email") {
          setStatus("error");
          setError(
            data.error === "disposable-email"
              ? "That looks like a throwaway address — please use one you read."
              : "That doesn’t look like an email address.",
          );
          trackEvent("email_popup_validation_failed", { reason: data.error });
          inputRef.current?.focus();
          return;
        }

        setStatus("error");
        setError("Something went wrong at our end. Please try again shortly.");
      } catch {
        setStatus("error");
        setError("We couldn’t reach the server. Please check your connection.");
      }
    },
    [],
  );

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!next) close("dismissed");
      }}
      labelledBy="newsletter-popup-heading"
      size="lg"
      panelClassName="chrome !rounded-[4px_4px_0_0] sm:!rounded-[4px_4px_26px_4px] !border-0 !bg-ground font-text text-ink"
    >
      {/* The close control is a direct child of the panel, OUTSIDE the scroller,
          so a tall form on a short phone cannot scroll the way out of sight. */}
      <DialogClose
        aria-label="Close and don’t show this again"
        className="absolute right-2 top-2 z-10 !rounded-[3px_3px_12px_3px] bg-ground/85 !text-ink hover:!bg-ink hover:!text-on-ink"
      />

      <DialogBody className="text-[1.0625rem] leading-normal sm:grid sm:grid-cols-[minmax(0,0.8fr)_minmax(0,1fr)] sm:grid-rows-[minmax(0,1fr)] sm:overflow-hidden">
        {/* The ledge of the home page, in the light the page is in. A short band on a phone, so the
            form is never pushed below the fold. The other light's picture is hidden and never fetched. */}
        <div aria-hidden className="relative h-32 sm:h-auto">
          {(["day", "night"] as const).map((light) => (
            // eslint-disable-next-line @next/next/no-img-element -- one file at the size it is drawn, made by scripts/home
            <img
              key={light}
              src={`/images/home/ledge/${light}-lit-tall.webp`}
              alt=""
              width={1080}
              height={938}
              loading="lazy"
              decoding="async"
              className={`absolute inset-0 h-full w-full object-cover object-[42%_66%] ${light === "day" ? "night:hidden" : "hidden night:block"}`}
            />
          ))}
        </div>

        <div className="relative px-6 py-7 sm:min-h-0 sm:overflow-y-auto sm:px-9 sm:py-10">
          {status === "ok" ? (
            <div className="flex min-h-[260px] flex-col justify-center">
              <h2 id="newsletter-popup-heading" className="font-serif text-[1.9rem] font-semibold leading-[1.12] tracking-[-0.015em]">
                Thank you. Check your inbox.
              </h2>
              <p id="newsletter-popup-body" className="mt-3 text-fg-mid">
                A short welcome note is on its way. Every email we send carries an unsubscribe link, and one click is all it takes.
              </p>
              <button type="button" onClick={() => close("submitted")} className={`mt-7 self-start ${BUTTON}`}>
                Back to reading
              </button>
            </div>
          ) : (
            <>
              <h2
                id="newsletter-popup-heading"
                className="pr-8 font-serif text-[1.9rem] font-semibold leading-[1.12] tracking-[-0.015em] text-balance"
              >
                Join the Valice Press newsletter
              </h2>
              <p id="newsletter-popup-body" className="mt-3 text-fg-mid">
                A few emails a year, when there is something to say: a new edition, a companion pack, or a book given away free for a while.
              </p>

              <ul className="mt-5 space-y-2.5">
                {[
                  ["New editions", "told first, before the listing goes up"],
                  ["Free companion material", "printable boards, indexes and worksheets"],
                  ["Occasional giveaways", "when a book is free for a while, you’ll know"],
                ].map(([title, body]) => (
                  <li key={title} className="border-l-[3px] border-glow pl-3">
                    <strong>{title}</strong>
                    <span className="block text-fg-mid">{body}</span>
                  </li>
                ))}
              </ul>

              <form onSubmit={onSubmit} noValidate className="mt-6">
                <label htmlFor="newsletter-popup-email" className="block font-bold">
                  Your email address
                </label>
                <input
                  ref={inputRef}
                  data-autofocus={finePointer ? "" : undefined}
                  id="newsletter-popup-email"
                  name="email"
                  type="email"
                  autoComplete="email"
                  inputMode="email"
                  required
                  aria-invalid={status === "error" || undefined}
                  aria-describedby={status === "error" ? "newsletter-popup-error" : "newsletter-popup-consent"}
                  className="mt-1.5 h-12 w-full rounded-[3px] border border-ink/55 bg-panel-hi/60 px-4 text-[1.125rem] text-ink"
                />

                {status === "error" && error ? (
                  <p id="newsletter-popup-error" role="alert" className="mt-2 font-bold">
                    {error}
                  </p>
                ) : null}

                <button
                  type="submit"
                  disabled={status === "sending"}
                  className={`mt-3 w-full disabled:cursor-not-allowed disabled:opacity-60 ${BUTTON}`}
                >
                  {status === "sending" ? "Subscribing" : "Subscribe"}
                </button>

                <p id="newsletter-popup-consent" className="mt-3 text-[0.95rem] leading-snug text-fg-soft">
                  {CONSENT_TEXT} We never sell or share your address. See our{" "}
                  <a href="/privacy" className="underline decoration-1 underline-offset-2 hover:text-ink">
                    privacy notice
                  </a>
                  .
                </p>
              </form>
            </>
          )}
        </div>
      </DialogBody>
    </Dialog>
  );
}
