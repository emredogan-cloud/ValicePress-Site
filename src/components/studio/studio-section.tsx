import type { ReactNode } from "react";

/** One part of /studio: eyebrow, an h2, a short introduction, then its cards. Server Component. */
export function StudioSection({
  id,
  eyebrow,
  title,
  intro,
  children,
}: {
  id: string;
  eyebrow: string;
  title: string;
  intro?: ReactNode;
  children: ReactNode;
}) {
  return (
    <section id={id} aria-labelledby={`${id}-heading`} className="scroll-mt-24 pt-20 sm:pt-28">
      <div className="max-w-3xl">
        <p className="text-[11px] font-semibold uppercase tracking-[0.32em] text-[#c9a25c]">{eyebrow}</p>
        <h2 id={`${id}-heading`} className="mt-3 font-serif text-[32px] font-medium leading-[1.1] tracking-[-0.02em] text-[#f4ead2] sm:text-[42px]">
          {title}
        </h2>
        {intro && <div className="mt-4 space-y-3 text-[15.5px] leading-relaxed text-fg-mid">{intro}</div>}
      </div>
      <div className="mt-10">{children}</div>
    </section>
  );
}
