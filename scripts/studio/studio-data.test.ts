/**
 * The /studio data builder, against small fixtures written like the studio's
 * own records (the records themselves live on the studio's machine, not in
 * this repository or in CI).
 *
 * What must hold: a product is listed only when its listings are FOUND in the
 * records; every link is a well-formed listing URL of its platform; a
 * bundle's contents agree with what its record says; and the copy can never
 * carry a price, a physical-test or safety claim, or an e-mail address.
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";

import { describe, expect, it } from "vitest";

import { buildStudioData } from "./studio-build.mjs";
import * as realManifest from "./studio-manifest.mjs";
import {
  URL_FORMAT,
  findCodedLink,
  findListedLink,
  findMatchedLink,
  firstSentence,
  includesFromSection,
  membershipNear,
  normalizeListingUrl,
  parseListingText,
  validateStudioData,
  webpSize,
} from "./studio-records.mjs";

const LOG = [
  "VP004 Etsy dijital: https://www.etsy.com/listing/4644505839 (20 Ara ~04:33, $7.90, 5 ZIP)",
  "VP004 Cults3D: https://cults3d.com/en/3d-model/home/crown-collection-5-gothic-arch-vases (20 Ara ~04:54)",
  "Cults paket 'VALICE Cathedral Collection': https://cults3d.com/en/bundles/valice-cathedral-collection (20 Ara, VP004+VP006, aktif)",
  "VP004 Gumroad: https://valicestudio.gumroad.com/l/crown-collection (20 Ara ~05:25)",
  "[2026-12-21 05:24] VP006 Gumroad: https://valicestudio.gumroad.com/l/fleur-reliquary (swbux)",
  "[2026-12-20 21:34] Etsy VP006 (4644507635) B geçişi: video yayında",
  "VP011 Printify fiziksel poster (Etsy, Matte Vertical Posters, 5 boy 11x14 / 24x36):",
  "  Lily Arch: https://www.etsy.com/listing/4644562765 (20 Ara ~06:50)",
  "  Rose Window: https://www.etsy.com/listing/4644564965 (20 Ara ~06:55)",
  "  Etsy formunda sonradan düzeltildi",
  "VALICE kupa (Etsy 4644183102): form düzeltmesi",
  "[2026-12-20 ~07:15] VP011 bez çantalar (Printify → Etsy), Tote Bag",
  "  Lily Arch          https://www.etsy.com/listing/4644576069",
  "  Rose Window        https://www.etsy.com/listing/4644570488",
  "[2026-12-22 05:27] Gumroad 5. paket \"VALICE Cathedral Home\" yayında",
  "  3 ürün: Crown Collection, Fleur Reliquary, Cathedral Botanicals · 5 kapak",
  "  https://valicestudio.gumroad.com/l/cathedral-home  (bundle x)",
  "[2026-12-21 17:21] Gumroad: 2 paket yayında, her biri 4 ürün:",
  "  1. Gothic Valentine  https://valicestudio.gumroad.com/l/gothic-valentine",
  "  2. Desk and Light  https://valicestudio.gumroad.com/l/desk-and-light",
].join("\n");

const LISTING = [
  "A Gothic vase set for a mantel. Instant download: STL files and a print guide.",
  "",
  "Crown Collection is a set of five sculptural pieces.",
  "",
  "WHAT YOU GET (single 5.64 MB ZIP download)",
  "• 5 STL files.",
  "• 30 ready-to-print 3MF projects, with the settings built in:",
  "◦ each piece in Ivory and GoldCrown;",
  "• A one-page print guide (PDF), a README and the license, all in one 79.5 MB ZIP.",
  "• On Etsy the set comes as five downloads, one ZIP per piece.",
  "",
  "WATER AND FRESH FLOWERS",
  "• 3D printed PLA does not reliably hold water, so keep the water in glass.",
].join("\n");

describe("normalizeListingUrl", () => {
  it("gives every platform its one canonical shape", () => {
    expect(normalizeListingUrl("etsy", "4644183102")).toBe("https://www.etsy.com/listing/4644183102");
    expect(normalizeListingUrl("etsy", "see https://www.etsy.com/listing/4644505839?ref=x")).toBe("https://www.etsy.com/listing/4644505839");
    expect(normalizeListingUrl("gumroad", "https://valicestudio.gumroad.com/l/crown-collection (20 Ara)")).toBe(
      "https://valicestudio.gumroad.com/l/crown-collection",
    );
    expect(normalizeListingUrl("cults3d", "https://example.com/x")).toBeNull();
  });
});

describe("finding listings in the publication log", () => {
  it("reads a line that opens with the product code and names the platform", () => {
    expect(findCodedLink(LOG, "VP004", "etsy")?.url).toBe("https://www.etsy.com/listing/4644505839");
    expect(findCodedLink(LOG, "VP004", "cults3d")?.url).toBe("https://cults3d.com/en/3d-model/home/crown-collection-5-gothic-arch-vases");
    expect(findCodedLink(LOG, "VP006", "gumroad")?.url, "a [time] prefix is allowed").toBe("https://valicestudio.gumroad.com/l/fleur-reliquary");
  });

  it("does not take a later mention of a product for its listing", () => {
    expect(findCodedLink(LOG, "VP006", "etsy"), "'Etsy VP006 (4644507635) …' is a note, not a listing line").toBeNull();
    expect(findCodedLink(LOG, "VP099", "etsy")).toBeNull();
  });

  it("refuses records that name two different listings for one product and platform", () => {
    const conflicting = `${LOG}\nVP004 Etsy dijital: https://www.etsy.com/listing/9999999999 (yeniden)`;
    expect(() => findCodedLink(conflicting, "VP004", "etsy")).toThrow(/2 different listings/);
  });

  it("reads an indented list under its heading, by exact name", () => {
    const section = "Printify fiziksel poster";
    expect(findListedLink(LOG, { section, name: "Rose Window" }, "etsy")?.url).toBe("https://www.etsy.com/listing/4644564965");
    expect(findListedLink(LOG, { section: "bez çantalar", name: "Rose Window" }, "etsy")?.url, "name, spaces, link").toBe(
      "https://www.etsy.com/listing/4644570488",
    );
    expect(findListedLink(LOG, { section, name: "Lily" }, "etsy"), "a prefix of a name is not the name").toBeNull();
    expect(findListedLink(LOG, { section, name: "Crown Vase" }, "etsy"), "the list ends at the first unindented line").toBeNull();
  });

  it("reads one-off records by pattern, including a bare Etsy listing id", () => {
    expect(findMatchedLink(LOG, /VALICE kupa \(Etsy (\d{8,12})\)/, "etsy")?.url).toBe("https://www.etsy.com/listing/4644183102");
  });
});

describe("bundle contents as the records state them", () => {
  it("reads a code list on the bundle's own line", () => {
    const line = findMatchedLink(LOG, /^Cults paket[^\n]*?(https:\/\/cults3d\.com\/en\/bundles\/[a-z0-9-]+)/m, "cults3d")!.line;
    expect(membershipNear(LOG, line, "cults3d")).toEqual({ codes: ["VP004", "VP006"] });
  });

  it("reads a name list from the block around a link that has none on its line", () => {
    const found = findMatchedLink(LOG, /Cathedral Home" yayında[\s\S]*?(https:\/\/valicestudio\.gumroad\.com\/l\/[a-z0-9-]+)/, "gumroad")!;
    expect(found.url).toBe("https://valicestudio.gumroad.com/l/cathedral-home");
    expect(membershipNear(LOG, found.line, "gumroad")).toEqual({
      count: 3,
      names: ["Crown Collection", "Fleur Reliquary", "Cathedral Botanicals"],
    });
  });

  it("never reads one bundle's contents for another's: a block with two links states nothing", () => {
    const found = findMatchedLink(LOG, /(https:\/\/valicestudio\.gumroad\.com\/l\/gothic-valentine)/, "gumroad")!;
    expect(membershipNear(LOG, found.line, "gumroad")).toBeNull();
  });
});

describe("listing text", () => {
  it("splits the hook, the introduction and the upper-case sections", () => {
    const parsed = parseListingText(LISTING);
    expect(firstSentence(parsed.hook)).toBe("A Gothic vase set for a mantel.");
    expect(parsed.intro).toBe("Crown Collection is a set of five sculptural pieces.");
    expect([...parsed.sections.keys()]).toEqual(["WHAT YOU GET", "WATER AND FRESH FLOWERS"]);
  });

  it("keeps what is in the download and drops what goes stale or belongs to one marketplace", () => {
    const includes = includesFromSection(parseListingText(LISTING).sections.get("WHAT YOU GET"));
    expect(includes).toEqual([
      "5 STL files.",
      "30 ready-to-print 3MF projects.",
      "A one-page print guide (PDF), a README and the license.",
    ]);
  });
});

interface FixtureProduct {
  code: string;
  slug: string;
  name: string;
  group: string;
  text: { from: string; key: string };
  slicer?: { text: string; evidence: string };
  notes: { text: string; evidence: string }[];
  media: { folder: string; images: { name: string; file: string; kind: string; alt: string }[]; loop: string | null };
  links: Record<string, unknown>[];
}

interface FixtureManifest {
  PRODUCTS: FixtureProduct[];
  BUNDLES: { slug: string; name: string; summary: string; links: { platform: string; match: RegExp; members: string[] }[] }[];
  PRINTED_FORMATS: unknown[];
  HERO_CUTOUTS: unknown[];
  OG_SOURCE: { alt: string };
}

/** Three products: two whose links are in the log, one (still in production) whose links are not. */
const FIXTURE_MANIFEST: FixtureManifest = {
  PRODUCTS: [
    {
      code: "VP004",
      slug: "crown-collection",
      name: "Crown Collection",
      group: "designs",
      text: { from: "seo", key: "VP004" },
      slicer: { text: "Slicer-verified in PrusaSlicer 2.8.", evidence: "keep the water in glass" },
      notes: [{ text: "Keep water in glass.", evidence: "keep the water in glass" }],
      media: { folder: "VP004", images: [{ name: "hero", file: "x.jpg", kind: "render", alt: "Crown Collection, 3D render" }], loop: "VP004" },
      links: [
        { platform: "etsy", coded: "VP004" },
        { platform: "cults3d", coded: "VP004" },
        { platform: "gumroad", coded: "VP004" },
      ],
    },
    {
      code: "VP006",
      slug: "fleur-reliquary",
      name: "Fleur Reliquary",
      group: "designs",
      text: { from: "seo", key: "VP004" },
      notes: [],
      media: { folder: "VP006", images: [{ name: "hero", file: "x.jpg", kind: "render", alt: "Fleur Reliquary, 3D render" }], loop: null },
      links: [{ platform: "gumroad", coded: "VP006" }],
    },
    {
      code: "VP021",
      slug: "not-yet-live",
      name: "Not Yet Live",
      group: "designs",
      text: { from: "seo", key: "VP004" },
      notes: [],
      media: { folder: "VP021", images: [{ name: "hero", file: "x.jpg", kind: "render", alt: "x" }], loop: null },
      links: [{ platform: "etsy", coded: "VP021" }, { platform: "gumroad", coded: "VP021" }],
    },
  ],
  BUNDLES: [
    {
      slug: "cathedral-collection",
      name: "Cathedral Collection",
      summary: "Two designs.",
      links: [
        {
          platform: "cults3d",
          match: /^Cults paket 'VALICE Cathedral Collection': (https:\/\/cults3d\.com\/en\/bundles\/[a-z0-9-]+)/m,
          members: ["VP004", "VP006"],
        },
      ],
    },
  ],
  PRINTED_FORMATS: [],
  HERO_CUTOUTS: [],
  OG_SOURCE: { alt: "x" },
};

