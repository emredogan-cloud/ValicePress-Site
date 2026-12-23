/**
 * studio-manifest.mjs — the editorial half of /studio: which records describe
 * which product, which pictures and which loop to show, and the few sentences
 * the listings do not already say in a form the page can use.
 *
 * What is NOT here: any link. Every listing URL is read from the shop records
 * by `build-studio-data.mjs` (see `links` — each entry says WHERE in the
 * records the link is written, never what it is). A product whose links are
 * not found there is left off the page.
 *
 * Every hand-written fact carries `evidence`: a phrase that must appear in the
 * named record, so a sentence cannot outlive the listing it summarises.
 *
 * Record names (resolved by build-studio-data.mjs, relative to the records root):
 *   log         .yukleme/YAYIN_KAYDI.txt                      publication log
 *   collection  tasarimlar/VP002_*\/ilan/KOLEKSIYON_ILAN_METINLERI.md
 *   classic     tasarimlar/VP002_*\/ilan/ILAN_METINLERI.md
 *   seo         .yukleme/seo/etsy_seo.json                    live English listing texts
 *   totes       .yukleme/metin/printify/VP011_tote_metinler.json
 *   toteCommon  .yukleme/metin/printify/VP011_tote_ortak.txt
 *   journal     .yukleme/metin/printify/VP011_defter_RoseWindow.json
 */

/** The marketplace links of a design, one for each shop that has it, read from the log lines that open with its code. */
function coded(code) {
  return [
    { platform: "etsy", coded: code },
    { platform: "cults3d", coded: code },
    { platform: "gumroad", coded: code },
    { platform: "thangs", coded: code },
  ];
}

const STEMS = {
  text: "Fresh stems go in a glass test tube (not included): printed PLA does not reliably hold water on its own. Dried or faux stems can go straight in.",
  evidence: "does not reliably hold water",
};
/** The same advice, as the later listings word it. */
const STEMS_TUBE = {
  text: "Fresh stems go in a glass test tube (not included): printed PLA is not guaranteed to hold water. Dried stems can go straight in.",
  evidence: "not guaranteed to hold water",
};
const VASE_SET_WATER = {
  text: "Printed PLA does not reliably hold water, so keep water in glass: test tubes, a glass cylinder or a small glass dish (not included). Dried or faux stems can go straight in.",
  evidence: "keep the water in glass",
};
const LED_ONLY = {
  text: "LED candles only. Never use real candles or any open flame: PLA softens with heat and can burn.",
  evidence: "LED CANDLES ONLY",
};
const CLAY = {
  text: "The cutters are clay tools: once used with polymer clay, do not use them for food.",
  evidence: "do not use them for food",
};
const DOUGH = {
  text: "The cutters and stamps are for brief contact with cool, firm dough. How a print behaves with food depends on your filament and printer; the print guide has tips, not a guarantee.",
  evidence: "FOOD CONTACT (tips, not a guarantee)",
};
const PETS = {
  text: "Food and water go in a stainless steel bowl, never directly on the print. The prints are not chew toys.",
  evidence: "The prints are not chew toys",
};
const LEAKS = {
  text: "Printed PLA is not guaranteed to be leak-free. Run the leak test in the print guide before the planter goes on wood or any delicate surface.",
  evidence: "not guaranteed to be leak-free",
};
/** The clay cutters from VP020 on word the food rule this way. */
const CLAY_CUTTERS = {
  text: "The cutters are clay tools: once used with polymer clay, do not use them for food.",
  evidence: "do not use the cutters for food",
};
/** The texture plates and stamps (VP019). */
const CLAY_PLATES = {
  text: "The plates and stamps are made for polymer clay and similar modeling compounds, not for food.",
  evidence: "Not for food use",
};
/** The suncatchers' panes: what a printed one does with light, in the listing's own words. */
const PANES = {
  text: "The panes glow softly when light comes from behind. Printed plastic scatters the light, so it does not throw a sharp colored picture on the wall the way real glass does.",
  evidence: "it does not throw a sharp colored picture on the wall the way real glass does",
};
const DRY_FLOWERS = {
  text: "The printed flowers are dry decor, sized to fit every Valice bud vase.",
  evidence: "FITS ALL VALICE BUD VASES (DRY DECOR)",
};

