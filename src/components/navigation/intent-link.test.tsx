import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("next/link", () => ({
  // `prefetch` is a next/link prop, not an <a> attribute.
  default: ({ href, children, prefetch, ...rest }: { href: string; children: ReactNode; prefetch?: boolean | null }) => (
    <a href={href} data-prefetch={String(prefetch ?? "auto")} {...rest}>
      {children}
    </a>
  ),
}));

import { IntentLink } from "./intent-link";

afterEach(cleanup);
const link = () => screen.getByRole("link", { name: "Crown Collection" });

describe("IntentLink", () => {
  it("is an ordinary link, and asks for its page only when somebody reaches for it", () => {
    render(<IntentLink href="/studio/crown-collection">Crown Collection</IntentLink>);
    expect(link().getAttribute("href")).toBe("/studio/crown-collection");
    expect(link().dataset.prefetch).toBe("false");
    fireEvent.pointerEnter(link());
    expect(link().dataset.prefetch).toBe("auto");
  });

  it.each([
    ["a finger", fireEvent.touchStart],
    ["the keyboard", fireEvent.focus],
  ])("%s reaches it too", (_, reach) => {
    render(<IntentLink href="/studio/crown-collection">Crown Collection</IntentLink>);
    reach(link());
    expect(link().dataset.prefetch).toBe("auto");
  });

  it("does what its page wants it to do as well", () => {
    const own = vi.fn();
    render(
      <IntentLink href="/studio/crown-collection" onFocus={own}>
        Crown Collection
      </IntentLink>,
    );
    fireEvent.focus(link());
    expect(own).toHaveBeenCalledOnce();
    expect(link().dataset.prefetch).toBe("auto");
  });
});