const everyFileExists = {
  exists: () => true,
  size: (p: string) => (p.endsWith("-800.webp") ? { width: 800, height: 600 } : { width: 1600, height: 1200 }),
};

function build(overrides: Partial<FixtureManifest> = {}, log = LOG) {
  return buildStudioData({
    manifest: { ...FIXTURE_MANIFEST, ...overrides },
    records: { log },
    seo: { VP004: { en: { description_en: LISTING } } },
    media: everyFileExists,
    checkedOn: "2026-12-22",
  });
}

describe("buildStudioData (the dry run's output)", () => {
  it("has the shape the page reads", () => {
    const { data, problems } = build();
    expect(problems).toEqual([]);
    expect(Object.keys(data).sort()).toEqual(
      ["apparel", "bundles", "capsule", "generatedBy", "hero", "og", "printedFormats", "products", "recordsCheckedOn", "shops"].sort(),
    );
    expect(data.apparel, "ready for apparel designs, empty until they exist").toEqual([]);
    expect(data.capsule.designs, "ready for a capsule, empty until it exists").toEqual([]);
    expect(data.shops.map((s: { platform: string }) => s.platform)).toEqual(["etsy", "cults3d", "gumroad"]);
    const [crown] = data.products;
    expect(crown).toMatchObject({
      slug: "crown-collection",
      tagline: "A Gothic vase set for a mantel.",
      summary: "Crown Collection is a set of five sculptural pieces.",
      includes: ["5 STL files.", "30 ready-to-print 3MF projects.", "A one-page print guide (PDF), a README and the license."],
      notes: ["Keep water in glass."],
      video: { src: "/video/studio/crown-collection.mp4", poster: "/images/studio/crown-collection/loop-poster.webp" },
    });
    expect(crown.images[0]).toEqual({
      kind: "render",
      alt: "Crown Collection, 3D render",
      src: "/images/studio/crown-collection/hero-1600.webp",
      small: "/images/studio/crown-collection/hero-800.webp",
      width: 1600,
      height: 1200,
    });
  });

  it("lists only products whose listings are in the records", () => {
    const { data, report } = build();
    expect(data.products.map((p: { slug: string }) => p.slug)).toEqual(["crown-collection", "fleur-reliquary"]);
    expect(report.excluded).toEqual(["not-yet-live: no live listing in the records"]);
    const fleur = data.products.find((p: { slug: string }) => p.slug === "fleur-reliquary");
    expect(fleur!.links.map((l: { platform: string }) => l.platform), "only the platform the records name").toEqual(["gumroad"]);
  });

  it("links every button to a well-formed listing URL of its platform", () => {
    const { data } = build();
    const links = [...data.products.flatMap((p: { links: unknown[] }) => p.links), ...data.bundles.flatMap((b: { links: unknown[] }) => b.links)] as {
      platform: keyof typeof URL_FORMAT;
      url: string;
    }[];
    expect(links.length).toBe(5);
    for (const l of links) expect(l.url, l.url).toMatch(URL_FORMAT[l.platform]);
  });

  it("checks a bundle's declared contents against its record", () => {
    const wrong = {
      BUNDLES: [{ ...FIXTURE_MANIFEST.BUNDLES[0], links: [{ ...FIXTURE_MANIFEST.BUNDLES[0].links[0], members: ["VP004"] }] }],
    };
    const { problems } = build(wrong);
    expect(problems.join("\n")).toMatch(/the record lists VP004\+VP006, the manifest VP004/);
  });

  it("refuses a hand-written sentence whose evidence is not in the listing", () => {
    const products = [{ ...FIXTURE_MANIFEST.PRODUCTS[0], notes: [{ text: "Holds water.", evidence: "holds water perfectly" }] }];
    const { problems } = build({ PRODUCTS: products });
    expect(problems.join("\n")).toMatch(/evidence "holds water perfectly" not found/);
  });

  it("reports pictures that are not in public/ yet instead of inventing their size", () => {
    const { report, data } = buildStudioData({
      manifest: FIXTURE_MANIFEST,
      records: { log: LOG },
      seo: { VP004: { en: { description_en: LISTING } } },
      media: { exists: () => false, size: () => null },
      checkedOn: "2026-12-22",
    });
    expect(report.missingMedia).toContain("/images/studio/crown-collection/hero-1600.webp");
    expect(data.products[0].images).toEqual([]);
  });
});

