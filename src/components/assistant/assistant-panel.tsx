"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";

import { usePrefersReducedMotion } from "@/components/campaign/use-campaign";

/**
 * The conversation itself.
 *
 * Loaded on demand by `<AssistantLauncher>` — nothing in this file is in the
 * bundle of a visitor who never opens it.
 *
 * IT IS NOT A MODAL, AND THAT IS DELIBERATE.
 * The gift modal traps focus because it asks for an email address and there is
 * one thing to do. This is a panel someone keeps open *while* they read a book
 * page; trapping focus in it would mean they could not tab to the page they
 * came for. So: `role="dialog"` with `aria-modal="false"`, focus moved in on
 * open as a convenience, Escape to close, focus handed back to the launcher —
 * and the rest of the page stays completely usable, scroll included. Nothing
 * here touches `document.body`.
 *
 * WHY IT STREAMS AS PLAIN TEXT
 * The route answers `text/plain`, not a framework-specific stream envelope, so
 * this reads it with `fetch` + a `TextDecoder` in about twenty lines and the
 * page carries no chat-client library at all. Tool calls happen server-side;
 * by the time anything arrives here it is prose.
 */

interface Turn {
  role: "user" | "assistant";
  content: string;
}

const OPENERS = [
  "What do you publish?",
  "Which books are free right now?",
  "How does the free ebook work?",
];

/** `/books/<slug>` is the only route whose slug is a book. */
function bookSlugFromPath(pathname: string): string | null {
  const m = /^\/books\/([a-z0-9-]+)\/?$/.exec(pathname);
  return m ? m[1]! : null;
}

export function AssistantPanel({
  pathname,
  onClose,
}: {
  pathname: string;
  onClose: () => void;
}) {
  const reduced = usePrefersReducedMotion();
  const [turns, setTurns] = useState<Turn[]>([]);
  const [draft, setDraft] = useState("");
  const [busy, setBusy] = useState(false);

  const inputRef = useRef<HTMLTextAreaElement | null>(null);
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const abortRef = useRef<AbortController | null>(null);

  // Focus the input on open — the only reason anyone opens this is to type.
  useEffect(() => {
    inputRef.current?.focus();
  }, []);

  // Escape closes, from anywhere inside the panel or out of it. Captured on
  // the document because the visitor may well have tabbed back to the page.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [onClose]);

  // A stream outliving its panel would write into a dead component and, worse,
  // keep spending on an answer nobody is reading.
  useEffect(() => () => abortRef.current?.abort(), []);

  useEffect(() => {
    const el = scrollRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [turns, busy]);

  const send = useCallback(
    async (text: string) => {
      const question = text.trim();
      if (!question || busy) return;

      const history: Turn[] = [...turns, { role: "user", content: question }];
      setTurns([...history, { role: "assistant", content: "" }]);
      setDraft("");
      setBusy(true);

      const controller = new AbortController();
      abortRef.current = controller;

      try {
        const res = await fetch("/api/assistant", {
          method: "POST",
          headers: { "content-type": "application/json" },
          signal: controller.signal,
          body: JSON.stringify({
            messages: history,
            page: { path: pathname, bookSlug: bookSlugFromPath(pathname) },
          }),
        });

        if (!res.ok || !res.body) throw new Error(String(res.status));

        const reader = res.body.getReader();
        const decoder = new TextDecoder();
        let acc = "";
        for (;;) {
          const { done, value } = await reader.read();
          if (done) break;
          acc += decoder.decode(value, { stream: true });
          // Replace the trailing (empty) assistant turn as the text arrives.
          setTurns([...history, { role: "assistant", content: acc }]);
        }
        if (!acc.trim()) throw new Error("empty");
      } catch (err) {
        if ((err as Error)?.name === "AbortError") return;
        // Whatever went wrong, the visitor gets a sentence and a way forward —
        // never a status code, a provider name or a stack.
        setTurns([
          ...history,
          {
            role: "assistant",
            content:
              "Sorry — I couldn't answer that one. Everything we publish is at /books, " +
              "and the free-ebook offer is on every ebook page at /ebooks.",
          },
        ]);
      } finally {
        setBusy(false);
        abortRef.current = null;
      }
    },
    [busy, pathname, turns],
  );

  return (
    <div
      role="dialog"
      aria-modal="false"
      aria-label="Ask about our books"
      className={[
        "chrome fixed z-40 flex flex-col overflow-hidden rounded-[4px_4px_22px_4px] border border-ink/20 bg-panel font-text text-ink shadow-[0_24px_60px_-20px_rgb(0_0_0/0.6)] print:hidden",
        "bottom-20 right-4 left-4 max-h-[min(32rem,72vh)] sm:bottom-24 sm:right-6 sm:left-auto sm:w-[25rem]",
        reduced ? "" : "promo-card-in",
      ].join(" ")}
    >
      <header className="flex items-center justify-between gap-3 border-b border-ink/15 py-2 pl-5 pr-2">
        <h2 className="font-serif text-[1.25rem] font-semibold">Ask about our books</h2>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close the reading assistant"
          className="flex h-11 w-11 shrink-0 cursor-pointer items-center justify-center rounded-[3px_3px_12px_3px] transition-colors hover:bg-ink/10"
        >
          <svg viewBox="0 0 24 24" className="h-5 w-5" aria-hidden focusable="false">
            <path d="M6 6l12 12M18 6L6 18" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
          </svg>
        </button>
      </header>

      <div
        ref={scrollRef}
        // A live region so a screen-reader user hears the answer arrive without
        // having to go looking for it. Polite, so it never interrupts.
        aria-live="polite"
        aria-atomic="false"
        className="flex-1 space-y-3 overflow-y-auto px-5 py-4 text-[1.0625rem] leading-normal"
      >
        {turns.length === 0 ? (
          <div className="space-y-3">
            <p className="text-fg-mid">
              I can look anything up in our catalogue — subjects, authors, formats, prices,
              and how the free-ebook offer works.
            </p>
            <div className="flex flex-wrap gap-2">
              {OPENERS.map((q) => (
                <button
                  key={q}
                  type="button"
                  onClick={() => void send(q)}
                  className="cursor-pointer rounded-[3px_3px_12px_3px] border border-ink/30 px-3 py-1.5 text-left transition-colors hover:bg-ink hover:text-on-ink"
                >
                  {q}
                </button>
              ))}
            </div>
          </div>
        ) : (
          turns.map((t, i) => <Bubble key={i} turn={t} pending={busy && i === turns.length - 1} />)
        )}
      </div>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          void send(draft);
        }}
        className="flex items-end gap-2 border-t border-ink/15 p-3"
      >
        <label htmlFor="assistant-input" className="sr-only">
          Your question
        </label>
        <textarea
          id="assistant-input"
          ref={inputRef}
          rows={1}
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => {
            // Enter sends; Shift+Enter is a newline. The other way round in a
            // one-line box means every visitor's first message is an empty one.
            if (e.key === "Enter" && !e.shiftKey) {
              e.preventDefault();
              void send(draft);
            }
          }}
          maxLength={1000}
          placeholder="Ask about a book…"
          className="max-h-28 min-h-11 flex-1 resize-none rounded-[3px] border border-ink/55 bg-panel-hi/60 px-3 py-2 text-[1.0625rem] text-ink placeholder:text-fg-soft"
        />
        <button
          type="submit"
          disabled={busy || draft.trim() === ""}
          aria-label="Send"
          className="flex h-11 w-11 shrink-0 cursor-pointer items-center justify-center rounded-[3px_3px_12px_3px] bg-ink text-on-ink transition-[background-color,opacity] hover:bg-glow hover:text-on-glow disabled:cursor-default disabled:opacity-40"
        >
          <svg viewBox="0 0 24 24" className="h-4 w-4" aria-hidden focusable="false">
            {/* A paper plane pointing at the send direction. */}
            <path d="M3 3l18 9-18 9 4-9-4-9Z" fill="currentColor" />
          </svg>
        </button>
      </form>
    </div>
  );
}

