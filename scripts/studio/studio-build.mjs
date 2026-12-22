/**
 * studio-build.mjs — assembles the /studio data from the manifest and the shop
 * records. Pure: the caller passes the records' text and a `media` reader, so
 * the same function runs against the real records (build-studio-data.mjs) and
 * against small fixtures (studio-records.test.mjs).
 */
import {
  PLATFORM_LABEL,
  SHOP_LINKS,
  firstSentence,
  includesFromSection,
  membershipNear,
  parseListingText,
  quotedLineUnder,
  quotedParagraphUnder,
  resolveLink,
  validateStudioData,
} from "./studio-records.mjs";

/** Where each picture of a product is served from. */
export function imagePaths(slug, name) {
  return {
    small: `/images/studio/${slug}/${name}-800.webp`,
    src: `/images/studio/${slug}/${name}-1600.webp`,
  };
}

/** The hover loop and its poster frame. */
export function loopPaths(slug) {
  return { src: `/video/studio/${slug}.mp4`, poster: `/images/studio/${slug}/loop-poster.webp` };
}

export function cutoutPath(slug) {
  return `/images/studio/${slug}/cutout-900.webp`;
}

/** Where each picture of an apparel design is served from ("art" or "mockup"), 600 and 1200 px wide. */
export function apparelPaths(slug, name) {
  return {
    small: `/images/studio/apparel/${slug}/${name}-600.webp`,
    src: `/images/studio/apparel/${slug}/${name}-1200.webp`,
  };
}

/** Where each picture of a capsule design is served from: side "front" or "back", name "mockup" or "art". */
export function capsulePaths(slug, side, name) {
  return apparelPaths(slug, `${side}-${name}`);
}

export const OG_PATH = "/images/studio/og-studio.jpg";
export const OG_SIZE = { width: 1200, height: 630 };

/** The record text a product's own listing copy lives in (for evidence checks). */
function productRecordText(product, records, seo) {
  const t = product.text;
  if (t?.from === "seo") return seo?.[t.key]?.en?.description_en ?? "";
  if (t?.from === "markdown") return records[t.source] ?? "";
  if (t?.from === "tote") return records.toteCommon ?? "";
  return records.log ?? "";
}

/** `item.evidence` must appear in its record, or the sentence is not ours to say. */
function checkEvidence(item, fallbackText, records, where, problems) {
  if (!item?.evidence) return;
  const haystack = item.source ? records[item.source] ?? "" : fallbackText;
  if (!haystack.includes(item.evidence)) {
    problems.push(`${where}: evidence "${item.evidence}" not found in ${item.source ?? "the product's listing text"}`);
  }
}

function capitalise(s) {
  return s ? s[0].toUpperCase() + s.slice(1) : s;
}

/** The artwork's description from a tote record: "A calm Gothic botanical tote: <description>, printed on both sides …". */
export function artworkFromToteLine(line) {
  const m = String(line ?? "").match(/:\s*(.+?),\s*printed on both sides/);
  if (!m) return null;
  const description = `${capitalise(m[1].trim())}.`;
  return { tagline: `${description.split(",")[0].replace(/\.$/, "")}.`, summary: description };
}

/** Listing copy for one product: tagline, summary and what is in the download. */
function listingCopy(product, records, seo, problems) {
  const t = product.text;
  let tagline = "";
  let summary = "";
  let includes = [];
  if (t?.from === "seo") {
    const description = seo?.[t.key]?.en?.description_en;
    if (!description) {
      problems.push(`${product.slug}: no English listing text for ${t.key}`);
    } else {
      const parsed = parseListingText(description);
      tagline = firstSentence(parsed.hook);
      summary = parsed.intro;
      includes = includesFromSection(parsed.sections.get("WHAT YOU GET"));
    }
  } else if (t?.from === "markdown") {
    summary = quotedParagraphUnder(records[t.source], t.heading) ?? "";
    if (!summary) problems.push(`${product.slug}: no listing paragraph under "${t.heading}"`);
    if (t.filesPrefix) {
      const files = quotedLineUnder(records[t.source], t.heading, t.filesPrefix);
      if (files) includes = [files.endsWith(".") ? files : `${files}.`];
    }
  } else if (t?.from === "tote") {
    const art = artworkFromToteLine(records.totes?.[t.key]?.ilk);
    if (!art) problems.push(`${product.slug}: no artwork description in the tote record ${t.key}`);
    else ({ tagline, summary } = art);
  }
  if (product.tagline) tagline = product.tagline.text;
  if (product.summary) summary = product.summary.text;
  if (product.includes) includes = product.includes.map((i) => i.text);
  return { tagline, summary, includes };
}

/**
 * Builds the studio data. `media.size(publicPath)` returns `{ width, height }`
 * for a picture that exists in public/ (else null); `media.exists(publicPath)`
 * says whether any file is there. Returns the data, what was left out and why,
 * and the problems that must stop a write.
 */
/**
 * The apparel section: the designs of the Amazon Merch collection, from its
 * own web package, whose pictures are in public/. Only designs that are not on
 * Amazon yet belong here; they carry no link, price or ASIN.
 */
