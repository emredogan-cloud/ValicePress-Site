/**
 * What is sold where, for /where-to-buy: read from the same records as the studio's pages
 * (`studio.json`), so a listing that goes live is on this page with the next build of the
 * data. No prices: they move, and the shop shows them.
 */
import { PLATFORM_NAME, STUDIO, type StudioLink, type StudioPlatform, type StudioProduct } from "./studio";
import { STUDIO_ROOMS, studioPage } from "./studio-rooms";

export interface SoldThing {
  product: StudioProduct;
  /** What it is, in a few words. */
  kind: string;
  /** Its listings of this sort only. */
  links: StudioLink[];
}

/** The products in the order of the studio's wall, each with its listings of one sort. */
function sold(sort: StudioLink["kind"], products: readonly StudioProduct[]): SoldThing[] {
  const order = STUDIO_ROOMS.flatMap((room) => room.shelves.flat());
  const place = (slug: string) => (order.includes(slug) ? order.indexOf(slug) : order.length);
  return products
    .map((product) => ({ product, kind: studioPage(product).kind, links: product.links.filter((link) => link.kind === sort) }))
    .filter((thing) => thing.links.length > 0)
    .sort((a, b) => place(a.product.slug) - place(b.product.slug));
}

/** Files for a printer of one's own. */
export const printFiles = (products: readonly StudioProduct[] = STUDIO.products) => sold("digital", products);
/** Things that come by post, printed when they are ordered. */
export const printedForYou = (products: readonly StudioProduct[] = STUDIO.products) => sold("printed", products);

/** How the files arrive from each shop. */
const ARRIVES: Record<StudioPlatform, string> = {
  etsy: "A large set comes as several ZIP files.",
  cults3d: "Every set is one ZIP file.",
  gumroad: "Every set is one ZIP file.",
  thangs: "Every part is a file of its own.",
};

export interface Shop {
  platform: StudioPlatform;
  name: string;
  /** Our own page there. */
  url: string;
  arrives: string;
  /** How many of the things it sells. */
  count: number;
}

export function shopsFor(things: readonly SoldThing[]): Shop[] {
  return STUDIO.shops.map(({ platform, url }) => ({
    platform,
    name: PLATFORM_NAME[platform],
    url,
    arrives: ARRIVES[platform],
    count: things.filter((thing) => thing.links.some((link) => link.platform === platform)).length,
  }));
}
