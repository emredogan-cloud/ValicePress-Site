"use client";

import { useState, type FormEvent } from "react";

import { trackEvent } from "@/lib/analytics";
import { newsletterErrorMessage, subscribeToNewsletter, type NewsletterErrorCode, type NewsletterSource } from "@/lib/newsletter-client";

type Status = { state: "idle" | "sending" | "done" } | { state: "error"; code: NewsletterErrorCode };

/**
 * A page's one e-mail field, on the home page and on /shirts. Posts to `/api/newsletter`
 * like every other form of the site; `source` says where the address came from.
 */
export function Letter({
  source = "home",
  heading = "A letter when something is finished",
  text = "A new book, a new object, a new shirt. One short e-mail each time, and one click to stop them.",
}: {
  source?: Extract<NewsletterSource, "home" | "shirts">;
  heading?: string;
  text?: string;
}) {
  const [email, setEmail] = useState("");
  const [status, setStatus] = useState<Status>({ state: "idle" });

  const send = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const address = email.trim();
    if (!address) return;
    setStatus({ state: "sending" });
    const result = await subscribeToNewsletter(address, source);
    if (result.ok) {
      trackEvent("newsletter_signup");
      setStatus({ state: "done" });
    } else setStatus({ state: "error", code: result.code });
  };

  return (
    <section
      aria-labelledby="letter-heading"
      className="grid gap-x-16 gap-y-8 px-[var(--gutter)] pb-[clamp(3.5rem,7vw,7rem)] pt-[clamp(2rem,4vw,4rem)] lg:grid-cols-2 lg:items-end"
    >
      <div>
        <h2 id="letter-heading" className="font-serif text-[clamp(1.8rem,3vw,3rem)] font-[560] leading-[1.1] tracking-[-0.018em] text-balance">
          {heading}
        </h2>
        <p className="mt-3 max-w-[34rem] text-[1.1875rem] leading-normal text-fg-mid">{text}</p>
      </div>

      {status.state === "done" ? (
        <p role="status" className="text-[1.1875rem] font-bold">
          You are on the list. The next letter comes to {email.trim()}.
        </p>
      ) : (
        <form onSubmit={send}>
          <label htmlFor="letter-email" className="block font-bold">
            Your e-mail address
          </label>
          <div className="mt-2 flex max-w-[34rem] flex-wrap gap-3">
            <input
              id="letter-email"
              type="email"
              required
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.currentTarget.value)}
              disabled={status.state === "sending"}
              aria-describedby={status.state === "error" ? "letter-error" : undefined}
              className="h-12 min-w-0 flex-[1_1_14rem] rounded-[3px] border border-ink/55 bg-panel-hi/60 px-4 text-[1.125rem] text-ink disabled:opacity-60"
            />
            <button
              type="submit"
              disabled={status.state === "sending"}
              className="h-12 cursor-pointer rounded-[3px_3px_14px_3px] bg-ink px-6 font-bold text-on-ink transition-colors hover:bg-glow hover:text-on-glow disabled:cursor-default disabled:opacity-70"
            >
              {status.state === "sending" ? "Subscribing" : "Subscribe"}
            </button>
          </div>
          {status.state === "error" && (
            <p id="letter-error" role="alert" className="mt-3 font-bold">
              {newsletterErrorMessage(status.code)}
            </p>
          )}
        </form>
      )}
    </section>
  );
}
