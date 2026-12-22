import type { Metadata } from "next";
import Link from "next/link";

import { CinematicHeader } from "@/components/home/cinematic-header";
import { HomeFooter } from "@/components/home/home-footer";
import { StudioApparelCard } from "@/components/studio/studio-apparel-card";
import { StudioBundleCard } from "@/components/studio/studio-bundle-card";
import { StudioCapsulePanel } from "@/components/studio/studio-capsule-panel";
import { StudioCard } from "@/components/studio/studio-card";
import { StudioHero } from "@/components/studio/studio-hero";
import { StudioSection } from "@/components/studio/studio-section";
import { buildPageMetadata } from "@/lib/metadata";
import { STUDIO, STUDIO_APPAREL_LINE, STUDIO_CAD_LINE, studioProducts } from "@/lib/studio";

/**
 * /studio — Valice Studio: the brand's own 3D-printable designs, printable art
 * and printed goods, sold on Etsy, Cults3D and Gumroad, and the t-shirt designs
 * prepared for Amazon Merch (not on Amazon yet, so shown without any link).
 *
 * Everything on the page comes from `src/content/studio.json`, which
 * `scripts/studio/build-studio-data.mjs` writes from the studio's shop
 * records: only listings recorded as live are shown, and every button links
 * the exact listing. No prices, no Offer markup (an opening sale is running
 * and prices move), no ratings, no claim of physical testing; every picture
 * is labelled as the render or mockup it is.
 *
 * Fully static: no request-time data.
 */
export const metadata: Metadata = buildPageMetadata({
  title: "Valice Studio: 3D-printable Gothic designs",
  description:
    "Original Gothic 3D-printable designs, printable wall art and printed goods by Valice Studio, sold on Etsy, Cults3D and Gumroad.",
  path: "/studio",
  ogTitle: "Valice Studio — Gothic objects, made to print",
  ogDescription:
    "Sculptural 3D-printable designs, printable Gothic botanical art and printed goods, from the design side of Valice Press. On Etsy, Cults3D and Gumroad.",
  ...(STUDIO.og
    ? { image: { url: STUDIO.og.src, width: STUDIO.og.width, height: STUDIO.og.height, alt: STUDIO.og.alt, type: "image/jpeg" } }
    : {}),
});

const GRID = "grid grid-cols-1 items-start gap-5 sm:grid-cols-2 xl:grid-cols-3";
const APPAREL_GRID = "grid grid-cols-1 items-start gap-5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4";

