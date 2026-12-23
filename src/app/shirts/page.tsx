import type { Metadata } from "next";
import Link from "next/link";

import { CinematicHeader } from "@/components/home/cinematic-header";
import { HomeFooter } from "@/components/home/home-footer";
import { Letter } from "@/components/home/letter";
import { EarlyPicture } from "@/components/media/early-picture";
import { Capsule, type TurningShirt } from "@/components/shirts/capsule";
import { Rack } from "@/components/shirts/rack";
import type { ShirtScale } from "@/components/shirts/shirt-still";
import styles from "@/components/shirts/shirts.module.css";
import { buildPageMetadata } from "@/lib/metadata";
import { STUDIO, STUDIO_APPAREL_LINE, type StudioCapsuleDesign } from "@/lib/studio";
import { SHIRT_CLOTH, SHIRT_LOOKS, SHIRT_MESH, SHIRT_PICTURE } from "@/lib/studio-shirts";

/**
 * /shirts — the t-shirt designs. Six of them are drawn on both sides and can be taken
 * from the rail and turned; sixteen have a drawing on the front.
 *
 * None is on sale: the designs are prepared for Amazon Merch on Demand and not on
 * Amazon yet, so the page has no price, no shop button and no date, and says so. When a
 * design is live, its Amazon page is linked here.
 *
 * Fully static: no request-time data.
 */
const { apparel, capsule } = STUDIO;
const count = apparel.length + capsule.designs.length;

export const metadata: Metadata = buildPageMetadata({
  title: "Gothic t-shirt designs, front and back",
  description: `${count} Gothic drawings for t-shirts: rose windows, a cathedral moth, a cat at vespers. Take a shirt from the rail, turn it round and look at its inks.`,
  path: "/shirts",
  ogTitle: "Gothic drawings to wear",
  ogDescription: "Take a shirt from the rail and turn it round: a quiet front, and the drawing on the back.",
  image: { url: "/images/studio/shirts/share.jpg", width: 1200, height: 630, alt: "Three black t-shirts with Gothic drawings on a brass rail, digital mockup", type: "image/jpeg" },
});

/** `--u` of `.capsule` in shirts.module.css. */
const SCALE: ShirtScale = [
  ["(min-width: 2100px)", "86px"],
  ["(min-width: 960px)", "4.09vw"],
  ["(min-width: 600px)", "6.1vw"],
  ["", "12.2vw"],
];

/** Only what the rail needs goes to the browser, not the whole catalogue. */
function turning(design: StudioCapsuleDesign): TurningShirt | null {
  const look = SHIRT_LOOKS[design.slug];
  const { front, back } = look?.sides ?? {};
  if (!look || !front?.art || !back?.art) return null;
  const side = (key: "front" | "back", { still, art }: { still: Record<string, string>; art?: string }) => {
    const { alt, src, small, width, height } = design[key].art;
    return { alt: design[key].mockup.alt, still, art: art!, flat: { alt, src, small, width, height } };
  };
  return {
    slug: design.slug,
    name: design.name,
    subtitle: design.subtitle,
    summary: design.summary,
    widths: look.widths,
    cloths: Object.keys(back.still).map((name) => ({ name, colour: SHIRT_CLOTH[name] })),
    inks: look.inks ?? [],
    sides: { front: side("front", front), back: side("back", back) },
  };
}

const LINK = "underline decoration-1 underline-offset-[0.22em] hover:decoration-2";

export default function ShirtsPage() {
  const shirts = capsule.designs.map(turning).filter((s): s is TurningShirt => s !== null);
  return (
    <div className="light-page">
      <CinematicHeader active="shirts" />

      <main id="main-content">
        <EarlyPicture src="/images/studio/wall/stone.webp" type="image/webp" />
        <div className={styles.wall}>
          <div className={styles.opening}>
            <h1>Gothic drawings to wear</h1>
            <p>
              {count} t-shirt designs. The first {numberWord(shirts.length)} have a quiet front and the drawing on the back: take one and turn it round, try its
              other cloth, or press an ink to see what it draws. None is on sale yet.{" "}
              <a href="#letter">Ask for a letter on the day they are</a>.
            </p>
          </div>

          <h2 className="sr-only">Drawn on both sides</h2>
          <Capsule shirts={shirts} mesh={SHIRT_MESH} picture={SHIRT_PICTURE} scale={SCALE} />

          <div className={styles.between}>
            <h2>One drawing, on the front</h2>
            <p>{apparel.length} designs in four groups. Open one to see the drawing large.</p>
          </div>
          <Rack designs={apparel} />
        </div>

        <div id="letter" className="scroll-mt-16">
          <Letter
            source="shirts"
            heading="A letter on the day the shirts are on sale"
            text="It is the same short letter that tells of new books and objects, a few times a year. One click stops it."
          />
        </div>

        <section aria-labelledby="plainly-heading" className="grid gap-x-16 gap-y-6 px-[var(--gutter)] pb-[clamp(3rem,6vw,6rem)] lg:grid-cols-[1fr_1.6fr]">
          <h2 id="plainly-heading" className="font-serif text-[clamp(1.8rem,3vw,3rem)] font-[560] leading-[1.1] tracking-[-0.018em]">
            Plainly said
          </h2>
          <div className="grid max-w-[68ch] gap-4 text-[1.125rem] leading-[1.55] text-fg-mid">
            <p>
              The shirts here are digital mockups, not photographs: each drawing lies on our own 3D model of a t-shirt, at the size it is prepared for. The
              designs are made for Amazon Merch on Demand and are not on Amazon yet, so there is nothing to buy and no date.
            </p>
            <p>
              The two-sided designs: {lowerFirst(capsule.made)} The others: {lowerFirst(STUDIO_APPAREL_LINE)}
            </p>
            <p>
              Would you like one of the drawings on something else?{" "}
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

const WORDS = ["none", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten", "eleven", "twelve"];
const numberWord = (n: number) => WORDS[n] ?? String(n);
const lowerFirst = (s: string) => s.charAt(0).toLowerCase() + s.slice(1);