/** Listings VP003–VP023 were checked in both slicers. */
const BOTH_SLICERS = { text: "Slicer-verified in PrusaSlicer 2.8 and Bambu Studio 2.9.", evidence: "slicer-verified in PrusaSlicer 2.8 and Bambu Studio 2.9" };
/** Collection I and the Classic organizer were prepared in PrusaSlicer only. */
const PRUSA_ONLY = { text: "Slicer-verified in PrusaSlicer 2.8.", evidence: "PrusaSlicer 2.8" };

/**
 * A 3D design: hero render, AI lifestyle mockup, one detail render, and the
 * turntable loop rendered for its marketplace video.
 */
function design(code, slug, name, { hero = "etsy_01_kahraman_2000x1500.jpg", heroName = "hero", detail, detailAlt, scene = true, notes = [], loop = code, extra = {} }) {
  const images = [
    { name: heroName, file: `gorseller/${hero}`, kind: "render", alt: `${name}, 3D render` },
  ];
  if (scene) {
    images.push({ name: "scene", file: "gorseller/etsy_00_yasam_2000x1500.jpg", kind: "ai-mockup", alt: `${name} in a home setting, AI-generated mockup made from our render` });
  }
  if (detail) images.push({ name: "detail", file: `gorseller/${detail}`, kind: "render", alt: `${name}, ${detailAlt}, 3D render` });
  return {
    code,
    slug,
    name,
    group: "designs",
    text: { from: "seo", key: code },
    slicer: BOTH_SLICERS,
    notes,
    media: { folder: code, images, loop },
    links: coded(code),
    ...extra,
  };
}

