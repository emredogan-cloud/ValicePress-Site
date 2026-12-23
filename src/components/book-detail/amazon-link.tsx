"use client";

import type { MouseEvent, ReactNode } from "react";

import { trackEvent } from "@/lib/analytics";

/**
 * The way to one edition on Amazon. It opens a tab of its own and counts the click: which
 * book and which edition, nothing about the reader. Amazon tells us sales, not where they
 * came from; this is how the press knows what its own page is good for.
 *
 * A middle click opens a tab too, so it is counted on `auxclick` as well.
 */
export function AmazonLink({ href, slug, format, className, children }: { href: string; slug: string; format: string; className?: string; children: ReactNode }) {
  const record = () => trackEvent("amazon_click", { slug, format, source: "book" });
  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      className={className}
      onClick={record}
      onAuxClick={(e: MouseEvent<HTMLAnchorElement>) => {
        if (e.button === 1) record();
      }}
    >
      {children}
    </a>
  );
}
