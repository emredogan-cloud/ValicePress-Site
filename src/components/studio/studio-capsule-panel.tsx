import { IMAGE_KIND_LABEL, apparelColourLine, type StudioCapsuleDesign, type StudioImage } from "@/lib/studio";

/*
 * A two-sided shirt as a wide panel. Server Component: no script.
 *
 * TURNING. The shirt lies in a 3D stage: its back faces the reader, its front
 * is on the other side of the same card. A native radio pair, "Back" and
 * "Front", turns it, so the keyboard, touch and screen readers get the
 * browser's own behaviour; the state lives in the inputs and CSS reads it with
 * :has(). A tap or click on the shirt itself is a label for the other side.
 * With reduced motion asked for, the change is instant and nothing tilts.
 *
 * PICTURES. Both sides are in the page with their own alt text; each says what
 * it is (a digital mockup). The flat artwork of both sides stands beside the
 * text, labelled as artwork.
 *
 * No link: the design is not on Amazon yet.
 */

function srcSet(img: StudioImage) {
  return `${img.small} 600w, ${img.src} ${img.width}w`;
}

const STAGE_SIZES = "(min-width: 1024px) 520px, (min-width: 640px) 80vw, 94vw";
const ART_SIZES = "(min-width: 1024px) 230px, 44vw";

const FACE = "absolute inset-0 h-full w-full object-cover [backface-visibility:hidden]";

const TURNER =
  "relative h-full w-full transition-transform duration-[900ms] ease-[cubic-bezier(0.2,0.7,0.2,1)] [transform-style:preserve-3d] motion-reduce:transition-none " +
  "group-has-[[data-side=front]:checked]/turn:[transform:rotateY(180deg)] " +
  "motion-safe:[@media(hover:hover)]:group-hover/stage:[transform:rotateY(-9deg)] " +
  "motion-safe:[@media(hover:hover)]:group-has-[[data-side=front]:checked]/turn:group-hover/stage:[transform:rotateY(171deg)]";

const CHOICE =
  "inline-flex min-h-11 min-w-[88px] cursor-pointer items-center justify-center rounded-full px-4 text-[13px] font-semibold text-fg-mid transition-colors hover:text-[#f1e3c0] " +
  "has-[:checked]:bg-[#c9a25c] has-[:checked]:text-[#14110d] has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-[#f1e3c0]";

export function StudioCapsulePanel({ design, flipped = false }: { design: StudioCapsuleDesign; flipped?: boolean }) {
  const id = `capsule-${design.slug}`;
  const sides = [
    { key: "back", label: "Back", side: design.back },
    { key: "front", label: "Front", side: design.front },
  ] as const;

  return (
    <article
      aria-labelledby={`${id}-title`}
      className="group/turn grid overflow-hidden rounded-[26px] border border-[rgba(201,162,92,0.18)] bg-[linear-gradient(180deg,#14110d_0%,#0b0907_100%)] lg:grid-cols-2"
    >
      <div className={`p-3 sm:p-4 ${flipped ? "lg:order-2" : ""}`}>
        <div
          className="group/stage relative mx-auto max-w-[560px] [perspective:1600px]"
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

      <div className="flex flex-col justify-center px-6 pb-8 pt-3 sm:px-10 lg:py-10">
        <p className="text-[10.5px] font-semibold uppercase tracking-[0.2em] text-[#c9a25c]">
          {`No. ${String(design.number).padStart(2, "0")} · ${design.group}`}
        </p>
        <h3 id={`${id}-title`} className="mt-3 font-serif text-[30px] font-medium leading-[1.1] tracking-[-0.01em] text-[#f4ead2] sm:text-[38px]">
          {design.name}
        </h3>
        <p className="mt-3 font-serif text-[18px] italic leading-snug text-[#e9d9b4]">{design.subtitle}</p>

        <fieldset className="mt-6">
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

        <p className="mt-6 max-w-prose text-[15px] leading-relaxed text-fg-mid">{design.summary}</p>
        <p className="mt-3 text-[13px] text-fg-soft">{apparelColourLine(design.colours)}</p>

        <ul className="mt-7 grid max-w-[480px] grid-cols-2 gap-3">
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
      </div>
    </article>
  );
}
