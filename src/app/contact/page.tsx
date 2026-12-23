import type { Metadata } from "next";
import Link from "next/link";

import { LINK } from "@/components/book-detail/look";
import { Topics } from "@/components/contact/topics";
import { CinematicHeader } from "@/components/home/cinematic-header";
import { HomeFooter } from "@/components/home/home-footer";
import { buildPageMetadata } from "@/lib/metadata";

/**
 * /contact: one public address and what to write to it about.
 *
 * There is no form: a form would need somewhere to post to, and this site sends no
 * visitor's words to a third party. Each topic opens the reader's own mail app with the
 * subject filled in, so the message arrives sorted and the reader keeps a copy.
 *
 * Fully static.
 */
export const metadata: Metadata = buildPageMetadata({
  title: "Contact",
  description:
    "How to reach Valice Press and Valice Studio: one address for books, downloads and orders, for studio designs and licenses, and for press.",
  path: "/contact",
});

export default function ContactPage() {
  return (
    <div className="light-page">
      <CinematicHeader />

      <main id="main-content" className="px-[var(--gutter)] pb-[clamp(3rem,7vw,7rem)] pt-[clamp(1.8rem,3.4vw,3.6rem)]">
        <h1 className="font-serif text-[clamp(2.5rem,5.1vw,5.4rem)] font-[580] leading-[1.02] tracking-[-0.026em]">Write to us</h1>
        <p className="mb-[clamp(1.6rem,3vw,2.6rem)] mt-5 max-w-[52ch] text-[1.1875rem] leading-[1.46] text-pretty">
          One address for the press and the studio, read by the person who runs them. Pick a topic and your mail app opens with the subject filled in.
        </p>
        <Topics level="h2" />
        <p className="mt-[clamp(2rem,4vw,3.4rem)] max-w-[60ch] text-[1.0625rem] leading-[1.5] text-fg-mid">
          If it is about a print file you bought, write through the shop you bought it from: then we see your order at once. The shops are all on one page,{" "}
          <Link href="/where-to-buy" className={`${LINK} font-bold text-ink`}>
            where to buy
          </Link>
          .
        </p>
      </main>

      <HomeFooter />
    </div>
  );
}
