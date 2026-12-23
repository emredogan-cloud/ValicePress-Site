import { SITE_DESCRIPTION } from "@/lib/seo";
import { DEFAULT_OG_IMAGE } from "@/lib/metadata";
import { TWITTER_SITE } from "@/lib/social";
import type { Metadata, Viewport } from "next";
import { Alegreya_Sans, Geist, Geist_Mono, Texturina } from "next/font/google";
import { ClerkProvider } from "@clerk/nextjs";

import { AnalyticsGate } from "@/components/analytics/analytics-gate";
import { AssistantLauncher } from "@/components/assistant/assistant-launcher";
import { CampaignRibbon } from "@/components/campaign/campaign-ribbon";
import { WelcomePromoCard } from "@/components/campaign/welcome-promo-card";
import { LightKeeper } from "@/components/light/light-keeper";
import { EARLY_STILL_SCRIPT } from "@/components/media/early-still";
import { NavigationPending } from "@/components/navigation/navigation-pending";
import { NewsletterPopup } from "@/components/newsletter/newsletter-popup";
import { CLERK_APPEARANCE } from "@/lib/clerk-appearance";
import { LIGHT_SCRIPT } from "@/lib/light";
import { getSiteUrl } from "@/lib/site-url";

import "./globals.css";

/*
 * THE TYPE. Texturina for headings: a blackletter that learned to read, cut by a
 * pen and drawn with an optical size, so it is sturdy in a menu and sharp at 80px.
 * Alegreya Sans, a humanist face from the same calligraphic hand, for text.
 *
 * Geist is what the pages not yet rebuilt are set in. It is not preloaded: a page
 * that uses it fetches it, and the pages that do not never pay for it.
 */
const texturina = Texturina({
  variable: "--font-serif",
  subsets: ["latin"],
  axes: ["opsz"],
  display: "swap",
});

const alegreyaSans = Alegreya_Sans({
  variable: "--font-text",
  subsets: ["latin"],
  weight: ["400", "700"],
  display: "swap",
});

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
  preload: false,
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
  preload: false,
});

// `metadataBase` absolutizes every relative URL emitted by per-page
// `generateMetadata` (canonicals, OG images, Twitter images, …). The origin
// comes from the single, validated, empty-safe resolver in `@/lib/site-url`
// (WS-A) — no ad-hoc `??`/`||` here, so an empty env can never `new URL("")`.
/**
 * Viewport + browser-chrome integration (Phase 2).
 *
 * Next's default is `width=device-width, initial-scale=1` and nothing else,
 * which left three things wrong on a phone, all measured on the Redmi:
 *
 *   - `env(safe-area-inset-*)` resolved to 0px everywhere, because the insets
 *     are inert without `viewport-fit=cover`. Any notch or gesture-bar padding
 *     was therefore a no-op.
 *   - No `theme-color`, so Chrome's address bar stayed light above a near-black
 *     page.
 *   - See globals.css and light.css for the third (`color-scheme`) and for the
 *     document background that fixes white overscroll.
 *
 * `themeColor` is the night ground. The page's real ground depends on the clock
 * and on the page, which a static tag cannot say: `<LightKeeper>` reads the
 * painted colour and rewrites the tag. A browser without JavaScript keeps this.
 *
 * `maximumScale` and `userScalable` are deliberately NOT set. Suppressing
 * pinch-zoom fails WCAG 2.2 SC 1.4.4; one of the reference sites surveyed for
 * this roadmap ships `maximum-scale=1` and it is the one thing from it we
 * explicitly do not copy.
 */
export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: "#141c2a",
};