describe("validateStudioData", () => {
  const base = () => build().data;

  it("passes the fixture", () => {
    expect(validateStudioData(base())).toEqual([]);
  });

  it.each([
    ["a physical-test claim", "Tested on our printers."],
    ["a safety claim", "Food safe and dishwasher safe."],
    ["a watertightness claim", "The vase is watertight."],
    ["a price", "Only $7.90 today."],
    ["a discount", "Now 25% off."],
    ["a rating", "Rated 5 stars by 200 reviews."],
    ["an e-mail address", "Write to someone@example.com."],
    ["a Turkish records note", "Yayında, ücretsiz değişiklik."],
  ])("refuses %s in the copy", (_what, sentence) => {
    const data = base();
    data.products[0].summary = sentence;
    expect(validateStudioData(data).length).toBeGreaterThan(0);
  });

  it("refuses a malformed link and a product with none", () => {
    const data = base();
    data.products[0].links[0].url = "https://www.etsy.com/shop/ValiceStudio";
    data.products[1].links = [];
    const problems = validateStudioData(data).join("\n");
    expect(problems).toMatch(/malformed etsy link/);
    expect(problems).toMatch(/fleur-reliquary: no live link/);
  });
});

/** One design of the Merch collection's web package, as merch.json writes it. */
const MERCH_DESIGN = {
  slug: "a-heart-in-glass",
  number: 8,
  title: "A Heart in Glass",
  subtitle: "A crimson heart of leaded glass set in the tracery of a pointed Gothic window.",
  description: "A Valentine's design in the Gothic manner.",
  group: "seasonal",
  season: "valentines",
  shirtColours: ["Black", "Navy"],
  status: "design — not yet on Amazon",
  art: "a-heart-in-glass.webp",
  mockup: "a-heart-in-glass-mockup.webp",
};

