import { BookOpen, Mail, Newspaper, Shapes } from "lucide-react";
import type { Metadata } from "next";

import { CinematicHeader } from "@/components/home/cinematic-header";
import { HomeFooter } from "@/components/home/home-footer";
import { PUBLIC_EMAIL, publicMailto } from "@/lib/contact";
import { buildPageMetadata } from "@/lib/metadata";

/**
 * /contact — one public address and what to write to it about.
 *
 * There is no form: a form would need somewhere to post to, and this site
 * sends no visitor's words to a third party. Each topic is a mailto with the
 * subject filled in, so the message arrives sorted and the reader's own mail
 * keeps a copy. The address is `PUBLIC_EMAIL`, the one public pages invite readers to use.
 *
 * Fully static.
 */
export const metadata: Metadata = buildPageMetadata({
  title: "Contact",
  description:
    "How to reach Valice Press and Valice Studio: one address for books, downloads and orders, for studio designs and licenses, and for press.",
  path: "/contact",
  ogTitle: "Contact — Valice Press",
});

const TOPICS = [
  {
    id: "books",
    icon: BookOpen,
    title: "Books, downloads and orders",
    body: "A download that will not open, a question about an order or a refund, or a word about one of our books.",
    subject: "Books and orders",
    action: "Write about a book or an order",
  },
  {
    id: "studio",
    icon: Shapes,
    title: "Valice Studio",
    body: "A custom piece, a commercial license for one of our designs or artworks, or a question about a print file.",
    subject: "Valice Studio: custom or commercial license",
    action: "Write to the studio",
  },
  {
    id: "press",
    icon: Newspaper,
    title: "Press",
    body: "Interviews, features and media questions about the press or the studio.",
    subject: "Press",
    action: "Write a press enquiry",
  },
] as const;

export default function ContactPage() {
  return (
    <div className="cinematic-root">
      <CinematicHeader />

      <main id="main-content" className="relative z-10">
        <div className="mx-auto max-w-[920px] px-4 pb-28 pt-12 sm:px-6 sm:pt-20">
          <p className="text-[11px] font-semibold uppercase tracking-[0.32em] text-emerald-bright">Contact</p>
          <h1 className="mt-4 font-serif text-[40px] font-medium leading-[1.05] tracking-[-0.02em] text-fg-hi sm:text-[54px]">
            Write to us
          </h1>
          <p className="mt-6 max-w-2xl text-[17px] leading-relaxed text-fg-mid">
            One address for Valice Press and Valice Studio. Choose a topic and your mail app opens with the subject filled
            in, or write to the address directly.
          </p>

          <p className="mt-8 inline-flex flex-wrap items-center gap-3 rounded-[18px] border border-white/[0.08] bg-white/[0.03] px-5 py-4">
            <Mail aria-hidden className="h-5 w-5 text-emerald-bright" />
            <a
              href={publicMailto()}
              className="font-serif text-[22px] text-fg-hi underline decoration-white/20 underline-offset-[6px] transition-colors hover:decoration-emerald-bright sm:text-[26px]"
            >
              {PUBLIC_EMAIL}
            </a>
          </p>

          <ul className="mt-12 grid gap-4 md:grid-cols-3">
            {TOPICS.map(({ id, icon: Icon, title, body, subject, action }) => (
              <li
                key={id}
                id={id}
                className="flex flex-col rounded-[22px] border border-white/[0.07] bg-[linear-gradient(180deg,rgba(12,24,19,0.7)_0%,rgba(8,14,11,0.7)_100%)] p-6"
              >
                <Icon aria-hidden className="h-5 w-5 text-emerald-bright" strokeWidth={1.8} />
                <h2 className="mt-4 font-serif text-[21px] font-medium leading-tight text-fg-hi">{title}</h2>
                <p className="mt-2 flex-1 text-[14.5px] leading-relaxed text-fg-mid">{body}</p>
                <a
                  href={publicMailto(subject)}
                  className="mt-6 inline-flex min-h-11 items-center justify-center rounded-full border border-white/[0.12] px-4 text-center text-[13px] font-semibold text-fg-hi transition-colors hover:border-emerald-bright hover:bg-white/[0.04]"
                >
                  {action}
                </a>
                <p className="mt-2 text-center text-[11.5px] text-fg-soft">Subject: {subject}</p>
              </li>
            ))}
          </ul>
        </div>
      </main>

      <HomeFooter />
    </div>
  );
}