function buildApparel(manifest, merch, media, report, problems) {
  const out = [];
  for (const d of merch ?? []) {
    const where = `apparel ${d.slug}`;
    if (d.status !== manifest.APPAREL.status) {
      problems.push(`${where}: status "${d.status}"; a design that is live on Amazon is listed on /merch with its listing, not here`);
      continue;
    }
    const collection = manifest.APPAREL.collections[d.group];
    const season = d.season ? manifest.APPAREL.seasons[d.season] : undefined;
    if (!collection) problems.push(`${where}: unknown group "${d.group}"`);
    if (d.season && !season) problems.push(`${where}: unknown season "${d.season}"`);
    if (!collection || (d.season && !season)) continue;
    const images = {};
    for (const [name, kind, alt] of [
      ["mockup", "digital-mockup", `${d.title} on a t-shirt, digital mockup`],
      ["art", "artwork", `${d.title}, artwork preview`],
    ]) {
      const paths = apparelPaths(d.slug, name);
      const size = media.size(paths.src);
      if (!size || !media.size(paths.small)) {
        report.missingMedia.push(paths.src);
        continue;
      }
      images[name] = { kind, alt, src: paths.src, small: paths.small, width: size.width, height: size.height };
    }
    if (!images.mockup || !images.art) continue;
    out.push({
      slug: d.slug,
      number: d.number,
      name: d.title,
      subtitle: d.subtitle,
      summary: d.description,
      collection,
      ...(season ? { season } : {}),
      colours: d.shirtColours,
      mockup: images.mockup,
      art: images.art,
    });
  }
  return out;
}

/** The two-sided capsule: like the apparel designs, not on Amazon yet, with a labelled picture pair for each side. */
function buildCapsule(manifest, capsule, media, report, problems) {
  const designs = [];
  for (const d of capsule?.designs ?? []) {
    const where = `capsule ${d.slug}`;
    if (d.status !== manifest.APPAREL.status) {
      problems.push(`${where}: status "${d.status}"; a design that is live on Amazon is listed on /merch with its listing, not here`);
      continue;
    }
    const sides = {};
    for (const side of ["back", "front"]) {
      const pictures = {};
      for (const [name, kind, alt] of [
        ["mockup", "digital-mockup", `${d.title}, ${side} of the shirt: ${d.sides[side].shows}. Digital mockup`],
        ["art", "artwork", `${d.title}, ${side} artwork`],
      ]) {
        const paths = capsulePaths(d.slug, side, name);
        const size = media.size(paths.src);
        if (!size || !media.size(paths.small)) {
          report.missingMedia.push(paths.src);
          continue;
        }
        pictures[name] = { kind, alt, src: paths.src, small: paths.small, width: size.width, height: size.height };
      }
      if (pictures.mockup && pictures.art) sides[side] = pictures;
    }
    if (!sides.back || !sides.front) continue;
    designs.push({
      slug: d.slug,
      number: d.number,
      name: d.title,
      subtitle: d.subtitle,
      summary: d.description,
      group: d.group,
      colours: d.shirtColours,
      back: sides.back,
      front: sides.front,
    });
  }
  return { name: capsule?.name ?? "", made: capsule?.made ?? "", designs };
}

/**
 * @param {{ manifest: any, records: any, seo: any, media: any, checkedOn: string, merch?: Record<string, any>[], capsule?: Record<string, any> }} input
 *   `merch`: the designs of the Merch collection's merch.json (none by default).
 *   `capsule`: the two-sided capsule's merch-capsule.json (none by default).
 */
