import Link from "next/link";

import { BrandMark } from "@/components/brand/brand-mark";
import { SocialLinks } from "@/components/brand/social-links";
import { LightChoice } from "@/components/light/light-switch";

/** The site's footer, on every page: everything there is, the light, and how to reach us. */
const COLUMNS = [
  {
    title: "Books",
    links: [
      { label: "All books", href: "/books" },
      { label: "Ebooks", href: "/ebooks" },
      { label: "New releases", href: "/books?sort=newest" },
      { label: "Categories", href: "/categories" },
      { label: "Authors", href: "/authors" },
      { label: "Bonus scenes", href: "/bonus" },
    ],
  },
  {
    title: "Studio",
    links: [
      { label: "Objects to print", href: "/studio#designs" },
      { label: "Shirts to wear", href: "/studio#capsule" },
      { label: "3D library", href: "/library" },
    ],
  },
  {
    title: "Valice",
    links: [
      { label: "About", href: "/about" },
      { label: "Contact", href: "/contact" },
      { label: "Blog", href: "/blog" },
      { label: "Reading guides", href: "/blog/category/reading-guides" },
      { label: "Behind the scenes", href: "/blog/category/behind-the-scenes" },
    ],
  },
  {
    title: "Your account",
    links: [
      { label: "My library", href: "/account/library" },
      { label: "Orders", href: "/account/orders" },
      { label: "Settings", href: "/account/settings" },
    ],
  },
] as const;

const LEGAL = [
  { label: "Terms", href: "/terms" },
  { label: "Privacy", href: "/privacy" },
  { label: "Refund policy", href: "/refund" },
  { label: "KVKK", href: "/kvkk" },
] as const;

const LINK = "inline-block py-1 decoration-1 underline-offset-[0.25em] hover:underline";

export function HomeFooter() {
  return (
    <footer className="chrome plinth relative z-10 border-t-[3px] border-ink/18 px-[var(--gutter)] pb-10 pt-12 font-text text-[1.0625rem] leading-normal text-ink sm:pt-16">
      <div className="grid grid-cols-2 gap-x-6 gap-y-10 md:grid-cols-4 lg:grid-cols-[1.7fr_repeat(4,1fr)]">
        <div className="col-span-full lg:col-span-1">
          <Link href="/" className="inline-flex items-center gap-3">
            <BrandMark size={44} />
            <span className="font-serif text-[1.7rem] font-semibold leading-none tracking-[-0.01em]">Valice</span>
          </Link>
          <p className="mt-4 max-w-[24rem] text-fg-mid">
            Valice Press makes books, Valice Studio makes objects and shirts. Print and Kindle editions are on Amazon; many books are also here as
            DRM-free PDFs, yours to keep.
          </p>
          <SocialLinks className="-ml-3 mt-3" />
        </div>

        {COLUMNS.map((column) => (
          <div key={column.title}>
            <h2 className="font-serif text-[1.25rem] font-semibold">{column.title}</h2>
            <ul className="mt-2 text-fg-mid">
              {column.links.map((link) => (
                <li key={link.href}>
                  <Link
                    href={link.href}
                    // Behind sign-in: a signed-out visitor's prefetch is redirected to Clerk's own
                    // origin and fails there as a CORS error on every page.
                    prefetch={link.href.startsWith("/account") ? false : undefined}
                    className={LINK}
                  >
                    {link.label}
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>

      <div className="mt-12 flex flex-wrap items-end justify-between gap-x-10 gap-y-6">
        <LightChoice />
        <div className="flex flex-wrap items-center gap-x-6 gap-y-1 text-fg-mid">
          {LEGAL.map((link) => (
            <Link key={link.href} href={link.href} className={LINK}>
              {link.label}
            </Link>
          ))}
          <p>© {new Date().getFullYear()} Valice Press</p>
        </div>
      </div>
    </footer>
  );
}
