"use client";

/**
 * A script that runs where it stands while the page is parsed, before the first
 * paint, and never again: on a client-side navigation React writes it as plain
 * text, because by then the component's own code is there to do the work.
 * (Next's guide "How to prevent flash before hydration".)
 *
 * An ordinary inline script waits for every style sheet above it to arrive. One that
 * must not wait is `early`: an async module, which browsers run as soon as it is parsed.
 */
export function InlineScript({ html, early = false }: { html: string; early?: boolean }) {
  const type = early ? "module" : "text/javascript";
  return (
    <script
      type={typeof window === "undefined" ? type : "text/plain"}
      async={early}
      suppressHydrationWarning
      dangerouslySetInnerHTML={{ __html: html }}
    />
  );
}