export function buildStudioData({ manifest, records, seo, media, checkedOn, merch = [], capsule }) {
  const problems = [];
  const report = { listed: [], excluded: [], missingLinks: [], membership: [], missingMedia: [] };
  const products = [];
  const nameByCode = new Map(manifest.PRODUCTS.map((p) => [p.code, p.name]));
  const slugByCode = new Map(manifest.PRODUCTS.map((p) => [p.code, p.slug]));

  for (const product of manifest.PRODUCTS) {
    const resolved = product.links.map((spec) => resolveLink(spec, records));
    for (const r of resolved.filter((x) => !x.found)) report.missingLinks.push(`${product.slug}: ${r.reason}`);
    const links = resolved
      .filter((r) => r.found)
      .map(({ spec, found }) => ({
        platform: spec.platform,
        url: found.url,
        kind: spec.kind ?? (product.group === "printed" ? "printed" : "digital"),
        ...(spec.label ? { label: spec.label } : {}),
        ...(spec.note ? { note: spec.note } : {}),
      }));
    if (links.length === 0) {
      report.excluded.push(`${product.slug}: no live listing in the records`);
      continue;
    }

    const copy = listingCopy(product, records, seo, problems);
    const recordText = productRecordText(product, records, seo);
    for (const item of [product.tagline, product.summary, ...(product.includes ?? []), ...(product.notes ?? []), product.slicer]) {
      checkEvidence(item, recordText, records, product.slug, problems);
    }

    const images = [];
    for (const img of product.media.images) {
      const paths = imagePaths(product.slug, img.name);
      const size = media.size(paths.src);
      if (!size || !media.size(paths.small)) {
        report.missingMedia.push(paths.src);
        continue;
      }
      images.push({ kind: img.kind, alt: img.alt, src: paths.src, small: paths.small, width: size.width, height: size.height });
    }

    let video = null;
    if (product.media.loop) {
      const paths = loopPaths(product.slug);
      const poster = media.size(paths.poster);
      if (poster && media.exists(paths.src)) video = { src: paths.src, poster: paths.poster, width: poster.width, height: poster.height };
      else report.missingMedia.push(paths.src);
    }

    products.push({
      slug: product.slug,
      code: product.code,
      group: product.group,
      name: product.name,
      ...(product.collection ? { collection: product.collection } : {}),
      tagline: copy.tagline,
      summary: copy.summary,
      includes: copy.includes,
      notes: (product.notes ?? []).map((n) => n.text),
      ...(product.slicer ? { slicer: product.slicer.text } : {}),
      ...(product.ledOnly ? { ledOnly: true } : {}),
      images,
      ...(video ? { video } : {}),
      links,
    });
    report.listed.push(`${product.slug}: ${links.map((l) => `${PLATFORM_LABEL[l.platform]}${l.label ? ` (${l.label})` : ""}`).join(", ")}`);
  }

  const listedSlugs = new Set(products.map((p) => p.slug));
  const bundles = [];
  for (const bundle of manifest.BUNDLES) {
    const links = [];
    for (const spec of bundle.links) {
      const r = resolveLink(spec, records);
      if (!r.found) {
        report.missingLinks.push(`${bundle.slug}: ${r.reason}`);
        continue;
      }
      const stated = membershipNear(records[r.found.source], r.found.line, spec.platform);
      const declared = spec.members;
      const where = `${bundle.slug} on ${PLATFORM_LABEL[spec.platform]}`;
      if (!stated) {
        report.membership.push(`${where}: the record does not list its contents; ${declared.length} declared`);
      } else if (stated.codes) {
        const same = stated.codes.length === declared.length && stated.codes.every((c) => declared.includes(c));
        if (!same) problems.push(`${where}: the record lists ${stated.codes.join("+")}, the manifest ${declared.join("+")}`);
        else report.membership.push(`${where}: ${declared.length} members match the record's codes`);
      } else if (stated.names) {
        const names = declared.map((c) => nameByCode.get(c));
        const same = stated.names.length === names.length && stated.names.every((n) => names.includes(n));
        if (!same) problems.push(`${where}: the record lists ${stated.names.join(", ")}, the manifest ${names.join(", ")}`);
        else report.membership.push(`${where}: ${declared.length} members match the record's names`);
      } else if (stated.count !== declared.length) {
        problems.push(`${where}: the record counts ${stated.count} items, the manifest ${declared.length}`);
      } else {
        report.membership.push(`${where}: ${declared.length} members match the record's count`);
      }
      const productSlugs = declared.map((c) => slugByCode.get(c)).filter((s) => s && listedSlugs.has(s));
      links.push({ platform: spec.platform, url: r.found.url, productSlugs });
    }
    if (links.length === 0) {
      report.excluded.push(`${bundle.slug}: no live listing in the records`);
      continue;
    }
    bundles.push({ slug: bundle.slug, name: bundle.name, summary: bundle.summary, links });
  }

  const printedLabels = new Set(products.flatMap((p) => p.links.filter((l) => l.kind === "printed" && p.group === "printed").map((l) => l.label)));
  const printedFormats = [];
  for (const f of manifest.PRINTED_FORMATS) {
    checkEvidence(f, "", records, `printed format ${f.label}`, problems);
    if (printedLabels.has(f.label)) printedFormats.push({ label: f.label, text: f.text });
  }

  const cutouts = [];
  for (const c of manifest.HERO_CUTOUTS) {
    const src = cutoutPath(c.slug);
    const size = media.size(src);
    if (!size) report.missingMedia.push(src);
    else if (listedSlugs.has(c.slug)) cutouts.push({ slug: c.slug, alt: c.alt, src, width: size.width, height: size.height });
  }

  const og = media.exists(OG_PATH) ? { src: OG_PATH, ...OG_SIZE, alt: manifest.OG_SOURCE.alt } : null;
  if (!og) report.missingMedia.push(OG_PATH);

  const data = {
    generatedBy: "scripts/studio/build-studio-data.mjs",
    recordsCheckedOn: checkedOn,
    shops: SHOP_LINKS,
    hero: { cutouts },
    ...(og ? { og } : {}),
    products,
    printedFormats,
    bundles,
    // Apparel designs, not on Amazon yet; the page shows the section only when this list has entries.
    apparel: buildApparel(manifest, merch, media, report, problems),
    capsule: buildCapsule(manifest, capsule, media, report, problems),
  };
  problems.push(...validateStudioData(data));
  return { data, report, problems };
}