const apparelMedia = {
  exists: () => true,
  size: (p: string) => {
    if (p.startsWith("/images/studio/apparel/")) return p.endsWith("-600.webp") ? { width: 600, height: 720 } : { width: 1200, height: 1440 };
    return everyFileExists.size(p);
  },
};

type MediaReader = { exists: (p: string) => boolean; size: (p: string) => { width: number; height: number } | null };

function buildWithMerch(merch: Record<string, unknown>[], media: MediaReader = apparelMedia) {
  return buildStudioData({
    manifest: { ...FIXTURE_MANIFEST, APPAREL: realManifest.APPAREL },
    records: { log: LOG },
    seo: { VP004: { en: { description_en: LISTING } } },
    media,
    checkedOn: "2026-12-22",
    merch,
  });
}

describe("apparel designs (the Merch collection, not on Amazon yet)", () => {
  it("lists a design with its two labelled pictures and no link of any kind", () => {
    const { data, problems } = buildWithMerch([MERCH_DESIGN]);
    expect(problems).toEqual([]);
    expect(data.apparel).toHaveLength(1);
    const [a] = data.apparel;
    expect(a).toMatchObject({
      slug: "a-heart-in-glass",
      number: 8,
      name: "A Heart in Glass",
      collection: "Seasonal",
      season: "Valentine's Day",
      colours: ["Black", "Navy"],
    });
    expect(a.mockup).toMatchObject({ kind: "digital-mockup", src: "/images/studio/apparel/a-heart-in-glass/mockup-1200.webp", width: 1200, height: 1440 });
    expect(a.art).toMatchObject({ kind: "artwork", small: "/images/studio/apparel/a-heart-in-glass/art-600.webp" });
    expect(Object.keys(a)).not.toEqual(expect.arrayContaining(["links"]));
    expect(JSON.stringify(a)).not.toMatch(/amazon\.com|\bB0[0-9A-Z]{8}\b/);
  });

  it("refuses a design whose status says it is live: that one belongs on /merch, with its listing", () => {
    const { data, problems } = buildWithMerch([{ ...MERCH_DESIGN, status: "live on Amazon" }]);
    expect(problems.join("\n")).toMatch(/listed on \/merch/);
    expect(data.apparel).toEqual([]);
  });

  it("refuses a group or season the manifest does not name", () => {
    const { problems } = buildWithMerch([{ ...MERCH_DESIGN, group: "dogs" }, { ...MERCH_DESIGN, slug: "x", season: "easter" }]);
    expect(problems.join("\n")).toMatch(/unknown group "dogs"/);
    expect(problems.join("\n")).toMatch(/unknown season "easter"/);
  });

  it("reports pictures not in public/ yet and leaves the design out", () => {
    const { data, report } = buildWithMerch([MERCH_DESIGN], { exists: () => false, size: (p: string) => (p.startsWith("/images/studio/apparel/") ? null : everyFileExists.size(p)) });
    expect(report.missingMedia).toContain("/images/studio/apparel/a-heart-in-glass/mockup-1200.webp");
    expect(data.apparel).toEqual([]);
  });

  it("is checked by validateStudioData: a link or a mislabelled picture is refused", () => {
    const { data } = buildWithMerch([MERCH_DESIGN]);
    expect(validateStudioData(data)).toEqual([]);
    const withLink = structuredClone(data);
    (withLink.apparel[0] as Record<string, unknown>).links = [{ url: "https://www.amazon.com/dp/B000000000", label: "Amazon" }];
    expect(validateStudioData(withLink).join("\n")).toMatch(/carries no link/);
    const mislabelled = structuredClone(data);
    mislabelled.apparel[0].mockup.kind = "render";
    expect(validateStudioData(mislabelled).join("\n")).toMatch(/must be labelled digital-mockup/);
  });
});

