import { StudioOutboundLink } from "@/components/studio/studio-outbound-link";
import { PLATFORM_NAME, STUDIO_CAD_LINE, type StudioCutout, type StudioData } from "@/lib/studio";

/** Where each cut-out stands on the shelf (percent of the stage), by slug. Unknown slugs take the next free spot. */
const SPOTS = [
  { left: "3%", bottom: "9%", height: "84%", z: 10 },
  { left: "50%", bottom: "9%", height: "72%", z: 20, center: true },
  { right: "1%", bottom: "9%", height: "62%", z: 10 },
];

function Cutout({ cutout, spot, priority }: { cutout: StudioCutout; spot: (typeof SPOTS)[number]; priority: boolean }) {
  return (
    // All three stand in the first screen on a desktop, so none is lazy (35-125 KB each); the centre one goes first.
    // eslint-disable-next-line @next/next/no-img-element -- a transparent WebP render at its own size; nothing for an optimiser to do.
    <img
      src={cutout.src}
      alt={cutout.alt}
      width={cutout.width}
      height={cutout.height}
      loading="eager"
      fetchPriority={priority ? "high" : "auto"}
      decoding="async"
      className="absolute w-auto drop-shadow-[0_24px_30px_rgba(0,0,0,0.55)]"
      style={{
        left: spot.left,
        right: spot.right,
        bottom: spot.bottom,
        height: spot.height,
        zIndex: spot.z,
        transform: spot.center ? "translateX(-50%)" : undefined,
      }}
    />
  );
}

/**
 * The studio's opening: what it is, how it designs (said once, plainly), where
 * it sells, and three of its designs as cut-out renders standing on a lit
 * shelf. Server Component; the shop links are the only client code.
 */
export function StudioHero({ data }: { data: StudioData }) {
  const cutouts = data.hero.cutouts.slice(0, SPOTS.length);
  return (
    <section aria-labelledby="studio-heading" className="relative overflow-hidden">
      <div
        aria-hidden
        className="pointer-events-none absolute inset-0"
        style={{
          background:
            "radial-gradient(55% 60% at 74% 42%, rgba(201,162,92,0.20) 0%, rgba(201,162,92,0.05) 45%, transparent 72%), radial-gradient(45% 45% at 12% 0%, rgba(253,239,196,0.06) 0%, transparent 70%)",
        }}
      />
      <div className="relative mx-auto grid max-w-[1320px] grid-cols-[minmax(0,_1fr)] items-center gap-10 px-4 pb-14 pt-10 sm:px-6 sm:pt-16 lg:grid-cols-[minmax(0,_1fr)_minmax(0,_520px)] lg:gap-14 lg:pb-20">
        <div className="text-center lg:text-left">
          <p className="text-[11px] font-semibold uppercase tracking-[0.32em] text-[#c9a25c]">Valice Studio</p>
          <h1
            id="studio-heading"
            className="mt-5 font-serif text-[40px] font-medium leading-[1.04] tracking-[-0.025em] text-[#f4ead2] sm:text-[54px] lg:text-[62px] xl:text-[68px]"
          >
            Gothic objects,{" "}
            <span
              style={{
                backgroundImage: "linear-gradient(135deg, #fdefc4 0%, #e2c27a 45%, #c9a25c 100%)",
                WebkitBackgroundClip: "text",
                backgroundClip: "text",
                WebkitTextFillColor: "transparent",
                color: "transparent",
              }}
            >
              made to print.
            </span>
          </h1>
          <p className="mx-auto mt-6 max-w-xl text-base leading-relaxed text-fg-mid sm:text-[17px] lg:mx-0">
            Valice Studio is the design side of Valice Press: original 3D-printable decor, printable wall art and a few
            printed goods, sold through our shops on Etsy, Cults3D and Gumroad.
          </p>
          <p className="mx-auto mt-4 max-w-xl text-[14px] leading-relaxed text-fg-soft lg:mx-0">
            {STUDIO_CAD_LINE} Every picture on this page is labelled as the 3D render, artwork preview or mockup it is;
            none is a photograph of a printed piece.
          </p>
          <ul className="mt-8 flex flex-wrap items-center justify-center gap-2.5 lg:justify-start">
            {data.shops.map((shop) => (
              <li key={shop.platform}>
                <StudioOutboundLink
                  href={shop.url}
                  product="shop"
                  platform={shop.platform}
                  group="shop"
                  className="inline-flex min-h-11 items-center gap-2 rounded-full border border-[rgba(201,162,92,0.45)] bg-[rgba(201,162,92,0.06)] px-5 text-[13.5px] font-semibold text-[#f1e3c0] transition-colors hover:border-[rgba(201,162,92,0.85)] hover:bg-[rgba(201,162,92,0.14)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#c9a25c] focus-visible:ring-offset-2 focus-visible:ring-offset-[#050705]"
                  label={`${PLATFORM_NAME[shop.platform]} shop`}
                  context="Valice Studio"
                />
              </li>
            ))}
          </ul>
          <nav aria-label="On this page" className="mt-7">
            <ul className="flex flex-wrap items-center justify-center gap-x-5 gap-y-2 text-[12px] font-medium uppercase tracking-[0.18em] text-fg-soft lg:justify-start">
              <li><a className="inline-flex min-h-11 items-center hover:text-[#f1e3c0]" href="#designs">3D designs</a></li>
              <li><a className="inline-flex min-h-11 items-center hover:text-[#f1e3c0]" href="#art">Wall art</a></li>
              <li><a className="inline-flex min-h-11 items-center hover:text-[#f1e3c0]" href="#printed">Printed goods</a></li>
              <li><a className="inline-flex min-h-11 items-center hover:text-[#f1e3c0]" href="#bundles">Bundles</a></li>
              {data.capsule.designs.length > 0 && (
                <li><a className="inline-flex min-h-11 items-center hover:text-[#f1e3c0]" href="#capsule">Capsule I</a></li>
              )}
              {data.apparel.length > 0 && (
                <li><a className="inline-flex min-h-11 items-center hover:text-[#f1e3c0]" href="#apparel">T-shirt designs</a></li>
              )}
            </ul>
          </nav>
        </div>

        {cutouts.length > 0 && (
          <figure className="relative mx-auto h-[300px] w-full max-w-[520px] sm:h-[400px] lg:h-[440px]">
            <div
              aria-hidden
              className="absolute inset-x-[8%] bottom-[2%] top-[10%] rounded-t-[999px] border border-b-0 border-[rgba(201,162,92,0.22)]"
              style={{ background: "radial-gradient(70% 60% at 50% 70%, rgba(253,239,196,0.10) 0%, transparent 70%)" }}
            />
            {cutouts.map((c, i) => (
              <Cutout key={c.slug} cutout={c} spot={SPOTS[i]} priority={i === 1} />
            ))}
            <div aria-hidden className="absolute bottom-[8.5%] left-[4%] right-[4%] h-px bg-gradient-to-r from-transparent via-[#c9a25c] to-transparent" />
            <div aria-hidden className="absolute bottom-[4%] left-1/2 h-8 w-[78%] -translate-x-1/2 rounded-[50%] bg-black/50 blur-xl" />
            <figcaption className="absolute bottom-0 right-2 text-[10.5px] font-semibold uppercase tracking-[0.16em] text-fg-fade">
              Renders
            </figcaption>
          </figure>
        )}
      </div>
    </section>
  );
}
