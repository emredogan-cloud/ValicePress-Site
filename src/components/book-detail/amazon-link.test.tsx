// @vitest-environment jsdom
import { cleanup, createEvent, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const events = vi.hoisted(() => ({ sent: [] as [string, unknown][] }));
vi.mock("@/lib/analytics", () => ({ trackEvent: (event: string, props: unknown) => events.sent.push([event, props]) }));

import { AmazonLink } from "./amazon-link";

beforeEach(() => (events.sent = []));
afterEach(cleanup);

describe("a link to an edition on Amazon", () => {
  it("opens a tab of its own and tells Amazon nothing about the page", () => {
    render(<AmazonLink href="https://www.amazon.com/dp/X" slug="korean-games" format="paperback">Paperback on Amazon</AmazonLink>);
    const link = screen.getByRole("link", { name: "Paperback on Amazon" });
    expect(link.getAttribute("href")).toBe("https://www.amazon.com/dp/X");
    expect(link.getAttribute("target")).toBe("_blank");
    expect(link.getAttribute("rel")).toBe("noopener noreferrer");
  });

  it("counts a click and a middle click once each, by book and edition, and no other button", () => {
    render(<AmazonLink href="#x" slug="korean-games" format="ebook">Kindle</AmazonLink>);
    const link = screen.getByRole("link");
    fireEvent.click(link);
    expect(events.sent).toEqual([["amazon_click", { slug: "korean-games", format: "ebook", source: "book" }]]);
    fireEvent(link, createEvent("auxclick", link, { bubbles: true, button: 1 }, { EventType: "MouseEvent" }));
    expect(events.sent).toHaveLength(2);
    fireEvent(link, createEvent("auxclick", link, { bubbles: true, button: 2 }, { EventType: "MouseEvent" }));
    expect(events.sent).toHaveLength(2);
  });
});