/** The capsule's web package, as merch-capsule.json writes it. */
const CAPSULE = {
  name: "Capsule I: Shoulder Ribs",
  made: "Concepts were explored with an AI image generator; the printed artwork is drawn from scratch as vector shapes in code.",
  designs: [
    {
      slug: "the-cat-at-vespers-capsule",
      number: 2,
      title: "The Cat at Vespers",
      subtitle: "Two green eyes in the dark.",
      description: "On the back a cat sits in a pointed Gothic window.",
      group: "For cat people",
      shirtColours: ["Black"],
      status: "design — not yet on Amazon",
      sides: {
        front: { shows: "two green eyes", mockup: "c-front.webp", art: "c-art-front.webp" },
        back: { shows: "a cat in a window", mockup: "c-back.webp", art: "c-art-back.webp" },
      },
    },
  ],
};

function buildWithCapsule(capsule: Record<string, unknown>, media: MediaReader = apparelMedia) {
  return buildStudioData({
    manifest: { ...FIXTURE_MANIFEST, APPAREL: realManifest.APPAREL },
    records: { log: LOG },
    seo: { VP004: { en: { description_en: LISTING } } },
    media,
    checkedOn: "2026-12-22",
    capsule,
  });
}

describe("the two-sided capsule (not on Amazon yet)", () => {
  it("lists a design with a labelled picture pair for each side and how it was made", () => {
    const { data, problems } = buildWithCapsule(CAPSULE);
    expect(problems).toEqual([]);
    expect(data.capsule.name).toBe("Capsule I: Shoulder Ribs");
    const [c] = data.capsule.designs;
    expect(c.back.mockup).toMatchObject({
      kind: "digital-mockup",
      alt: "The Cat at Vespers, back of the shirt: a cat in a window. Digital mockup",
      src: "/images/studio/apparel/the-cat-at-vespers-capsule/back-mockup-1200.webp",
    });
    expect(c.front.art).toMatchObject({ kind: "artwork", small: "/images/studio/apparel/the-cat-at-vespers-capsule/front-art-600.webp" });
    expect(JSON.stringify(c)).not.toMatch(/amazon\.com|\bB0[0-9A-Z]{8}\b|"links"/);
  });

  it("refuses a design whose status says it is live, and a capsule that does not say how it was made", () => {
    const live = { ...CAPSULE, designs: [{ ...CAPSULE.designs[0], status: "live on Amazon" }] };
    expect(buildWithCapsule(live).problems.join("\n")).toMatch(/listed on \/merch/);
    expect(buildWithCapsule({ ...CAPSULE, made: "" }).problems.join("\n")).toMatch(/how it was made/);
  });

  it("leaves a design out while one of its pictures is missing", () => {
    const { data, report } = buildWithCapsule(CAPSULE, {
      exists: () => true,
      size: (p: string) => (p.includes("front-art") ? null : apparelMedia.size(p)),
    });
    expect(report.missingMedia).toContain("/images/studio/apparel/the-cat-at-vespers-capsule/front-art-1200.webp");
    expect(data.capsule.designs).toEqual([]);
  });
});

describe("the real manifest", () => {
  it("lists the six designs published on 22 December", () => {
    const codes = realManifest.PRODUCTS.map((p: { code: string }) => p.code);
    for (const code of ["VP018", "VP019", "VP020", "VP021", "VP022", "VP023"]) expect(codes).toContain(code);
  });

  it("names no listing itself: every link is located in the records", () => {
    for (const p of realManifest.PRODUCTS) {
      for (const spec of p.links as Record<string, unknown>[]) {
        expect(spec.url, `${p.slug} hard-codes a URL`).toBeUndefined();
        expect(Boolean(spec.coded || spec.listed || spec.match), `${p.slug} has a link with no locator`).toBe(true);
      }
    }
  });
});

describe("webpSize", () => {
  it("reads the size from a WebP header", () => {
    const file = join(process.cwd(), "public", "images", "studio", "eternal-rose", "hero-800.webp");
    expect(webpSize(readFileSync(file))).toEqual({ width: 800, height: 600 });
    expect(webpSize(Buffer.from("not a webp at all, just thirty-two bytes"))).toBeNull();
  });
});
