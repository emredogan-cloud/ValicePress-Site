/**
 * The studio's rooms, and what each product's own page is called.
 *
 * `/studio` is one long wall with a few rooms, each with a shelf or two; every product
 * has a page of its own at `/studio/<slug>`. The products themselves (texts, listings,
 * pictures) stay in `studio.json`; this is only how they are arranged and announced.
 */
import { STUDIO, type StudioProduct } from "./studio";

export interface StudioRoom {
  key: string;
  heading: string;
  text: string;
  /**
   * What stands on each shelf, left to right. On a wide window a shelf is about 900 mm
   * long and the first one of a room gives 200 mm to the heading; `studio-rooms.test.ts`
   * measures them.
   */
  shelves: readonly (readonly string[])[];
  /** Names under which links may still ask for this place: the sections of the page before the rooms. */
  formerly?: readonly string[];
}

export const STUDIO_ROOMS: readonly StudioRoom[] = [
  {
    key: "gifts",
    formerly: ["designs"],
    heading: "Gifts and weddings",
    text: "For a ring, a love note, a card box by the door.",
    shelves: [
      ["love-notes-reliquary", "crown-ring-box"],
      ["fleur-reliquary", "gothic-wedding-collection"],
    ],
  },
  {
    key: "flowers",
    heading: "Flowers and frames",
    text: "Fresh stems stand in a glass tube inside the print. The red ones are printed too, and need no water.",
    shelves: [
      ["crown-collection", "eternal-rose"],
      ["spire-crest", "gothic-gallery-frames"],
    ],
  },
  {
    key: "desk",
    heading: "Desk and bookshelf",
    text: "Pens, phone and books, each with a place of its own.",
    shelves: [
      ["crown-desk-system", "crown-reliquary", "monogram-mug"],
      ["cathedral-pair", "tidal-arch", "ridge-line", "fluted-desk-organizer"],
    ],
  },
  {
    key: "clay",
    heading: "Clay and jewelry making",
    text: "Cutters, stamps and texture plates for polymer clay, on stands they can live on.",
    shelves: [
      ["rose-window-hearts", "spring-florals"],
      ["heirloom-lockets", "crown-atelier", "cathedral-clay-impressions"],
    ],
  },
  {
    key: "table",
    heading: "Kitchen, Easter and pets",
    text: "A tower for the cookie cutters, a place for six eggs, a bowl at the right height.",
    shelves: [["crown-patisserie", "crown-easter", "crown-pet-atelier"]],
  },
  {
    key: "walls",
    formerly: ["art", "printed"],
    heading: "Light and prints",
    text: "Panels for a sunny window, a lantern for LED candles, and four botanical prints: as files, or printed for you. The posters hang here at 11 × 14 inches, their smallest size.",
    shelves: [
      ["rose-window", "cathedral-botanicals"],
      ["cathedral-suncatchers", "cathedral-light"],
      ["lily-arch", "cathedral-library", "crown-vase"],
    ],
  },
];

interface Announced {
  /** What it is, in a few words: under its name on the shelf. */
  kind: string;
  /** The page's title in a search result: up to 47 characters keep " · Valice Press". */
  title: string;
  description: string;
  /** Behind the picture of a product that has no layers to count: a number and a word. */
  letters?: readonly [string, string];
}

