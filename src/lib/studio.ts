/**
 * Valice Studio — the brand's own 3D-printable designs, art and printed goods,
 * sold on Etsy, Cults3D and Gumroad. This module is the typed view of
 * `src/content/studio.json`, which `scripts/studio/build-studio-data.mjs`
 * writes from the studio's shop records: a product is in the file only when
 * its listings are recorded as live, and every link is the exact listing the
 * record names.
 *
 * WHAT THE DATA NEVER CARRIES
 *  - Prices or discounts. An opening sale runs on all three platforms and the
 *    prices move; a stale price on this site would be a false claim. The
 *    marketplace shows the price.
 *  - Ratings, reviews or sales numbers.
 *  - Any claim of physical testing. The files are slicer-verified; the
 *    pictures are renders and labelled mockups, never photographs of prints.
 */
import studio from "@/content/studio.json";

export type StudioPlatform = "etsy" | "cults3d" | "gumroad";
export type StudioGroup = "designs" | "art" | "printed";
/** What a picture is. Each kind is labelled on the page; none of them is a photograph. */
export type StudioImageKind = "render" | "ai-mockup" | "digital-mockup" | "artwork";

export interface StudioImage {
  kind: StudioImageKind;
  alt: string;
  /** 1600 px wide WebP. */
  src: string;
  /** 800 px wide WebP. */
  small: string;
  width: number;
  height: number;
}

/** The muted hover loop of a design: a few seconds of its turntable render. */
export interface StudioVideo {
  src: string;
  poster: string;
  width: number;
  height: number;
}

export interface StudioLink {
  platform: StudioPlatform;
  url: string;
  /** "digital": a download; "printed": a physical item made to order. */
  kind: "digital" | "printed";
  /** What the link sells when one product has several listings on a platform ("Poster", "Tote bag"). */
  label?: string;
  /** One line under the button ("Printed piece, made to order by Slant 3D"). */
  note?: string;
}

export interface StudioProduct {
  slug: string;
  code: string;
  group: StudioGroup;
  name: string;
  /** "Collection I", "Classic". */
  collection?: string;
  tagline: string;
  summary: string;
  /** What's in the download, from the listing text. */
  includes: string[];
  /** Use and care, from the listing text (water, food, pets, flame). */
  notes: string[];
  /** "Slicer-verified in PrusaSlicer 2.8 and Bambu Studio 2.9." */
  slicer?: string;
  /** The lantern set: LED candles only. */
  ledOnly?: boolean;
  images: StudioImage[];
  video?: StudioVideo;
  links: StudioLink[];
}

export interface StudioBundleLink {
  platform: StudioPlatform;
  url: string;
  /** The products this bundle holds on this platform (they can differ by platform). */
  productSlugs: string[];
}

export interface StudioBundle {
  slug: string;
  name: string;
  summary: string;
  links: StudioBundleLink[];
}

/**
 * An apparel design (to be sold through Amazon). The section is ready but
 * empty: it renders only when the data has entries.
 */
export interface StudioApparelDesign {
  slug: string;
  name: string;
  summary: string;
  image: StudioImage;
  links: { url: string; label: string }[];
}

export interface StudioCutout {
  slug: string;
  alt: string;
  src: string;
  width: number;
  height: number;
}

export interface StudioData {
  generatedBy: string;
  recordsCheckedOn: string;
  shops: { platform: StudioPlatform; url: string }[];
  hero: { cutouts: StudioCutout[] };
  og?: { src: string; width: number; height: number; alt: string };
  products: StudioProduct[];
  /** The formats of the printed goods ("Poster", "Tote bag", "Journal"), said once for the group. */
  printedFormats: { label: string; text: string }[];
  bundles: StudioBundle[];
  apparel: StudioApparelDesign[];
}

export const STUDIO = studio as unknown as StudioData;

export const PLATFORM_NAME: Record<StudioPlatform, string> = {
  etsy: "Etsy",
  cults3d: "Cults3D",
  gumroad: "Gumroad",
};

export const IMAGE_KIND_LABEL: Record<StudioImageKind, string> = {
  render: "Render",
  "ai-mockup": "AI-generated mockup",
  "digital-mockup": "Digital mockup",
  artwork: "Artwork preview",
};

/** The one sentence every 3D design is introduced with. */
export const STUDIO_CAD_LINE = "Designed with AI-assisted parametric CAD under our creative direction.";

export function studioProducts(group: StudioGroup, data: StudioData = STUDIO): StudioProduct[] {
  return data.products.filter((p) => p.group === group);
}

export function studioProduct(slug: string, data: StudioData = STUDIO): StudioProduct | undefined {
  return data.products.find((p) => p.slug === slug);
}

/** The button text for a listing link: "Etsy", "Poster on Etsy", "Printed piece on Etsy". */
export function studioLinkText(link: Pick<StudioLink, "platform" | "label" | "kind">, group?: StudioGroup): string {
  const platform = PLATFORM_NAME[link.platform];
  if (link.label) return `${link.label} on ${platform}`;
  if (link.kind === "printed" && group === "designs") return `Printed piece on ${platform}`;
  return platform;
}

/** The members every platform's version of a bundle shares, and what one platform adds. */
export function bundleMembers(bundle: StudioBundle): { shared: string[]; extra: { platform: StudioPlatform; slugs: string[] }[] } {
  const lists = bundle.links.map((l) => l.productSlugs);
  const shared = lists.length ? lists[0].filter((s) => lists.every((list) => list.includes(s))) : [];
  const extra = bundle.links
    .map((l) => ({ platform: l.platform, slugs: l.productSlugs.filter((s) => !shared.includes(s)) }))
    .filter((e) => e.slugs.length > 0);
  return { shared, extra };
}
