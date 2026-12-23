"use client";

import { SignInButton, UserButton, useAuth } from "@clerk/nextjs";
import { LibraryBig, Search, ShoppingCart, User } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect } from "react";

import { BrandMark } from "@/components/brand/brand-mark";
import { useCartCount } from "@/components/cart/cart-store";
import { MobileNav } from "@/components/home/mobile-nav";
import { LightToggle } from "@/components/light/light-switch";

/**
 * The site's header, on every page.
 *
 * What Valice makes is the navigation: books, objects, shirts. Then the 3D library
 * and who we are. Everything about books (ebooks, authors, categories, the blog)
 * lives under "Books" and is spelled out in the menu and the footer.
 *
 * On the home page (`overlay`) it stands on the picture and scrolls away with it.
 * Everywhere else it is a bar that stays.
 *
 * WIDTHS. The row of links needs about 730px beside the brand and the controls, so
 * it shows from 1024px; below that the menu button carries the navigation. On the
 * narrowest phones (under 370px) the search sign yields; the menu has a Search
 * entry. The account control keeps one width whether Clerk is still loading, signed
 * in or signed out, so nothing beside it ever moves.
 */

// Inlined at build time. Used to short-circuit Clerk hook usage when no
// provider is mounted (see `<AccountSlot>` below).
const CLERK_CONFIGURED = Boolean(process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY);

export type ActiveNavSection =
  | "home"
  | "books"
  | "ebooks"
  | "authors"
  | "genres"
  | "blog"
  | "library"
  | "search"
  | "about"
  | "studio"
  | "shirts";

export interface NavItem {
  key: ActiveNavSection;
  label: string;
  href: string;
  /** The pages that belong under it. Listed in the menu; each lights up its parent here. */
  within?: readonly { key: ActiveNavSection; label: string; href: string }[];
}

const NAV_ITEMS: readonly NavItem[] = [
  {
    key: "books",
    label: "Books",
    href: "/books",
    within: [
      { key: "ebooks", label: "Ebooks", href: "/ebooks" },
      { key: "authors", label: "Authors", href: "/authors" },
      { key: "genres", label: "Categories", href: "/categories" },
      { key: "blog", label: "Blog", href: "/blog" },
    ],
  },
  { key: "studio", label: "Objects", href: "/studio#designs" },
  { key: "shirts", label: "Shirts", href: "/studio#capsule" },
  // The public 3D library. A reader's own books are "My library" in the account menu.
  { key: "library", label: "Library", href: "/library" },
  { key: "about", label: "About", href: "/about" },
];

const MENU_ITEMS: readonly NavItem[] = [{ key: "search", label: "Search", href: "/search" }, ...NAV_ITEMS];

/** One look for every control in the bar: 44px, no frame, one cut corner. */
const CONTROL =
  "relative flex h-11 w-11 items-center justify-center rounded-[3px_3px_12px_3px] text-ink transition-colors hover:bg-ink/10";