const PAGES: Record<string, Announced> = {
  "love-notes-reliquary": {
    kind: "Card stand, two note stands, six heart tags",
    title: "Love Notes Reliquary: Gothic card stand STL",
    description: "A Gothic card stand with a gold crown and a bud vase, two note stands and six heart gift tags: STL and color-ready 3MF files for your 3D printer.",
  },
  "crown-ring-box": {
    kind: "Ring box and trinket tray",
    title: "Crown Ring Box: Gothic ring box STL",
    description: "A ring box with a cathedral dome lid and a trinket tray with a bud vase, for a proposal or a wedding table: STL and color-ready 3MF files to print.",
  },
  "gothic-wedding-collection": {
    kind: "Card box, table number, place cards, pen stand",
    title: "Gothic Wedding Collection: card box STL files",
    description: "A Gothic wedding card box with a gold crown, a table number arch, place card holders and a pen and ring stand, as STL and 3MF files for your 3D printer.",
  },
  "fleur-reliquary": {
    kind: "Jewelry stand and vanity tray",
    title: "Fleur Reliquary: Gothic jewelry stand STL",
    description: "A Gothic jewelry stand for earrings, necklaces and rings, with a bud vase and a matching vanity tray: STL and color-ready 3MF files for your 3D printer.",
  },
  "crown-collection": {
    kind: "Four vases and a footed bowl",
    title: "Crown Collection: Gothic vases, STL files",
    description: "Four Gothic vases from 90 to 210 mm and a footed bowl, made to stand together: STL and color-ready 3MF files. Turn one and pull it apart, layer by layer.",
  },
  "spire-crest": {
    kind: "Self-watering planter, succulent pot",
    title: "Spire Crest: self-watering planter STL",
    description: "A self-watering planter with a float that shows the water level, a succulent pot and a saucer, in the Gothic Crown style: STL and 3MF files to print.",
  },
  "eternal-rose": {
    kind: "Five flowers that never wilt",
    title: "Eternal Rose: 3D printable flowers, STL files",
    description: "Five faceted flowers with stems for bud vases: a full rose, a rosebud, a tulip, a lily and a fleur-de-lis, as STL and color-ready 3MF files to print.",
  },
  "cathedral-light": {
    kind: "Lantern, taper and tea-light holders, LED only",
    title: "Cathedral Light: Gothic LED lantern STL",
    description: "A rose-window lantern on a base with a bud vase, taper holders and tea-light cages, for LED candles only: STL and color-ready 3MF files to print.",
  },
  "cathedral-suncatchers": {
    kind: "Five window panels and a windowsill stand",
    title: "Cathedral Suncatchers: stained glass style STL",
    description: "A rose window, a moth, a cat, a rose and a mushroom in black lead lines and translucent panes, with a windowsill stand: STL and color-ready 3MF files.",
  },
  "gothic-gallery-frames": {
    kind: "Three photo frames and a bud vase",
    title: "Gothic Gallery Frames: arch photo frames STL",
    description: "Lancet arch photo frames for 4 × 6, 5 × 7 and 5 × 5 in prints, for the wall or the table, with a bud vase: STL and color-ready 3MF files to print.",
  },
  "crown-desk-system": {
    kind: "Five desk pieces on one rail",
    title: "Crown Desk System: modular desk organizer STL",
    description: "Pen cup, clip cup, phone and card stand, tray and bud vase that slide together on a dovetail rail: STL and color-ready 3MF files for your 3D printer.",
  },
  "cathedral-pair": {
    kind: "Bookends and a page holder",
    title: "The Cathedral Pair: Gothic bookends STL",
    description: "Gothic bookends, one with a bud vase, and a thumb page holder for one-handed reading: STL and color-ready 3MF files for a dark academia shelf.",
  },
  "crown-reliquary": {
    kind: "Charging stand with a bud vase",
    title: "Crown Reliquary: phone charging stand STL",
    description: "A Gothic phone stand with a tunnel for the charging cable and a bud vase for one fresh stem: STL and color-ready 3MF files for your 3D printer.",
  },
  "tidal-arch": {
    kind: "Desk organizer, a wave over three cups",
    title: "Tidal Arch: fluted desk organizer STL",
    description: "A wave, an arch and three fluted cups in one print without supports, 155 mm wide. As STL and 3MF files, or printed to order through our Etsy shop.",
  },
  "ridge-line": {
    kind: "Desk organizer, mountains around three cups",
    title: "Ridge Line: mountain desk organizer STL",
    description: "Faceted mountains around three fluted cups in one print without supports, 161 mm wide. As STL and 3MF files, or printed to order through our Etsy shop.",
  },
  "fluted-desk-organizer": {
    kind: "Desk organizer, three plain cups",
    title: "Fluted Desk Organizer: three cups, STL and 3MF",
    description: "Three fluted cups at three heights, fused into one piece that prints without supports, 136 mm wide: STL and 3MF files for your 3D printer.",
  },
  "crown-atelier": {
    kind: "Twelve earring cutters on a stand",
    title: "Crown Atelier: clay cutters and stand STL",
    description: "Twelve polymer clay earring cutters and the Gothic stand they live on, each in a niche of its own: STL and 3MF files for your 3D printer.",
  },
  "rose-window-hearts": {
    kind: "Twelve heart cutters on a stand",
    title: "Rose Window Hearts: heart clay cutters STL",
    description: "Six Gothic heart cutters in two sizes for polymer clay earrings, with a cathedral stand to hang them on: STL and 3MF files for your 3D printer.",
  },
  "spring-florals": {
    kind: "Twelve flower cutters on a stand",
    title: "Spring Florals: flower clay cutters STL",
    description: "Six flower cutters in two sizes for polymer clay earrings, tulip to bluebell, on a Gothic conservatory stand: STL and 3MF files for your 3D printer.",
  },
  "heirloom-lockets": {
    kind: "Twelve locket cutters on a stand",
    title: "Heirloom Lockets: clay earring cutters STL",
    description: "Six locket shapes in two sizes for polymer clay earrings, from a crowned heart to a peony cameo, with a jewelry-box stand: STL and 3MF files to print.",
  },
  "cathedral-clay-impressions": {
    kind: "Twelve texture plates, six stamps, a rack",
    title: "Cathedral Clay Impressions: texture plates STL",
    description: "Twelve Gothic texture plates, six stamps and a crowned handle for polymer clay, upright in a cathedral rack: STL and 3MF files for your 3D printer.",
  },
  "crown-patisserie": {
    kind: "Cookie cutters and stamps with a tower",
    title: "Crown Patisserie: cookie cutters and stamps STL",
    description: "Six Gothic cookie cutters with matching stamps, and a display tower that can stay out on the counter: STL and 3MF files for your 3D printer.",
  },
  "crown-easter": {
    kind: "Egg display, six cutters, six stamps",
    title: "Crown Easter: egg display and cutters STL",
    description: "An egg display for six eggs with a bud vase in the middle, and six Easter cookie cutters with stamps: STL and 3MF files for your 3D printer.",
  },
  "crown-pet-atelier": {
    kind: "Raised bowl stands and a wall valet",
    title: "Crown Pet Atelier: raised bowl stand STL",
    description: "A raised stand for stainless bowls in two sizes, and a wall valet for leashes and keys, in Gothic arches: STL and color-ready 3MF files to print.",
  },
  "cathedral-botanicals": {
    kind: "Four art prints, as files",
    title: "Cathedral Botanicals: printable Gothic wall art",
    description: "Four printable Gothic botanical prints that hang together as one wall: a lily arch, a rose window, a library and a crowned vase, in five ratios.",
    letters: ["4", "prints"],
  },
  "lily-arch": {
    kind: "Poster and tote bag",
    title: "Lily Arch: Gothic botanical poster and tote",
    description: "A white lily inside a pointed lancet arch, as a matte poster or a tote bag, printed to order and sold through our Etsy shop.",
    letters: ["5", "sizes"],
  },
  "rose-window": {
    kind: "Poster, tote bag and journal",
    title: "Rose Window: botanical poster, tote, journal",
    description: "A terracotta peony in front of a sage rose window, as a matte poster, a tote bag or a journal, printed to order and sold through our Etsy shop.",
    letters: ["5", "sizes"],
  },
  "cathedral-library": {
    kind: "Poster and tote bag",
    title: "Cathedral Library: Gothic poster and tote bag",
    description: "A window seat under a tall tracery window, as a matte poster or a tote bag, printed to order and sold through our Etsy shop.",
    letters: ["5", "sizes"],
  },
  "crown-vase": {
    kind: "Poster and tote bag",
    title: "Crown Vase: botanical poster and tote bag",
    description: "A tall fluted vase with a gold crown rim, as a matte poster or a tote bag, printed to order and sold through our Etsy shop.",
    letters: ["5", "sizes"],
  },
  "monogram-mug": {
    kind: "Ceramic mug",
    title: "The VALICE monogram mug",
    description: "The monogram of Valice Studio on a mug, printed to order and sold through our Etsy shop.",
  },
};

/** The page of a product, by its slug. */
export const studioPath = (slug: string) => `/studio/${slug}`;

export function studioPage(product: Pick<StudioProduct, "slug" | "name" | "tagline">): Announced {
  // A product that is new in the data and not announced here yet still gets a decent page.
  return PAGES[product.slug] ?? { kind: "New from the studio", title: product.name, description: product.tagline };
}

export function studioRoomOf(slug: string): StudioRoom | undefined {
  return STUDIO_ROOMS.find((room) => room.shelves.some((shelf) => shelf.includes(slug)));
}

/** Products that have no shelf yet: they get one at the end of the wall, so none is ever missing. */
export function studioUnplaced(products: readonly StudioProduct[] = STUDIO.products): string[] {
  return products.map((p) => p.slug).filter((slug) => !studioRoomOf(slug));
}
