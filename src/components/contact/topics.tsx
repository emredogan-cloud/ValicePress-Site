import { LINK, SMALL_HEADING } from "@/components/book-detail/look";

import { MailLink } from "./mail-link";

/** What people write to us about. Each opens the reader's own mail app with the subject filled in. */
export const TOPICS = [
  {
    id: "books",
    title: "Books, downloads and orders",
    body: "A download that will not open, a question about an order or a refund, or a word about one of our books.",
    subject: "Books and orders",
    action: "Write about a book or an order",
  },
  {
    id: "studio",
    title: "Valice Studio",
    body: "A custom piece, a commercial license for one of our designs, or a question about a print file.",
    subject: "Valice Studio: custom or commercial license",
    action: "Write to the studio",
  },
  {
    id: "press",
    title: "Press",
    body: "Interviews, features and questions from the media.",
    subject: "Press",
    action: "Write about an interview or a feature",
  },
] as const;

/** The public address, large, and the three topics under it. */
export function Topics({ level: Heading }: { level: "h2" | "h3" }) {
  return (
    <>
      <p>
        <MailLink className="font-serif text-[clamp(1.45rem,3.4vw,2.7rem)] font-[560] leading-[1.15] tracking-[-0.015em] underline decoration-1 underline-offset-[0.2em] hover:decoration-2" />
      </p>
      <ul className="mt-[clamp(1.6rem,3vw,2.6rem)] grid gap-x-10 gap-y-8 md:grid-cols-3">
        {TOPICS.map(({ id, title, body, subject, action }) => (
          <li key={id} id={id} className="flex scroll-mt-24 flex-col">
            <Heading className={SMALL_HEADING}>{title}</Heading>
            <p className="mt-2 text-[1.0625rem] leading-[1.5] text-fg-mid">{body}</p>
            <p className="mt-1">
              <MailLink subject={subject} label={action} className={`inline-flex min-h-11 items-center font-bold ${LINK}`} />
            </p>
          </li>
        ))}
      </ul>
    </>
  );
}
