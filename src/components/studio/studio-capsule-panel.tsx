import { IMAGE_KIND_LABEL, apparelColourLine, type StudioCapsuleDesign, type StudioImage } from "@/lib/studio";

/*
 * A two-sided shirt as an upright card. Server Component: no script.
 *
 * TURNING. The shirt lies in a 3D stage: its back faces the reader, its front
 * is on the other side of the same card. A native radio pair, "Back" and
 * "Front", turns it, so the keyboard, touch and screen readers get the
 * browser's own behaviour; the state lives in the inputs and CSS reads it with
 * :has(). A tap or click on the shirt itself is a label for the other side.
 * With reduced motion asked for, the change is instant and nothing tilts.
 *
 * PICTURES. Both sides are in the page with their own alt text; each says what
 * it is (a digital mockup). The flat artwork of both sides stands in a closed
 * <details>, labelled as artwork, so the browser fetches it only when opened.
 *
 * No link: the design is not on Amazon yet.
 */

function srcSet(img: StudioImage) {
  return `${img.small} 600w, ${img.src} ${img.width}w`;
}

const STAGE_SIZES = "(min-width: 1280px) 390px, (min-width: 768px) 46vw, 84vw";
const ART_SIZES = "(min-width: 1280px) 170px, (min-width: 768px) 21vw, 38vw";

const FACE = "absolute inset-0 h-full w-full object-cover [backface-visibility:hidden]";

const TURNER =
  "relative h-full w-full transition-transform duration-[900ms] ease-[cubic-bezier(0.2,0.7,0.2,1)] [transform-style:preserve-3d] motion-reduce:transition-none " +
  "group-has-[[data-side=front]:checked]/turn:[transform:rotateY(180deg)] " +
  "motion-safe:[@media(hover:hover)]:group-hover/stage:[transform:rotateY(-9deg)] " +
  "motion-safe:[@media(hover:hover)]:group-has-[[data-side=front]:checked]/turn:group-hover/stage:[transform:rotateY(171deg)]";

const CHOICE =
  "inline-flex min-h-11 min-w-[88px] cursor-pointer items-center justify-center rounded-full px-4 text-[13px] font-semibold text-fg-mid transition-colors hover:text-[#f1e3c0] " +
  "has-[:checked]:bg-[#c9a25c] has-[:checked]:text-[#14110d] has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-[#f1e3c0]";

export function StudioCapsulePanel({ design }: { design: StudioCapsuleDesign }) {
  const id = `capsule-${design.slug}`;
  const sides = [
    { key: "back", label: "Back", side: design.back },
    { key: "front", label: "Front", side: design.front },
  ] as const;

  return (
    <article
      id={design.slug}
      aria-labelledby={`${id}-title`}
      className="group/turn flex scroll-mt-24 h-full flex-col overflow-hidden rounded-[26px] border border-[rgba(201,162,92,0.18)] bg-[linear-gradient(180deg,#14110d_0%,#0b0907_100%)]"
    >
      <div className="p-3">
        <div
          className="group/stage relative mx-auto [perspective:1600px]"
          style={{ aspectRatio: `${design.back.mockup.width} / ${design.back.mockup.height}` }}
        >
          <div className={TURNER} data-turner="">
            {sides.map(({ key, side }) => (
              // eslint-disable-next-line @next/next/no-img-element -- a fixed 5:6 WebP made at 600 and 1200 px; srcset picks between the two copies
              <img
                key={key}
                src={side.mockup.small}
                srcSet={srcSet(side.mockup)}
                sizes={STAGE_SIZES}
                width={side.mockup.width}
                height={side.mockup.height}
                alt={side.mockup.alt}
                loading="lazy"
                decoding="async"
                className={`${FACE} rounded-[18px] ring-1 ring-[rgba(201,162,92,0.2)] ${key === "front" ? "[transform:rotateY(180deg)]" : ""}`}
              />
            ))}
          </div>
          <span className="pointer-events-none absolute left-3 top-3 inline-flex items-center rounded-full bg-[rgba(12,10,8,0.72)] px-2.5 py-1 text-[10.5px] font-semibold uppercase tracking-[0.14em] text-[#f1e3c0] backdrop-blur-sm">
            {IMAGE_KIND_LABEL[design.back.mockup.kind]}
          </span>
          {/* The shirt itself is a pointer shortcut for the choice below it; the radios carry the names. */}
          <label aria-hidden htmlFor={`${id}-front`} className="absolute inset-0 cursor-pointer group-has-[[data-side=front]:checked]/turn:hidden" />
          <label aria-hidden htmlFor={`${id}-back`} className="absolute inset-0 hidden cursor-pointer group-has-[[data-side=front]:checked]/turn:block" />
        </div>
      </div>

      <div className="flex flex-1 flex-col px-5 pb-6 pt-2 sm:px-6">
        <p className="text-[10.5px] font-semibold uppercase tracking-[0.2em] text-[#c9a25c]">
          {`No. ${String(design.number).padStart(2, "0")} · ${design.group}`}
        </p>
        <h3 id={`${id}-title`} className="mt-2 font-serif text-[28px] font-medium leading-[1.12] tracking-[-0.01em] text-[#f4ead2]">
          {design.name}
        </h3>
        <p className="mt-2 font-serif text-[17px] italic leading-snug text-[#e9d9b4]">{design.subtitle}</p>

        <fieldset className="mt-5">
          <legend className="sr-only">{`Side of the shirt: ${design.name}`}</legend>
          <div className="inline-flex rounded-full border border-[rgba(201,162,92,0.3)] p-1">
            {sides.map(({ key, label }) => (
              <label key={key} htmlFor={`${id}-${key}`} className={CHOICE}>
                <input
                  type="radio"
                  id={`${id}-${key}`}
                  name={`${id}-side`}
                  value={key}
                  data-side={key}
                  defaultChecked={key === "back"}
                  className="sr-only"
                />
                {label}
              </label>
            ))}
          </div>
        </fieldset>

        <p className="mt-5 text-[14.5px] leading-relaxed text-fg-mid">{design.summary}</p>
        <p className="mt-3 text-[13px] text-fg-soft">{apparelColourLine(design.colours)}</p>

        <details className="group/art mt-auto pt-5">
          <summary className="inline-flex min-h-11 cursor-pointer list-none items-center gap-2 text-[13px] font-semibold text-[#e9d9b4] underline decoration-[rgba(201,162,92,0.5)] underline-offset-4 hover:decoration-[#c9a25c] [&::-webkit-details-marker]:hidden">
            <span className="group-open/art:hidden">See the flat artwork</span>
            <span className="hidden group-open/art:inline">Hide the flat artwork</span>
            <span className="sr-only">{`: ${design.name}`}</span>
          </summary>
          <ul className="mt-4 grid grid-cols-2 gap-3">
            {sides.map(({ key, label, side }) => (
              <li key={key}>
                <figure>
                  {/* eslint-disable-next-line @next/next/no-img-element -- as above */}
                  <img
                    src={side.art.small}
                    srcSet={srcSet(side.art)}
                    sizes={ART_SIZES}
                    width={side.art.width}
                    height={side.art.height}
                    alt={side.art.alt}
                    loading="lazy"
                    decoding="async"
                    className="h-auto w-full rounded-[14px] bg-[#0b0d0a] ring-1 ring-[rgba(201,162,92,0.2)]"
                  />
                  <figcaption className="mt-2 text-[11.5px] uppercase tracking-[0.14em] text-fg-soft">{`${label} artwork`}</figcaption>
                </figure>
              </li>
            ))}
          </ul>
        </details>
      </div>
    </article>
  );
}
