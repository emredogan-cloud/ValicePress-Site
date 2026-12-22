/**
 * The address a reader is invited to write to on public, non-legal pages.
 *
 * `hello@valicepress.com` is the press's own address (mail to it is forwarded to the founder). The legal
 * pages (Terms, Privacy, Refunds, KVKK) still name the founder's personal address, because the controller
 * of the data named in a legal document is the founder's call, not a design decision; see the Phase 8
 * entry in AUDIT/PHASE-LOG.md.
 */
export const PUBLIC_EMAIL = "hello@valicepress.com";

/** A mailto link to `PUBLIC_EMAIL` with the subject already written (used by /contact's topics). */
export function publicMailto(subject?: string): string {
  return subject ? `mailto:${PUBLIC_EMAIL}?subject=${encodeURIComponent(subject)}` : `mailto:${PUBLIC_EMAIL}`;
}
