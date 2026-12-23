import { PUBLIC_EMAIL, publicMailto } from "@/lib/contact";

const plain = (text: string) => text.replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`);

/**
 * A link that opens the reader's mail app with our public address, and the subject if
 * there is one.
 *
 * It is written as a string because of the two comments round it. Cloudflare, which stands
 * in front of the site, rewrites every address it finds into a link to a page of its own
 * that only works with its script; between these comments it leaves the address alone.
 */
export function MailLink({ subject, label = PUBLIC_EMAIL, className }: { subject?: string; label?: string; className?: string }) {
  const link = `<a href="${plain(publicMailto(subject))}"${className ? ` class="${plain(className)}"` : ""}>${plain(label)}</a>`;
  return <span className="contents" dangerouslySetInnerHTML={{ __html: `<!--email_off-->${link}<!--/email_off-->` }} />;
}
