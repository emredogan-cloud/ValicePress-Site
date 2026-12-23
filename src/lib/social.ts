/**
 * Where Valice Press is on social media — the ONE place these addresses are written.
 *
 * The footer, the mobile menu, the structured data and the Twitter card all read this list. `social.test.ts` fails if an old handle, a GitHub
 * link or a second copy of any of these addresses appears anywhere else in `src/`.
 *
 * Order is the order they are shown.
 */
export type SocialId = "x" | "instagram" | "facebook" | "tiktok";

export interface SocialLink {
  id: SocialId;
  /** The network's name, for a screen reader and a visible label. */
  label: string;
  /** How the account is written on that network. */
  handle: string;
  /** Where it is. */
  href: string;
}

export const SOCIAL_LINKS: readonly SocialLink[] = [
  { id: "x", label: "X", handle: "@ValicePress", href: "https://x.com/ValicePress" },
  { id: "instagram", label: "Instagram", handle: "@valicepress", href: "https://www.instagram.com/valicepress/" },
  { id: "facebook", label: "Facebook", handle: "Valice Press", href: "https://www.facebook.com/profile.php?id=61594861742767" },
  { id: "tiktok", label: "TikTok", handle: "@valicepress", href: "https://www.tiktok.com/@valicepress" },
] as const;

/** For `sameAs` in the Organization's structured data. */
export const SOCIAL_URLS: readonly string[] = SOCIAL_LINKS.map((l) => l.href);

/** The handle `twitter:site` names. */
export const TWITTER_SITE = "@ValicePress";
