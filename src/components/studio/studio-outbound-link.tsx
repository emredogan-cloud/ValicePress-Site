"use client";

import { ArrowUpRight } from "lucide-react";
import type { MouseEvent } from "react";

import { trackEvent } from "@/lib/analytics";
import type { StudioPlatform } from "@/lib/studio";

export interface StudioOutboundLinkProps {
  href: string;
  /** The studio slug of what the link sells, or "shop" for a shop front. */
  product: string;
  platform: StudioPlatform;
  /** designs | art | printed | bundle | shop */
  group: string;
  kind?: "digital" | "printed";
  className?: string;
  /** The visible text ("Etsy", "Tote bag on Etsy", "Bundle on Gumroad"). */
  label: string;
  /** What the link is for, when the visible text alone does not say ("Eternal Rose"). */
  context?: string;
}

/**
 * A link out to a marketplace listing. Opens in a new tab (the reader keeps
 * the studio page) and records a `studio_outbound` event: which product, which
 * platform, nothing about the reader. A middle click opens a tab too, so it is
 * counted on `auxclick` as well.
 *
 * Its accessible name is "<label>: <context> (opens in a new tab)", given as
 * aria-label: visually hidden text would lose the space before it (an
 * absolutely positioned span starts a new line box), and the name still
 * starts with the words on the button.
 */
export function StudioOutboundLink({ href, product, platform, group, kind, className, label, context }: StudioOutboundLinkProps) {
  const record = () => trackEvent("studio_outbound", { product, platform, group, ...(kind ? { kind } : {}) });
  return (
    <a
      href={href}
      target="_blank"
      rel="noopener"
      className={className}
      aria-label={`${context ? `${label}: ${context}` : label} (opens in a new tab)`}
      onClick={record}
      onAuxClick={(e: MouseEvent<HTMLAnchorElement>) => {
        if (e.button === 1) record();
      }}
    >
      {label}
      <ArrowUpRight aria-hidden className="h-3.5 w-3.5 shrink-0" strokeWidth={2} />
    </a>
  );
}
