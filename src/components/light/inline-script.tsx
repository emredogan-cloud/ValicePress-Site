"use client";

/**
 * A script that runs where it stands while the page is parsed, before the first
 * paint, and never again: on a client-side navigation React writes it as plain
 * text, because by then the component's own code is there to do the work.
 * (Next's guide "How to prevent flash before hydration".)
 */
export function InlineScript({ html }: { html: string }) {
  return (
    <script
      type={typeof window === "undefined" ? "text/javascript" : "text/plain"}
      suppressHydrationWarning
      dangerouslySetInnerHTML={{ __html: html }}
    />
  );
}