export default function StudioPage() {
  const designs = studioProducts("designs");
  const art = studioProducts("art");
  const printed = studioProducts("printed");
  const { bundles, apparel, capsule, printedFormats } = STUDIO;

  return (
    <div className="cinematic-root">
      <CinematicHeader active="studio" />

      <main id="main-content" className="relative z-10">
        <StudioHero data={STUDIO} />

        <div className="mx-auto max-w-[1320px] px-4 sm:px-6">
          {designs.length > 0 && (
            <StudioSection
              id="designs"
              eyebrow="3D print files"
              title="3D-printable designs"
              intro={
                <>
                  <p>
                    Sculptural Gothic pieces to print at home: vases, organizers, lanterns for LED candles, and clay and
                    cookie cutters that come with their own display stands. Each download holds STL and ready-to-print 3MF
                    files with print notes; open a card to see exactly what is inside.
                  </p>
                  <p className="text-[14px] text-fg-soft">
                    Hover a card to see the design turn. Where a piece holds flowers, fresh stems stand in glass, such as a
                    test tube (not included): the print itself is not relied on to hold water.
                  </p>
                </>
              }
            >
              <ul className={GRID}>
                {designs.map((p, i) => (
                  <li key={p.slug}>
                    <StudioCard product={p} eager={i < 3} />
                  </li>
                ))}
              </ul>
            </StudioSection>
          )}

          {art.length > 0 && (
            <StudioSection
              id="art"
              eyebrow="Printable wall art"
              title="2D art"
              intro={
                <p>
                  Four Gothic botanical prints made to hang together, as high-resolution print files in five ratios. The
                  same artwork is printed to order as posters, tote bags and a journal, below.
                </p>
              }
            >
              <ul className={GRID}>
                {art.map((p) => (
                  <li key={p.slug}>
                    <StudioCard product={p} />
                  </li>
                ))}
              </ul>
            </StudioSection>
          )}

          {printed.length > 0 && (
            <StudioSection
              id="printed"
              eyebrow="Printed to order"
              title="Printed goods on Etsy"
              intro={
                <>
                  <p>
                    Our Cathedral Botanicals artwork as matte posters, tote bags and a journal, and our monogram on a mug.
                    Each piece is printed to order by our print partner, Printify, and ordered through our Etsy shop.
                  </p>
                  <p className="text-[14px] text-fg-soft">
                    The artwork was created with an AI image generator under our creative direction, then cleaned up and
                    vectorized by Valice Studio. The pictures are digital or AI-generated mockups, not photographs.
                  </p>
                </>
              }
            >
              <ul className={GRID}>
                {printed.map((p) => (
                  <li key={p.slug}>
                    <StudioCard product={p} formats={printedFormats} />
                  </li>
                ))}
              </ul>
            </StudioSection>
          )}

          {bundles.length > 0 && (
            <StudioSection
              id="bundles"
              eyebrow="Bundles"
              title="Bundles"
              intro={<p>Designs that belong together, in one download. Each bundle&rsquo;s page shows its current price.</p>}
            >
              <ul className={GRID}>
                {bundles.map((b) => (
                  <li key={b.slug} className="h-full">
                    <StudioBundleCard bundle={b} products={STUDIO.products} />
                  </li>
                ))}
              </ul>
            </StudioSection>
          )}

          {/* The two-sided capsule: also prepared for Amazon Merch and not on Amazon yet. */}
          {capsule.designs.length > 0 && (
            <StudioSection
              id="capsule"
              eyebrow="Coming to Amazon"
              title={capsule.name}
              intro={
                <>
                  <p>
                    Shirts drawn on both sides. The fronts keep almost silent; the backs carry the drawing. Thin ribs, taken
                    from a Gothic vault, run along the shoulders and grow out of each subject: a cat&rsquo;s whiskers, the
                    antennae of a moth, the pages of a book. Turn a shirt to see its other side.
                  </p>
                  <p className="text-[14px] text-fg-soft">
                    {capsule.made} The shirts are digital mockups, not photographs, and the designs are not on Amazon yet.
                  </p>
                </>
              }
            >
              {/* A row to swipe on a phone, a grid from 768 px on. `relative` keeps the visually hidden radios inside the row:
                  without it they would hang on the page and widen it. */}
              <ul className="relative -mx-4 flex snap-x snap-mandatory gap-4 overflow-x-auto px-4 pb-4 md:mx-0 md:grid md:grid-cols-2 md:gap-6 md:overflow-visible md:px-0 md:pb-0 xl:grid-cols-3">
                {capsule.designs.map((d) => (
                  <li key={d.slug} className="w-[86%] shrink-0 snap-center md:w-auto">
                    <StudioCapsulePanel design={d} />
                  </li>
                ))}
              </ul>
            </StudioSection>
          )}

          {/* Apparel designs prepared for Amazon Merch: not on Amazon yet, so no link, price or ASIN. */}
          {apparel.length > 0 && (
            <StudioSection
              id="apparel"
              eyebrow="Coming to Amazon"
              title="Gothic Forms t-shirt designs"
              intro={
                <>
                  <p>
                    Our first apparel collection, in the same Gothic language as the 3D designs: rose windows, a cathedral
                    front, a stone cat on a parapet, a scriptorium for teachers and three seasonal designs. They are prepared
                    for Amazon Merch on Demand and are not on Amazon yet, so there is nothing to buy here: once a design is
                    live, it will be listed with its Amazon page.
                  </p>
                  <p className="text-[14px] text-fg-soft">
                    {STUDIO_APPAREL_LINE} Hover or focus a card to see the flat artwork; the shirt is a digital mockup, not a
                    photograph.
                  </p>
                </>
              }
            >
              <ul className={APPAREL_GRID}>
                {apparel.map((a) => (
                  <li key={a.slug} className="h-full">
                    <StudioApparelCard design={a} />
                  </li>
                ))}
              </ul>
            </StudioSection>
          )}

          <section aria-labelledby="studio-about-heading" className="mt-24 rounded-[26px] border border-[rgba(201,162,92,0.2)] bg-[linear-gradient(180deg,#14110d_0%,#0b0907_100%)] p-6 sm:mt-32 sm:p-10">
            <p className="text-[11px] font-semibold uppercase tracking-[0.32em] text-[#c9a25c]">How the studio works</p>
            <h2 id="studio-about-heading" className="mt-3 font-serif text-[28px] font-medium leading-tight text-[#f4ead2] sm:text-[34px]">
              Plainly said
            </h2>
            <ul className="mt-6 grid gap-x-10 gap-y-4 text-[14.5px] leading-relaxed text-fg-mid md:grid-cols-2">
              <li>{STUDIO_CAD_LINE}</li>
              <li>
                The 3D files are slicer-verified in PrusaSlicer 2.8 and Bambu Studio 2.9; Collection I and the Classic
                organizer in PrusaSlicer 2.8.
              </li>
              <li>
                Every picture says what it is: a 3D render, an artwork preview, a digital mockup or an AI-generated mockup.
                None is a photograph of a printed piece.
              </li>
              <li>Prices, checkout and delivery are on each marketplace. The files are for personal use; each listing states its license.</li>
            </ul>
            <p className="mt-8 text-[15px] text-fg-mid">
              A custom piece, or a commercial license?{" "}
              <Link href="/contact" className="font-semibold text-[#f1e3c0] underline decoration-[rgba(201,162,92,0.6)] underline-offset-4 hover:decoration-[#c9a25c]">
                Write to us
              </Link>
              .
            </p>
          </section>

          <div className="h-24" />
        </div>
      </main>

      <HomeFooter />
    </div>
  );
}
