import { cleanup, render, screen, within } from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";

/**
 * Where the header's "Library" goes, and where a reader's own books went.
 *
 * Until 2026-12-22 "Library" opened `/account/library` — the signed-in reader's
 * purchases — so a visitor who pressed it was asked to sign in, and the public
 * 3D library could only be found by scrolling `/books`. "Library" is now the
 * public `/library`; the reader's own books are "My library" in the account
 * menu, ahead of Clerk's own items.
 */

vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn() }), usePathname: () => "/" }));
vi.mock("next/link", () => ({
  default: ({ href, children, prefetch, ...rest }: { href: string; children: ReactNode; prefetch?: boolean }) => {
    void prefetch; // a router option, not an attribute
    return (
      <a href={href} {...rest}>
        {children}
      </a>
    );
  },
}));
vi.mock("@/components/cart/cart-store", () => ({ useCartCount: () => 0 }));
vi.mock("@/components/brand/brand-mark", () => ({ BrandMark: () => <span /> }));
// The drawer is tested on its own (`mobile-nav.test.tsx`); here it lists what it was handed.
vi.mock("@/components/home/mobile-nav", () => ({
  MobileNav: ({ items }: { items: Array<{ key: string; label: string; href: string }> }) => (
    <ul data-testid="drawer">
      {items.map((i) => (
        <li key={i.key}>
          <a href={i.href}>{i.label}</a>
        </li>
      ))}
    </ul>
  ),
}));

const clerk = vi.hoisted(() => ({ signedIn: true }));
vi.mock("@clerk/nextjs", () => {
  function MenuItems({ children }: { children?: ReactNode }) {
    return <ul data-testid="account-menu">{children}</ul>;
  }
  function MenuLink({ href, label }: { href: string; label: string }) {
    return (
      <li>
        <a href={href}>{label}</a>
      </li>
    );
  }
  function MenuAction({ label }: { label: string }) {
    return <li data-action={label}>{label}</li>;
  }
  const UserButton = Object.assign(
    function UserButton({ children }: { children?: ReactNode }) {
      return <div data-testid="user-button">{children}</div>;
    },
    { MenuItems, Link: MenuLink, Action: MenuAction },
  );
  return {
    UserButton,
    SignInButton: ({ children }: { children?: ReactNode }) => <>{children}</>,
    useAuth: () => ({ isLoaded: true, isSignedIn: clerk.signedIn }),
  };
});

afterEach(() => {
  cleanup();
  vi.unstubAllEnvs();
  vi.resetModules();
});

/** The header module reads the Clerk key once, when it loads; each test loads it afresh. */
async function header(withClerk: boolean) {
  vi.stubEnv("NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY", withClerk ? "pk_test_placeholder" : "");
  const { CinematicHeader } = await import("./cinematic-header");
  render(<CinematicHeader active="library" />);
}

describe("<CinematicHeader> — Library and My library", () => {
  it("sends Library to the public /library, in the row and in the drawer, and marks it as the page", async () => {
    await header(false);
    const row = screen.getByRole("navigation", { name: "Primary" });
    const library = within(row).getByRole("link", { name: "Library" });
    expect(library.getAttribute("href")).toBe("/library");
    expect(library.getAttribute("aria-current")).toBe("page");
    expect(within(screen.getByTestId("drawer")).getByRole("link", { name: "Library" }).getAttribute("href")).toBe("/library");
    for (const a of within(row).getAllByRole("link")) {
      expect(a.getAttribute("href"), "no header link asks a visitor to sign in").not.toBe("/account/library");
    }
  });

  it("puts the signed-in reader's own books in the account menu, first, as My library", async () => {
    clerk.signedIn = true;
    await header(true);
    const menu = screen.getByTestId("account-menu");
    const items = within(menu).getAllByRole("listitem");
    expect(within(items[0]).getByRole("link", { name: "My library" }).getAttribute("href")).toBe("/account/library");
    expect(items.slice(1).map((li) => li.getAttribute("data-action"))).toEqual(["manageAccount", "signOut"]);
  });

  it("without Clerk, the account control still opens the reader's own books, and says so", async () => {
    await header(false);
    expect(screen.getByRole("link", { name: "My library" }).getAttribute("href")).toBe("/account/library");
  });
});