export const PRODUCTS = [
  // No turntable video yet: `loop` follows with it.
  design("VP028", "cathedral-suncatchers", "Cathedral Suncatchers", { detail: "etsy_03_detay_2000x1500.jpg", detailAlt: "close-up of the rose window", notes: [PANES, STEMS_TUBE], loop: null }),
  design("VP018", "love-notes-reliquary", "Love Notes Reliquary", { detail: "etsy_04_parcalar_2000x1500.jpg", detailAlt: "the card stand, two note stands and six heart tags", notes: [STEMS_TUBE] }),
  design("VP016", "eternal-rose", "Eternal Rose", { detail: "etsy_04_parcalar_2000x1500.jpg", detailAlt: "the flower heads, stems and adapter", notes: [DRY_FLOWERS] }),
  design("VP017", "crown-ring-box", "Crown Ring Box", { detail: "etsy_04_parcalar_2000x1500.jpg", detailAlt: "the four pieces", notes: [STEMS_TUBE] }),
  design("VP014", "rose-window-hearts", "Rose Window Hearts", { detail: "etsy_04_kesiciler_2000x1500.jpg", detailAlt: "the twelve heart cutters", notes: [CLAY, STEMS_TUBE] }),
  design("VP023", "heirloom-lockets", "Heirloom Lockets", { detail: "etsy_04_kesiciler_2000x1500.jpg", detailAlt: "the twelve locket cutters", notes: [CLAY_CUTTERS, STEMS_TUBE] }),
  design("VP020", "spring-florals", "Spring Florals", { detail: "etsy_04_kesiciler_2000x1500.jpg", detailAlt: "the twelve flower cutters", notes: [CLAY_CUTTERS, STEMS_TUBE] }),
  design("VP019", "cathedral-clay-impressions", "Cathedral Clay Impressions", { detail: "etsy_02_12_desen_2000x1500.jpg", detailAlt: "the twelve texture plates", notes: [CLAY_PLATES, STEMS_TUBE] }),
  design("VP022", "gothic-wedding-collection", "Gothic Wedding Collection", { detail: "etsy_05_parcalar_2000x1500.jpg", detailAlt: "the card box, place card holders, table number arch and pen and ring stand" }),
  // VP021's main picture is "front": Cloudflare had stored a 404 for hero-800.webp in the seconds the release went live, and keeps it a day.
  design("VP021", "gothic-gallery-frames", "Gothic Gallery Frames", { heroName: "front", detail: "etsy_03_detay_2000x1500.jpg", detailAlt: "close-up of a gold-tipped crown", notes: [STEMS_TUBE] }),
  design("VP009", "crown-patisserie", "Crown Patisserie", { detail: "etsy_04_parcalar_2000x1500.jpg", detailAlt: "the tower, cutters and stamps", notes: [DOUGH, STEMS] }),
  design("VP013", "cathedral-light", "Cathedral Light", { detail: "etsy_03_detay_2000x1500.jpg", detailAlt: "close-up of the rose-window lantern", notes: [LED_ONLY, STEMS_TUBE], extra: { ledOnly: true } }),
  design("VP004", "crown-collection", "Crown Collection", { hero: "etsy_01_gilded_2000x1500.jpg", detail: "etsy_04_tac_detay_2000x1500.jpg", detailAlt: "close-up of a gold crown", notes: [VASE_SET_WATER] }),
  design("VP012", "crown-desk-system", "Crown Desk System", { detail: "etsy_04_detay_ray_2000x1500.jpg", detailAlt: "close-up of the dovetail rail", notes: [STEMS] }),
  design("VP003", "crown-reliquary", "Crown Reliquary", { detail: "etsy_05_detay_tac_2000x1500.jpg", detailAlt: "close-up of the crown", notes: [STEMS] }),
  // VP005's stand was redesigned on 20 December (bud vase tower, gold crown). Its lifestyle mockup and
  // turntable video still show the earlier stand, so the page uses the current renders only: no mockup,
  // no loop. The live listings carry the same older mockup and video — flagged for the studio.
  design("VP005", "crown-atelier", "Crown Atelier", {
    hero: "crown_etsy_01_goldcrown_2000x1500.jpg",
    detail: "crown_etsy_05_kesici_detay_2000x1500.jpg",
    detailAlt: "close-up of the cutters",
    scene: false,
    loop: null,
    notes: [CLAY, STEMS],
  }),
  design("VP015", "crown-easter", "Crown Easter", { detail: "etsy_04_parcalar_2000x1500.jpg", detailAlt: "the fifteen pieces", notes: [DOUGH, STEMS_TUBE] }),
  design("VP006", "fleur-reliquary", "Fleur Reliquary", { detail: "etsy_03_detay_2000x1500.jpg", detailAlt: "close-up of the jewelry stand", notes: [STEMS] }),
  design("VP007", "cathedral-pair", "The Cathedral Pair", { detail: "etsy_03_detay_2000x1500.jpg", detailAlt: "close-up of a bookend", notes: [STEMS] }),
  design("VP008", "spire-crest", "Spire Crest", { detail: "etsy_03_tac_detay_2000x1500.jpg", detailAlt: "close-up of the crown spires", notes: [LEAKS] }),
  design("VP010", "crown-pet-atelier", "Crown Pet Atelier", { detail: "etsy_04_iki_boy_set_2000x1500.jpg", detailAlt: "both bowl stand sizes with the wall valet", notes: [PETS, STEMS] }),

  // Collection I: the fluted organizers. Their texts live in the collection's own notes.
  {
    code: "VP002A",
    slug: "tidal-arch",
    name: "Tidal Arch",
    group: "designs",
    collection: "Collection I",
    tagline: { text: "A wave, an arch and three fluted cups in one supportless print.", evidence: "A wave, an arch and three fluted cups in one supportless print." },
    text: { from: "markdown", source: "collection", heading: "2A. Tidal Arch", filesPrefix: "FILES:" },
    slicer: PRUSA_ONLY,
    notes: [],
    media: {
      folder: "VP002",
      sub: "A_tidal_arch",
      images: [
        { name: "hero", file: "gorseller/etsy_01_kahraman_2000x1500.jpg", kind: "render", alt: "Tidal Arch fluted desk organizer, 3D render" },
        { name: "scene", file: "gorseller/etsy_00_yasam_2000x1500.jpg", kind: "ai-mockup", alt: "Tidal Arch on a desk, AI-generated mockup made from our render" },
        { name: "detail", file: "gorseller/etsy_02_detay_2000x1500.jpg", kind: "render", alt: "Tidal Arch, close-up of the wave and arch, 3D render" },
      ],
      loop: "VP002A",
    },
    links: [
      { platform: "cults3d", source: "collection", match: /^\| A · Tidal Arch \|[^\n]*?(https:\/\/cults3d\.com\/en\/3d-model\/[a-z0-9/-]+)/m },
      { platform: "gumroad", source: "collection", match: /^\s*- A \$[\d.]+: (https:\/\/valicestudio\.gumroad\.com\/l\/[a-z0-9-]+)/m },
      { platform: "etsy", source: "collection", match: /^\s*- A: (https:\/\/www\.etsy\.com\/listing\/\d+)/m, kind: "printed", note: "Printed piece, made to order by Slant 3D" },
      { platform: "thangs", coded: "VP002A" },
    ],
  },
  {
    code: "VP002B",
    slug: "ridge-line",
    name: "Ridge Line",
    group: "designs",
    collection: "Collection I",
    tagline: { text: "Faceted mountains rising around three fluted cups.", evidence: "Faceted mountains rising around three fluted cups." },
    text: { from: "markdown", source: "collection", heading: "2B. Ridge Line", filesPrefix: "FILES:" },
    slicer: PRUSA_ONLY,
    notes: [],
    media: {
      folder: "VP002",
      sub: "B_ridge_line",
      images: [
        { name: "hero", file: "gorseller/etsy_01_kahraman_2000x1500.jpg", kind: "render", alt: "Ridge Line fluted desk organizer, 3D render" },
        { name: "scene", file: "gorseller/etsy_00_yasam_2000x1500.jpg", kind: "ai-mockup", alt: "Ridge Line on a desk, AI-generated mockup made from our render" },
        { name: "detail", file: "gorseller/etsy_02_detay_2000x1500.jpg", kind: "render", alt: "Ridge Line, close-up of the faceted mountains, 3D render" },
      ],
      loop: "VP002B",
    },
    links: [
      { platform: "cults3d", source: "collection", match: /^\| B · Ridge Line \|[^\n]*?(https:\/\/cults3d\.com\/en\/3d-model\/[a-z0-9/-]+)/m },
      { platform: "gumroad", source: "collection", match: /^\s*- B \$[\d.]+: (https:\/\/valicestudio\.gumroad\.com\/l\/[a-z0-9-]+)/m },
      { platform: "etsy", source: "collection", match: /^\s*- B: (https:\/\/www\.etsy\.com\/listing\/\d+)/m, kind: "printed", note: "Printed piece, made to order by Slant 3D" },
      { platform: "thangs", coded: "VP002B" },
    ],
  },
  {
    code: "VP002",
    slug: "fluted-desk-organizer",
    name: "Fluted Desk Organizer",
    group: "designs",
    collection: "Classic",
    tagline: { text: "Three fluted cups at three heights, fused into one piece.", evidence: "Three fluted cups at three heights, fused into one piece." },
    text: { from: "markdown", source: "classic", heading: "2. Cults3D: STL" },
    // The Classic listing names its files in a list rather than a FILES line.
    includes: [
      { text: "STL and 3MF files.", evidence: "STL ve 3MF" },
      { text: "Print notes (README) and the license.", evidence: "LICENSE.txt" },
    ],
    slicer: PRUSA_ONLY,
    notes: [],
    media: {
      folder: "VP002",
      images: [
        { name: "hero", file: "gorseller/etsy_01_kahraman_2000x1500.jpg", kind: "render", alt: "Fluted Desk Organizer, 3D render" },
        { name: "scene", file: "gorseller/etsy_00_yasam_2000x1500.jpg", kind: "ai-mockup", alt: "Fluted Desk Organizer on a desk, AI-generated mockup made from our render" },
        { name: "detail", file: "gorseller/etsy_04_detay_2000x1500.jpg", kind: "render", alt: "Fluted Desk Organizer, close-up of the fluting, 3D render" },
      ],
      loop: "VP002",
    },
    links: [
      { platform: "cults3d", source: "collection", match: /^\| Classic \|[^\n]*?(https:\/\/cults3d\.com\/en\/3d-model\/[a-z0-9/-]+)/m },
      { platform: "gumroad", source: "collection", match: /^\s*- Classic [^:\n]*: (https:\/\/valicestudio\.gumroad\.com\/l\/[a-z0-9-]+)/m },
      { platform: "thangs", coded: "VP002" },
    ],
  },

  // 2D art: the printable set.
  {
    code: "VP011",
    slug: "cathedral-botanicals",
    name: "Cathedral Botanicals",
    group: "art",
    text: { from: "seo", key: "VP011" },
    notes: [
      {
        text: "The artwork was created with an AI image generator under our creative direction, then cleaned up and vectorized by Valice Studio.",
        evidence: "The artwork was created with an AI image generator under our creative direction, then cleaned up and vectorized by Valice Studio.",
        source: "toteCommon",
      },
    ],
    media: {
      folder: "VP011",
      images: [
        { name: "hero", file: "gorseller/etsy_01_set_2000x1500.jpg", kind: "artwork", alt: "The four Cathedral Botanicals prints side by side: Lily Arch, Rose Window, Cathedral Library and Crown Vase" },
        { name: "scene", file: "gorseller/etsy_00_yasam_2000x1500.jpg", kind: "ai-mockup", alt: "The four prints framed on a wall, a room mockup: AI-generated room with our print files placed in it" },
        { name: "detail", file: "gorseller/etsy_03_RoseWindow_2000x1500.jpg", kind: "artwork", alt: "Rose Window print: a terracotta peony in front of a sage rose window" },
      ],
      loop: null,
    },
    links: [
      { platform: "etsy", coded: "VP011" },
      { platform: "gumroad", coded: "VP011" },
    ],
  },

  // Printed goods on Etsy, printed to order by Printify — grouped by artwork.
  ...[
    ["lily-arch", "Lily Arch", "01_LilyArch", "LilyArch"],
    ["rose-window", "Rose Window", "02_RoseWindow", "RoseWindow"],
    ["cathedral-library", "Cathedral Library", "03_CathedralLibrary", "CathedralLibrary"],
    ["crown-vase", "Crown Vase", "04_CrownVase", "CrownVase"],
  ].map(([slug, name, toteKey, file]) => ({
    code: `VP011-${file}`,
    slug,
    name,
    group: "printed",
    text: { from: "tote", key: toteKey },
    notes: [],
    media: {
      folder: "pod",
      images: [
        { name: "hero", file: `poster_${file}/00.jpg`, kind: "digital-mockup", square: true, alt: `${name} matte poster, digital mockup` },
        { name: "scene", file: `tote_00_yasam_${toteKey}_2000x1500.jpg`, kind: "ai-mockup", tote: true, alt: `${name} tote bag in a room, AI-generated mockup with our print file placed on the bag` },
        { name: "tote", file: `canta_${file}/01.jpg`, kind: "digital-mockup", square: true, alt: `${name} tote bag, digital mockup` },
      ],
      loop: null,
    },
    links: [
      { platform: "etsy", listed: { section: "Printify fiziksel poster", name }, kind: "printed", label: "Poster" },
      { platform: "etsy", listed: { section: "VP011 bez çantalar", name }, kind: "printed", label: "Tote bag" },
      ...(slug === "rose-window"
        ? [{ platform: "etsy", match: /Printify defteri[\s\S]*?Etsy ilanı: (https:\/\/www\.etsy\.com\/listing\/\d+)/, kind: "printed", label: "Journal" }]
        : []),
    ],
  })),
  {
    code: "MUG",
    slug: "monogram-mug",
    name: "VALICE Monogram Mug",
    group: "printed",
    tagline: { text: "The VALICE Studio monogram on a mug.", evidence: "VALICE kupa" },
    summary: { text: "Our monogram, printed to order by our print partner, Printify.", evidence: "Printify" },
    notes: [],
    media: {
      folder: "pod",
      images: [
        { name: "hero", file: "kupa_Monogram/00.jpg", kind: "digital-mockup", square: true, alt: "VALICE Monogram Mug, front, digital mockup" },
        { name: "side", file: "kupa_Monogram/01.jpg", kind: "digital-mockup", square: true, alt: "VALICE Monogram Mug, handle side, digital mockup" },
      ],
      loop: null,
    },
    links: [{ platform: "etsy", match: /VALICE kupa \(Etsy (\d{8,12})\)/, kind: "printed", label: "Mug" }],
  },
];

