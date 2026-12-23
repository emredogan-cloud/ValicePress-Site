import type { Metadata } from "next";
import Link from "next/link";

import { CinematicHeader } from "@/components/home/cinematic-header";
import { HomeFooter } from "@/components/home/home-footer";
import { EarlyPicture } from "@/components/media/early-picture";
import { StudioBundles } from "@/components/studio/studio-bundles";
import { ShirtRail } from "@/components/studio/shirt-rail";
import { StudioWall } from "@/components/studio/wall/studio-wall";
import { buildPageMetadata } from "@/lib/metadata";
import { STUDIO_CAD_LINE, studioProducts } from "@/lib/studio";
import { STUDIO_ROOMS } from "@/lib/studio-rooms";

/**
 * /studio — everything Valice Studio makes, on one stone wall at one scale: 3D designs,
 * four botanical prints and a mug. Every thing on it opens a page of its own at
 * `/studio/<slug>`; the shirts hang on `/shirts`.
 *
 * What is shown comes from `src/content/studio.json`, written from the studio's shop
 * records: only listings recorded as live, and every shop button links the exact one.
 * No prices, no ratings, no claim of physical testing; every picture is a drawing of
 * the file itself or a labelled mockup.
 *
 * Fully static: no request-time data.
 */
const designs = studioProducts("designs").length;

export const metadata: Metadata = buildPageMetadata({
  title: "Valice Studio: 3D-printable Gothic designs",
  description: `${designs} Gothic designs for your own 3D printer, on one wall at one scale: vases, lanterns, frames, bookends, clay cutters. On Etsy, Cults3D, Gumroad and Thangs.`,
  path: "/studio",
  ogTitle: "Valice Studio: Gothic things for your 3D printer",
  ogDescription: "Vases, lanterns, frames, bookends and clay cutters, on one wall at one scale. Open one to pull it apart, layer by layer.",
  image: { url: "/images/studio/share.jpg", width: 1200, height: 630, alt: "Vases, a footed bowl and photo frames on a stone ledge, 3D render", type: "image/jpeg" },
});

const LINK = "underline decoration-1 underline-offset-[0.22em] hover:decoration-2";

export default function StudioPage() {
  return (
    <div className="light-page">
      <CinematicHeader active="studio" />

      <main id="main-content">
        <EarlyPicture src="/images/studio/wall/stone.webp" type="image/webp" />
        <StudioWall>
          <h1>Gothic things for your 3D printer</h1>
          <p>
            {designs} designs, all standing at one scale. Open one to turn it round and pull it apart, layer by layer. The files are on Etsy, Cults3D,
            Gumroad and Thangs;{" "}
            <Link href="/where-to-buy" className={LINK}>
              see which shop has what
            </Link>
            .
          </p>
          <nav aria-label="On this page">
            <ul>
              {STUDIO_ROOMS.map((room) => (
                <li key={room.key}>
                  <a href={`#${room.key}`}>{room.heading}</a>
                </li>
              ))}
              <li>
                <a href="#bundles">Bundles</a>
              </li>
              <li>
                <a href="#shirts">Shirts</a>
              </li>
            </ul>
          </nav>
        </StudioWall>

        <StudioBundles />
        <ShirtRail />

        <section aria-labelledby="plainly-heading" className="grid gap-x-16 gap-y-6 px-[var(--gutter)] py-[clamp(3rem,6vw,6rem)] lg:grid-cols-[1fr_1.6fr]">
          <h2 id="plainly-heading" className="font-serif text-[clamp(1.8rem,3vw,3rem)] font-[560] leading-[1.1] tracking-[-0.018em]">
            Plainly said
          </h2>
          <div className="grid max-w-[68ch] gap-4 text-[1.125rem] leading-[1.55] text-fg-mid">
            <p>
              {STUDIO_CAD_LINE} The 3D files are slicer-verified in PrusaSlicer 2.8 and Bambu Studio 2.9; Collection I and the Classic organizer in PrusaSlicer
              2.8.
            </p>
            <p>
              Nothing on this wall is a photograph. The things are drawn from their own files, the flowers, candles, books and pens beside them are props, and
              the prints and the mug are digital mockups. The posters come without the rods they hang from.
            </p>
            <p>
              Prices, checkout and delivery are with each shop, and{" "}
              <Link href="/where-to-buy" className={`${LINK} font-bold text-ink`}>
                one page shows them all
              </Link>
              . The files are for personal use; each listing states its license.
            </p>
            <p>
              A custom piece, or a commercial license?{" "}
              <Link href="/contact" className={`${LINK} font-bold text-ink`}>
                Write to us
              </Link>
              .
            </p>
          </div>
        </section>
      </main>

      <HomeFooter />
    </div>
  );
}