function Bubble({ turn, pending }: { turn: Turn; pending: boolean }) {
  if (turn.role === "user") {
    return (
      <p
        className="ml-auto w-fit max-w-[85%] rounded-[12px_12px_3px_12px] bg-ink/12 px-3.5 py-2"
      >
        {turn.content}
      </p>
    );
  }
  if (pending && turn.content === "") {
    return (
      <p className="text-fg-soft" aria-label="Looking that up">
        <span className="assistant-dots" aria-hidden>
          <i />
          <i />
          <i />
        </span>
      </p>
    );
  }
  return (
    <p className="max-w-[94%] whitespace-pre-wrap">
      {linkify(turn.content)}
    </p>
  );
}

/**
 * Turn the site paths in an answer into real links.
 *
 * The assistant is told to write plain paths like `/books/<slug>` rather than
 * markdown, so there is no parser here and no markdown dependency — just the
 * one pattern the prompt promises, made clickable. Anything that is not a
 * site path is left exactly as it was written, which is the safe default: this
 * renders as text nodes, so a model that emitted HTML would produce visible
 * angle brackets rather than markup.
 */
function linkify(text: string): React.ReactNode[] {
  const out: React.ReactNode[] = [];
  const re = /(\/(?:books|ebooks|categories|authors|companion|blog|search|cart|about)(?:\/[a-z0-9-]+)*)/g;
  let last = 0;
  let m: RegExpExecArray | null;
  let key = 0;
  while ((m = re.exec(text)) !== null) {
    if (m.index > last) out.push(text.slice(last, m.index));
    // Trailing punctuation belongs to the sentence, not to the URL.
    const raw = m[1]!;
    const href = raw.replace(/[.,;:!?)]+$/, "");
    out.push(
      <Link
        key={`l${key++}`}
        href={href}
        className="font-bold text-glow underline decoration-1 underline-offset-[0.2em] hover:decoration-2"
      >
        {href}
      </Link>,
    );
    if (href.length < raw.length) out.push(raw.slice(href.length));
    last = m.index + raw.length;
  }
  if (last < text.length) out.push(text.slice(last));
  return out;
}