/**
 * Formats of the printed goods, said once for the whole group. Each phrase is
 * checked against the Printify texts in the records.
 */
export const PRINTED_FORMATS = [
  { label: "Poster", text: "Matte poster in five sizes, from 11 × 14 in to 24 × 36 in.", evidence: "5 boy 11x14", source: "log" },
  { label: "Tote bag", text: "Printed on both sides, in 13, 16 or 18 in, with black or beige handles.", evidence: "Handles in black or beige", source: "toteCommon" },
  { label: "Journal", text: "Hardcover, about 5.7 × 8.1 in, with 150 lined pages.", evidence: "150 lined pages", source: "journal" },
];

/**
 * Bundles. Membership is declared here and CHECKED against the record entry
 * that holds each bundle link (a code list, a name list or a count).
 */
export const BUNDLES = [
  {
    slug: "cathedral-collection",
    name: "Cathedral Collection",
    summary: "Vases, a jewelry stand, bookends and planters in one Gothic language.",
    links: [
      { platform: "gumroad", match: /^Gumroad paket 'VALICE Cathedral Collection': (https:\/\/valicestudio\.gumroad\.com\/l\/[a-z0-9-]+)/m, members: ["VP004", "VP006", "VP007", "VP008"] },
      { platform: "cults3d", match: /^Cults paket 'VALICE Cathedral Collection': (https:\/\/cults3d\.com\/en\/bundles\/[a-z0-9-]+)/m, members: ["VP004", "VP006", "VP007", "VP008"] },
    ],
  },
  {
    slug: "gothic-valentine-collection",
    name: "Gothic Valentine Collection",
    summary: "A ring box, a bouquet, heart clay cutters and a jewelry stand.",
    links: [
      { platform: "gumroad", match: /^\s*1\. Valentine\b[^\n]*?(https:\/\/valicestudio\.gumroad\.com\/l\/[a-z0-9-]+)/m, members: ["VP017", "VP016", "VP014", "VP006"] },
      { platform: "cults3d", match: /^\s*VALICE Gothic Valentine Collection\s+(https:\/\/cults3d\.com\/en\/bundles\/[a-z0-9-]+)/m, members: ["VP017", "VP016", "VP014", "VP006"] },
    ],
  },
  {
    slug: "bakery-clay-studio",
    name: "Bakery & Clay Studio",
    summary: "Cookie cutters, stamps and clay cutters, each with a display piece.",
    links: [
      { platform: "gumroad", match: /^\s*3\. Bakery & Clay\b[^\n]*?(https:\/\/valicestudio\.gumroad\.com\/l\/[a-z0-9-]+)/m, members: ["VP009", "VP015", "VP005", "VP014"] },
      { platform: "cults3d", match: /^\s*VALICE Gothic Bakery & Clay Studio\s+(https:\/\/cults3d\.com\/en\/bundles\/[a-z0-9-]+)/m, members: ["VP009", "VP015", "VP005", "VP014"] },
    ],
  },
  {
    slug: "desk-and-light",
    name: "Desk & Light",
    summary: "A modular desk system, a charging stand, LED lanterns and bookends.",
    links: [
      { platform: "gumroad", match: /^\s*4\. Desk & Light\b[^\n]*?(https:\/\/valicestudio\.gumroad\.com\/l\/[a-z0-9-]+)/m, members: ["VP012", "VP003", "VP013", "VP007"] },
      { platform: "cults3d", match: /^\s*VALICE Gothic Desk & Light\s+(https:\/\/cults3d\.com\/en\/bundles\/[a-z0-9-]+)/m, members: ["VP012", "VP003", "VP013", "VP007"] },
    ],
  },
  {
    slug: "cathedral-home",
    name: "Cathedral Home",
    summary: "The Crown Collection vases, the Spire Crest planters and the four Cathedral Botanicals prints.",
    links: [
      { platform: "gumroad", match: /Gumroad 5\. paket "VALICE Cathedral Home" yayında[\s\S]*?(https:\/\/valicestudio\.gumroad\.com\/l\/[a-z0-9-]+)/, members: ["VP004", "VP008", "VP011"] },
    ],
  },
  {
    slug: "collection-i-bundle",
    name: "Collection I Bundle",
    summary: "Both Collection I organizers: Tidal Arch and Ridge Line.",
    links: [
      { platform: "gumroad", source: "collection", match: /^\s*- Paket [^:\n]*Gumroad Bundle, A\+B\): (https:\/\/valicestudio\.gumroad\.com\/l\/[a-z0-9-]+)/m, members: ["VP002A", "VP002B"] },
      { platform: "cults3d", source: "collection", match: /^\| Collection I [^|]*\|[^\n]*?(https:\/\/cults3d\.com\/en\/bundles\/[a-z0-9-]+)/m, members: ["VP002A", "VP002B"] },
    ],
  },
  {
    slug: "complete-collection",
    name: "Complete Collection",
    summary: "Every Valice Studio 3D design in one download.",
    links: [
      {
        platform: "gumroad",
        match: /^\s*2\. Complete\b[^\n]*?(https:\/\/valicestudio\.gumroad\.com\/l\/[a-z0-9-]+)/m,
        members: ["VP003", "VP004", "VP005", "VP006", "VP007", "VP008", "VP009", "VP010", "VP012", "VP013", "VP014", "VP015", "VP016", "VP017"],
      },
      {
        platform: "cults3d",
        match: /^\s*VALICE Complete Collection\s+(https:\/\/cults3d\.com\/en\/bundles\/[a-z0-9-]+)/m,
        members: ["VP003", "VP004", "VP005", "VP006", "VP007", "VP008", "VP009", "VP010", "VP012", "VP013", "VP014", "VP015", "VP016", "VP017", "VP002A", "VP002B"],
      },
    ],
  },
];

/**
 * Apparel: the t-shirt designs of the Amazon Merch collection (Gothic Forms,
 * Vol. 1). Their words and pictures come from the collection's own web package
 * (Amazon-Merch-on-Demand/gothic-forms-vol1/site-export/merch.json). None is on
 * Amazon yet: the section says so, and a design carries no link, price or ASIN.
 */
export const APPAREL = {
  status: "design — not yet on Amazon",
  collections: {
    "gothic-forms": "Gothic Forms",
    seasonal: "Seasonal",
    cat: "For cat people",
    teacher: "For teachers",
  },
  seasons: {
    valentines: "Valentine's Day",
    pride: "Pride",
    halloween: "Halloween",
  },
};
