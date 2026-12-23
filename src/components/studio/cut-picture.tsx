import { preload } from "react-dom";
import type { CSSProperties } from "react";

import { EarlyPicture } from "@/components/media/early-picture";
import { Carried } from "@/components/studio/layers/carried";

/** The cuts of one picture, made by `scripts/studio/models/cuts.mjs`. */
export interface Cuts {
  /** The path without `-<width>.avif`. */
  src: string;
  /** Pixels across, narrow to wide. The last but one is there as WebP too. */
  widths: readonly number[];
  /** Pixels from top to bottom of the widest. */
  height: number;
}

/** How long something is, by media query, the last one without: [["(min-width: 900px)", "40vw"], ["", "80vw"]]. */
export type Lengths = readonly (readonly [media: string, length: string])[];

/**
 * `sizes` for a picture that is as wide as a `share` of a length. On the finest
 * screens, all of them phones, a picture of a little over two pixels to a point looks as
 * sharp as one of three, and is here in half the time.
 */
export function sizesOf(lengths: Lengths, share = 1): string {
  return lengths
    .flatMap(([media, length]) => {
      const size = (part: number) => `calc(${length} * ${Number(part.toFixed(3))})`;
      return media ? [`${media} ${size(share)}`] : [`(min-resolution: 2.5dppx) ${size(share * 0.72)}`, size(share)];
    })
    .join(", ");
}

const sources = ({ src, widths }: Cuts) => widths.map((w) => `${src}-${w}.avif ${w}w`).join(", ");

/**
 * For the page of one product: its picture travels with the link to it (`IntentLink`), so
 * it is there to be carried over when the page changes.
 */
export function bringAlong(cuts: Cuts, sizes: string) {
  preload(`${cuts.src}-${cuts.widths[0]}.avif`, { as: "image", type: "image/avif", imageSrcSet: sources(cuts), imageSizes: sizes, fetchPriority: "high" });
}

/**
 * One of our own pictures of a set, a part or a shirt: AVIF at several widths, which is
 * a third smaller than the same in WebP, and one WebP for a browser that does not know
 * AVIF.
 *
 * `name`: the same thing on another page. Following a link, the browser carries the
 * picture from its place there to its place here (`Carried`).
 */
export function CutPicture({
  cuts,
  sizes,
  alt,
  first = false,
  name,
  className,
  style,
}: {
  cuts: Cuts;
  sizes: string;
  alt: string;
  /** On the first screen: fetched at once and before everything else. */
  first?: boolean;
  name?: string;
  className?: string;
  style?: CSSProperties;
}) {
  const { src, widths, height } = cuts;
  return (
    <>
      {first && <EarlyPicture src={`${src}-${widths[0]}.avif`} type="image/avif" srcSet={sources(cuts)} sizes={sizes} />}
      <picture style={{ display: "contents" }}>
        <source type="image/avif" srcSet={sources(cuts)} sizes={sizes} />
        <Carried name={name}>
          {/* eslint-disable-next-line @next/next/no-img-element -- fixed cuts with transparency, made by scripts/studio */}
          <img
            loading={first ? "eager" : "lazy"}
            fetchPriority={first ? "high" : undefined}
            decoding="async"
            draggable={false}
            src={`${src}-${widths[Math.max(0, widths.length - 2)]}.webp`}
            alt={alt}
            width={widths[widths.length - 1]}
            height={height}
            className={className}
            style={style}
          />
        </Carried>
      </picture>
    </>
  );
}