export function CinematicHeader({
  active,
  overlay = false,
}: {
  active?: ActiveNavSection;
  /** Stand transparently on a full-bleed picture. Home page only. */
  overlay?: boolean;
}) {
  const router = useRouter();

  // Ctrl K or Cmd K, from anywhere: the search page.
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      const isMac = navigator.platform.toUpperCase().includes("MAC");
      if ((isMac ? e.metaKey : e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        router.push("/search");
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [router]);

  return (
    <header
      className={`chrome z-50 font-text text-ink ${
        overlay ? "absolute inset-x-0 top-0" : "sticky top-0 border-b border-ink/12 bg-ground/88 backdrop-blur-lg"
      }`}
    >
      {/* `env()` keeps the row clear of a notch in landscape; elsewhere it is 0. */}
      <div className="flex h-[4.5rem] items-center gap-3 pl-[max(var(--gutter),env(safe-area-inset-left))] pr-[max(calc(var(--gutter)-0.5rem),env(safe-area-inset-right))]">
        <Link href="/" className="-ml-1 flex min-h-11 shrink-0 items-center gap-2.5 px-1">
          <BrandMark size={40} priority className="!h-9 !w-9 sm:!h-10 sm:!w-10" />
          <span className="font-serif text-[1.45rem] font-semibold leading-none tracking-[-0.01em] sm:text-[1.7rem]">Valice</span>
        </Link>

        <nav aria-label="Primary" className="ml-auto hidden lg:block">
          <ul className="flex items-center">
            {NAV_ITEMS.map((item) => {
              const here = item.key === active;
              const inside = item.within?.some((p) => p.key === active) ?? false;
              return (
                <li key={item.key}>
                  <Link
                    href={item.href}
                    aria-current={here ? "page" : inside ? "true" : undefined}
                    className="flex min-h-11 items-center px-3.5 text-[1.125rem] decoration-1 underline-offset-[0.35em] hover:underline aria-[current]:font-bold aria-[current]:underline aria-[current]:decoration-glow aria-[current]:decoration-[3px]"
                  >
                    {item.label}
                  </Link>
                </li>
              );
            })}
          </ul>
        </nav>

        <div className="ml-auto flex items-center lg:ml-3">
          <Link href="/search" aria-label="Search" aria-keyshortcuts="Control+K Meta+K" className={`${CONTROL} max-[369px]:hidden`}>
            <Search aria-hidden className="h-5 w-5" />
          </Link>
          <LightToggle className={`${CONTROL} max-sm:hidden`} />
          <Cart />
          <div className="flex justify-center lg:w-[5.5rem]">
            <AccountSlot />
          </div>
          <MobileNav items={MENU_ITEMS} active={active} />
        </div>
      </div>
    </header>
  );
}

/**
 * The number of things in the cart, from the shared cart store (`cart-store.ts`),
 * which asks `/api/cart/count` on load and again after every change. A failed read
 * keeps the last known value; before the first answer there is no badge.
 */
function Cart() {
  const count = useCartCount();
  return (
    <Link
      href="/cart"
      aria-label={count === null ? "Cart" : count === 0 ? "Cart, empty" : `Cart, ${count} ${count === 1 ? "item" : "items"}`}
      className={CONTROL}
    >
      <ShoppingCart aria-hidden className="h-5 w-5" />
      {count !== null && count > 0 && (
        <span
          aria-hidden
          data-cart-badge={count}
          className="absolute right-0 top-0.5 flex h-[1.2rem] min-w-[1.2rem] items-center justify-center rounded-full bg-glow px-1 text-[0.75rem] font-bold leading-none text-on-glow"
        >
          {count > 9 ? "9+" : count}
        </span>
      )}
    </Link>
  );
}

// Rules of hooks: `useAuth` needs Clerk's provider, which is not mounted without a
// key, so the branch picks a component and never a hook.
function AccountSlot() {
  return CLERK_CONFIGURED ? <ClerkAccount /> : <AccountLink />;
}

/**
 * Straight to the reader's own books, which asks a visitor to sign in. It stands here
 * until Clerk has loaded, and stays when it never does (blocked, or no key).
 */
function AccountLink() {
  return (
    <Link href="/account/library" prefetch={false} aria-label="My library" className={CONTROL}>
      <User aria-hidden className="h-5 w-5" />
    </Link>
  );
}

function ClerkAccount() {
  const { isLoaded, isSignedIn } = useAuth();

  if (!isLoaded) return <AccountLink />;

  if (isSignedIn) {
    // "My library" (`/account/library`, what a reader has bought) opens the menu,
    // ahead of Clerk's own two items.
    return (
      <span className="flex h-11 w-11 items-center justify-center">
        <UserButton appearance={{ elements: { avatarBox: "h-9 w-9", userButtonPopoverFooter: "hidden" } }}>
          <UserButton.MenuItems>
            <UserButton.Link label="My library" labelIcon={<LibraryBig aria-hidden className="h-4 w-4" />} href="/account/library" />
            <UserButton.Action label="manageAccount" />
            <UserButton.Action label="signOut" />
          </UserButton.MenuItems>
        </UserButton>
      </span>
    );
  }

  return (
    <SignInButton mode="modal">
      <button type="button" aria-label="Sign in" className={`${CONTROL} cursor-pointer text-[1.125rem] lg:w-auto lg:px-3.5`}>
        <User aria-hidden className="h-5 w-5 lg:hidden" />
        <span className="hidden whitespace-nowrap lg:inline">Sign in</span>
      </button>
    </SignInButton>
  );
}
