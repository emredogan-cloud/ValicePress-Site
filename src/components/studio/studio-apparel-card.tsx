import { IMAGE_KIND_LABEL, apparelColourLine, type StudioApparelDesign, type StudioImage } from "@/lib/studio";

/*
 * An apparel design as a card. Server Component: no script.
 *
 * PICTURES. The card shows the design on a drawn shirt (a digital mockup); on
 * hover, or while anything in the card has keyboard focus, the flat artwork
 * fades in over it. Both pictures are in the page with their own alt text and
 * their own label, so whichever is showing says what it is. With reduced
 * motion asked for, the change is instant.
 *
 * DETAILS. The description and the shirt colours sit in a native disclosure
 * (<details>): keyboard and screen readers get its behaviour for free, and
 * focusing its summary also brings up the artwork.
 *
 * No link: the design is not on Amazon yet.
 */

/** `srcset` for a 5:6 picture made at 600 and 1200 px. */
function srcSet(img: StudioImage) {
  return `${img.small} 600w, ${img.src} ${img.width}w`;
}

const SIZES = "(min-width: 1280px) 300px, (min-width: 1024px) 31vw, (min-width: 640px) 46vw, 94vw";

const LABEL =
  "pointer-events-none absolute left-3 top-3 inline-flex items-center rounded-full bg-[rgba(12,10,8,0.72)] px-2.5 py-1 text-[10.5px] font-semibold uppercase tracking-[0.14em] text-[#f1e3c0] backdrop-blur-sm transition-opacity duration-500 motion-reduce:transition-none";

export function StudioApparelCard({ design }: { design: StudioApparelDesign }) {
  const titleId = `apparel-${design.slug}-title`;
  const { mockup, art } = design;
  const eyebrow = [`No. ${String(design.number).padStart(2, "0")}`, design.collection, design.season].filter(Boolean).join(" · ");

  return (
    <article
      aria-labelledby={titleId}
      className="group flex h-full flex-col overflow-hidden rounded-[22px] border border-[rgba(201,162,92,0.16)] bg-[linear-gradient(180deg,#14110d_0%,#0b0907_100%)] transition-colors focus-within:border-[rgba(201,162,92,0.55)] hover:border-[rgba(201,162,92,0.4)]"
    >
      <div
        className="relative m-2.5 overflow-hidden rounded-[16px] bg-[#0b0d0a] ring-1 ring-[rgba(201,162,92,0.22)]"
        style={{ aspectRatio: `${mockup.width} / ${mockup.height}` }}
      >
        {/* eslint-disable-next-line @next/next/no-img-element -- a fixed 5:6 WebP made at 600 and 1200 px; the
            site's image loader would hand back the same file, and srcset/sizes here pick between the two copies. */}
        <img
          src={mockup.small}
          srcSet={srcSet(mockup)}
          sizes={SIZES}
          width={mockup.width}
          height={mockup.height}
          alt={mockup.alt}
          loading="lazy"
          decoding="async"
          className="absolute inset-0 h-full w-full object-cover"
        />
        {/* eslint-disable-next-line @next/next/no-img-element -- as above */}
        <img
          src={art.small}
          srcSet={srcSet(art)}
          sizes={SIZES}
          width={art.width}
          height={art.height}
          alt={art.alt}
          loading="lazy"
          decoding="async"
          data-apparel-art=""
          className="absolute inset-0 h-full w-full object-cover opacity-0 transition-opacity duration-500 group-focus-within:opacity-100 group-hover:opacity-100 motion-reduce:transition-none"
        />
        <span className={`${LABEL} group-focus-within:opacity-0 group-hover:opacity-0`}>{IMAGE_KIND_LABEL[mockup.kind]}</span>
        <span aria-hidden className={`${LABEL} opacity-0 group-focus-within:opacity-100 group-hover:opacity-100`}>
          {IMAGE_KIND_LABEL[art.kind]}
        </span>
      </div>

      <div className="flex flex-1 flex-col px-5 pb-5 pt-3">
        <p className="text-[10.5px] font-semibold uppercase tracking-[0.2em] text-[#c9a25c]">{eyebrow}</p>
        <h3 id={titleId} className="mt-2 font-serif text-[21px] font-medium leading-tight text-[#f4ead2]">
          {design.name}
        </h3>
        <p className="mt-2 text-[14px] leading-relaxed text-fg-mid">{design.subtitle}</p>
        <details className="mt-4 border-t border-[rgba(201,162,92,0.14)] pt-3 [&_summary::-webkit-details-marker]:hidden">
          <summary className="inline-flex min-h-11 cursor-pointer list-none items-center gap-2 text-[13px] font-semibold text-[#f1e3c0] underline decoration-[rgba(201,162,92,0.5)] underline-offset-4 hover:decoration-[#c9a25c] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#c9a25c] focus-visible:ring-offset-2 focus-visible:ring-offset-[#0b0907]">
            About the design
          </summary>
          <p className="mt-2 text-[14px] leading-relaxed text-fg-mid">{design.summary}</p>
          <p className="mt-2 text-[13px] text-fg-soft">{apparelColourLine(design.colours)}</p>
        </details>
      </div>
    </article>
  );
}
