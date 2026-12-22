import { act, cleanup, render } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

import { NavigationPending, OPENS_IN_PLACE, navigationTarget } from "./navigation-pending";

let pathname = "/books";
vi.mock("next/navigation", () => ({ usePathname: () => pathname }));

const here = { origin: "https://valicepress.com", pathname: "/books" };
const plain = { button: 0, metaKey: false, ctrlKey: false, shiftKey: false, altKey: false };
function anchor(href: string, attrs: { target?: string; download?: boolean; inPlace?: boolean } = {}) {
  return {
    href,
    target: attrs.target ?? "",
    hasAttribute: (name: string) =>
      (name === "download" && Boolean(attrs.download)) || (name === OPENS_IN_PLACE && Boolean(attrs.inPlace)),
  };
}

describe("navigationTarget", () => {
  it("names the page a plain click on an internal link goes to", () => {
    expect(navigationTarget(plain, anchor("https://valicepress.com/books/kwaidan"), here)).toBe("/books/kwaidan");
    expect(navigationTarget(plain, anchor("/authors"), here)).toBe("/authors");
  });

  it("ignores a link whose plain click opens something in place (Quick View, the 3D library)", () => {
    expect(navigationTarget(plain, anchor("/books/kwaidan", { inPlace: true }), here)).toBeNull();
  });

  it("ignores a click that opens a new tab or window, or is not the primary button", () => {
    for (const k of ["metaKey", "ctrlKey", "shiftKey", "altKey"] as const) {
      expect(navigationTarget({ ...plain, [k]: true }, anchor("/books/kwaidan"), here)).toBeNull();
    }
    expect(navigationTarget({ ...plain, button: 1 }, anchor("/books/kwaidan"), here)).toBeNull();
    expect(navigationTarget(plain, anchor("/books/kwaidan", { target: "_blank" }), here)).toBeNull();
  });

  it("ignores downloads, other origins, the open page and non-links", () => {
    expect(navigationTarget(plain, anchor("/files/a.pdf", { download: true }), here)).toBeNull();
    expect(navigationTarget(plain, anchor("https://www.etsy.com/shop/ValiceStudio"), here)).toBeNull();
    expect(navigationTarget(plain, anchor("/books#grid"), here)).toBeNull();
    expect(navigationTarget(plain, anchor("/books?view=list"), here)).toBeNull();
    expect(navigationTarget(plain, null, here)).toBeNull();
  });
});

describe("<NavigationPending>", () => {
  // jsdom does not navigate (it only reports "not implemented"); stop that at the document, the way the
  // router replaces the browser's own navigation. The component listens on the window, after this.
  const stopNavigation = (e: Event) => e.preventDefault();

  afterEach(() => {
    cleanup();
    document.removeEventListener("click", stopNavigation);
    document.body.innerHTML = "";
    pathname = "/books";
  });

  function line(container: HTMLElement) {
    return container.querySelector("[data-navigation-pending]")!.getAttribute("data-navigation-pending");
  }
  function click(el: Element) {
    act(() => {
      el.dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true, button: 0 }));
    });
  }
  function link(href: string, attrs: Record<string, string> = {}) {
    const a = document.createElement("a");
    a.href = href;
    for (const [k, v] of Object.entries(attrs)) a.setAttribute(k, v);
    document.body.appendChild(a);
    return a;
  }

  it("shows the line from a click on an internal link until the new page is on screen", () => {
    document.addEventListener("click", stopNavigation);
    const { container, rerender } = render(<NavigationPending />);
    expect(line(container)).toBe("false");

    // Next's <Link> prevents the default of every click it navigates: that must not hide the line.
    click(link("/books/kwaidan"));
    expect(line(container)).toBe("true");
    expect(container.textContent).toContain("Loading…");

    pathname = "/books/kwaidan";
    rerender(<NavigationPending />);
    expect(line(container)).toBe("false");
  });

  it("shows nothing for a link that opens in place, or a click a handler stopped", () => {
    document.addEventListener("click", stopNavigation);
    const { container } = render(<NavigationPending />);

    click(link("/books/kwaidan", { [OPENS_IN_PLACE]: "" }));
    expect(line(container)).toBe("false");

    const stopped = link("/books/kwaidan");
    stopped.addEventListener("click", (e) => e.stopPropagation());
    click(stopped);
    expect(line(container)).toBe("false");
  });
});