export const metadata: Metadata = {
  metadataBase: new URL(getSiteUrl()),
  // Google Search Console verification (WS-D). Set `GSC_VERIFICATION` in the
  // Vercel env to the token from GSC's "HTML tag" method; when unset, Next
  // omits the meta tag. The sitemap is already auto-discovered via robots.txt.
  ...(process.env.GSC_VERIFICATION
    ? { verification: { google: process.env.GSC_VERIFICATION } }
    : {}),
  title: {
    default: "Valice Press",
    template: "%s · Valice Press",
  },
  description: SITE_DESCRIPTION,
  // Per-page metadata extends these defaults via the App Router merge.
  openGraph: {
    siteName: "Valice Press",
    type: "website",
    locale: "en_US",
    images: [DEFAULT_OG_IMAGE],
  },
  twitter: {
    card: "summary_large_image",
    site: TWITTER_SITE,
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  /*
   * ROOT-LAYOUT RESILIENCE — why this conditional exists.
   *
   * `<ClerkProvider>` throws a HARD error during render when
   * `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY` is missing. Because it sits in the
   * root layout, that throw propagates as a 500 on **every** route —
   * including the public static pages like `/` that don't even need Clerk.
   *
   * On a freshly-deployed Vercel environment where the env hasn't been
   * pulled yet, that's a fully-broken site. The fix: only mount the
   * provider when the publishable key is actually present. When it isn't,
   * public pages render normally with their graceful empty states, and
   * auth-gated routes (`/admin`, future `/account`, `/read`) still surface
   * the `UnprovisionedNotice` they already render at the page level.
   *
   * In production with a real deploy, the key is set; this branch is a
   * no-op and `<ClerkProvider>` mounts exactly as before.
   *
   * `NEXT_PUBLIC_*` vars are inlined at build time on the client and
   * available via `process.env` on the server, so the conditional resolves
   * to the same value on both sides — no hydration mismatch.
   */
  const tree = (
    <html
      lang="en"
      suppressHydrationWarning
      className={`${texturina.variable} ${alegreyaSans.variable} ${geistSans.variable} ${geistMono.variable} h-full antialiased`}
    >
      <head>
        {/* The first picture of the home page and of /about, asked for without waiting for the style sheets. It has to stand first. */}
        <script type="module" async dangerouslySetInnerHTML={{ __html: EARLY_STILL_SCRIPT }} />
        {/* Day or night, decided before the first paint. See `@/lib/light`. */}
        <script dangerouslySetInnerHTML={{ __html: LIGHT_SCRIPT }} />
      </head>
      <body className="min-h-full flex flex-col">
        {/*
          THE APP ROOT. Everything the visitor sees and can use lives in here,
          and it is the one element that is made `inert` while a modal is open,
          so focus, taps and assistive technology cannot reach the page behind a
          dialog. `display: contents` (Tailwind `contents`) gives it no box of
          its own: every child is still a direct flex child of <body>, so no
          route's layout moves. `#overlay-root`, below, is its sibling — dialogs
          are portaled there, outside the inert subtree. See `lib/overlay`.
        */}
        <div id="app-root" className="contents">
        {/*
          Skip link — WCAG 2.2 SC 2.4.1 Bypass Blocks. First focusable element
          on every page, off-screen until focused. Every route's <main> carries
          id="main-content". `sr-only` keeps it out of the visual design;
          `focus:not-sr-only` brings it back for keyboard users only.
        */}
        <a
          href="#main-content"
          /* Padding is applied only on focus. With `px-5 py-3` in the base
             class, `sr-only` still produced a 41x25 clipped box instead of the
             1x1 it is meant to be — invisible, but a real element in every
             layout snapshot. Focus-only padding keeps it a true zero-footprint
             control until a keyboard user reaches it. */
          className="chrome sr-only z-[100] rounded-[3px_3px_14px_3px] bg-ink font-text text-[1.0625rem] font-bold text-on-ink focus:not-sr-only focus:absolute focus:left-4 focus:top-4 focus:px-5 focus:py-3"
        >
          Skip to content
        </a>
        {/* Reveal-on-scroll hides its blocks until an IntersectionObserver
            promotes them. If JavaScript never arrives, nothing would ever be
            promoted — so without JS, show everything. */}
        <noscript>
          <style>{`[data-reveal],[data-reveal-stagger]>*{opacity:1!important;transform:none!important}`}</style>
        </noscript>
        {children}
        <LightKeeper />
        {/* A thin line while a page the visitor asked for is on its way. Book pages have no
            loading screen (that would make a missing book answer 200, not 404), so this is
            their "your tap was heard". See <NavigationPending>. */}
        <NavigationPending />
        {/* The small campaign indicator. Mounted once; it decides which
            routes it belongs on and removes itself when the promotion is
            over. See <CampaignRibbon>. */}
        <CampaignRibbon />
        {/* Shown once per campaign, to a first-time visitor only, and it
            retires itself after a few seconds. See <WelcomePromoCard>. */}
        <WelcomePromoCard />
        {/* The storefront concierge. Ships a button; the panel's chunk is
            fetched on the first click. See <AssistantLauncher>. */}
        <AssistantLauncher />
        {/* The newsletter invitation. Mounted once at the root so its
            once-per-person state is genuinely site-wide rather than
            per-route; it decides for itself where it belongs, whether this
            visitor has met it, and when. See <NewsletterPopup>. */}
        <NewsletterPopup />
        </div>
        {/* Where dialogs are portaled: a sibling of the app root, so a dialog
            is never inside the subtree that is inert while it is open. */}
        <div id="overlay-root" />
        {/*
          Vercel Analytics + Speed Insights, behind the `beforeSend` filter
          (see components/analytics/analytics-gate.tsx): a browser marked
          internal on /account/settings sends no beacon. Outside a Vercel
          deployment both no-op. Placed AFTER {children} so they render in
          both root-layout branches (conditional ClerkProvider below).
        */}
        <AnalyticsGate />
      </body>
    </html>
  );

  const publishableKey = process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY;
  if (!publishableKey) return tree;

  return (
    <ClerkProvider publishableKey={publishableKey} appearance={CLERK_APPEARANCE}>
      {tree}
    </ClerkProvider>
  );
}
