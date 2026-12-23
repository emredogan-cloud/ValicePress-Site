/**
 * studio-records.mjs — reads Valice Studio's shop records and turns them into
 * the data behind /studio. Pure functions only: text in, data out. The file
 * reading, the media and the writing live in build-studio-data.mjs and
 * build-studio-media.mjs.
 *
 * WHAT "LIVE" MEANS HERE
 * The studio keeps a publication log: one line per listing as it went live
 * ("VP004 Etsy dijital: https://www.etsy.com/listing/…", "VP004 Gumroad: …"),
 * lists of print-on-demand listings under a heading, and the Collection I
 * records in that collection's own notes. A product is listed on the site only
 * when its links are FOUND in those records, and every button links the exact
 * listing the record names. Nothing here guesses a URL from a product name.
 *
 * WHAT IT REFUSES
 *  - Two different links for the same product and platform (the records would
 *    contradict each other; a human decides which is right).
 *  - Copy that makes a claim the studio cannot back: physical-test words,
 *    safety words, prices, ratings, e-mail addresses (`validateStudioData`).
 */

export const PLATFORMS = /** @type {const} */ (["etsy", "cults3d", "gumroad", "thangs"]);

export const PLATFORM_LABEL = { etsy: "Etsy", cults3d: "Cults3D", gumroad: "Gumroad", thangs: "Thangs" };

/** The shop front on each platform. */
export const SHOP_LINKS = [
  { platform: "etsy", url: "https://www.etsy.com/shop/ValiceStudio" },
  { platform: "cults3d", url: "https://cults3d.com/en/users/Valice/3d-models" },
  { platform: "gumroad", url: "https://valicestudio.gumroad.com" },
  { platform: "thangs", url: "https://thangs.com/designer/ValiceStudio" },
];

/** The only shapes a listing link may have once normalised. */
export const URL_FORMAT = {
  etsy: /^https:\/\/www\.etsy\.com\/listing\/\d{8,12}$/,
  cults3d: /^https:\/\/cults3d\.com\/en\/(?:3d-model\/[a-z0-9-]+\/[a-z0-9-]+|bundles\/[a-z0-9-]+)$/,
  gumroad: /^https:\/\/valicestudio\.gumroad\.com\/l\/[a-z0-9-]+$/,
  thangs: /^https:\/\/thangs\.com\/designer\/ValiceStudio\/3d-model\/(?:[A-Za-z0-9-]|%20)+-\d{6,9}$/,
};

/** How a listing link appears inside running text. */
const URL_IN_TEXT = {
  etsy: /https:\/\/www\.etsy\.com\/listing\/(\d{8,12})/,
  cults3d: /https:\/\/cults3d\.com\/en\/(?:3d-model\/[a-z0-9-]+\/[a-z0-9-]+|bundles\/[a-z0-9-]+)/,
  gumroad: /https:\/\/valicestudio\.gumroad\.com\/l\/[a-z0-9-]+/,
  thangs: /https:\/\/thangs\.com\/designer\/ValiceStudio\/3d-model\/(?:[A-Za-z0-9-]|%20)+-\d{6,9}/,
};

/**
 * The canonical form of a listing link, or `null` when `raw` is not one.
 * Etsy also accepts a bare listing id ("4644183102"), which is how a few
 * records name a listing.
 */
export function normalizeListingUrl(platform, raw) {
  const value = String(raw ?? "").trim();
  if (platform === "etsy") {
    if (/^\d{8,12}$/.test(value)) return `https://www.etsy.com/listing/${value}`;
    const m = value.match(URL_IN_TEXT.etsy);
    return m ? `https://www.etsy.com/listing/${m[1]}` : null;
  }
  const pattern = URL_IN_TEXT[platform];
  if (!pattern) return null;
  const m = value.match(pattern);
  return m ? m[0] : null;
}

function lines(text) {
  return String(text ?? "").split(/\r?\n/);
}

function escapeRegExp(s) {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/**
 * A log line that opens with the product code and names the platform before
 * the link — "VP004 Etsy dijital: https://…", "[2026-12-21 05:24] VP009
 * Gumroad: https://…". The link must follow the colon directly, so a later
 * mention of the same product ("Etsy VP009 (4644651275) B geçişi …") is never
 * mistaken for its listing.
 */
export function findCodedLink(text, code, platform) {
  const head = new RegExp(
    `^(?:\\[[^\\]]*\\]\\s*)?${escapeRegExp(code)}\\s+${escapeRegExp(PLATFORM_LABEL[platform])}\\b[^:\\n]*:\\s*`,
  );
  const found = new Map();
  lines(text).forEach((line, i) => {
    const m = line.match(head);
    if (!m) return;
    const rest = line.slice(m[0].length);
    const u = rest.match(URL_IN_TEXT[platform]);
    if (!u || u.index !== 0) return;
    const url = normalizeListingUrl(platform, u[0]);
    if (url && !found.has(url)) found.set(url, i + 1);
  });
  if (found.size > 1) {
    throw new Error(`${code} ${platform}: the records name ${found.size} different listings (${[...found.keys()].join(", ")})`);
  }
  const [entry] = found.entries();
  return entry ? { url: entry[0], line: entry[1] } : null;
}

/**
 * A link in an indented list under a heading line:
 *
 *     VP011 Printify fiziksel poster (Etsy, …):
 *       Lily Arch: https://www.etsy.com/listing/4644562765 (…)
 *       Rose Window: https://www.etsy.com/listing/4644564965 (…)
 *     VP011 bez çantalar (Printify → Etsy), …
 *       Lily Arch          https://www.etsy.com/listing/4644576069
 *
 * The list ends at the first line that is not indented.
 */
export function findListedLink(text, { section, name }, platform) {
  const all = lines(text);
  const start = all.findIndex((l) => l.includes(section));
  if (start < 0) return null;
  for (let i = start + 1; i < all.length && /^\s+\S/.test(all[i]); i += 1) {
    const item = all[i].trim();
    if (!item.startsWith(name)) continue;
    // The link follows the name directly ("Lily Arch: https://…" or "Lily Arch   https://…"),
    // so "Lily" never matches "Lily Arch: …" and "Lily Arch" never matches "Lily Arches …".
    const u = item.slice(name.length).match(new RegExp(`^(?::\\s*|\\s+)(${URL_IN_TEXT[platform].source})`));
    if (u) return { url: normalizeListingUrl(platform, u[1]), line: i + 1 };
  }
  return null;
}

/** A one-off record found by a pattern whose first group is the link (or an Etsy listing id). */
export function findMatchedLink(text, pattern, platform) {
  const m = String(text ?? "").match(pattern);
  if (!m) return null;
  const url = normalizeListingUrl(platform, m[1] ?? m[0]);
  if (!url) return null;
  // The line of the link itself, not of where the pattern started matching.
  const at = m.index + (m[1] ? m[0].lastIndexOf(m[1]) : 0);
  const line = String(text).slice(0, at).split(/\r?\n/).length;
  return { url, line };
}

/**
 * Resolves one link spec from the manifest against the records.
 * `records` maps a record name ("log", "collection", …) to its text.
 */
export function resolveLink(spec, records) {
  const source = spec.source ?? "log";
  const text = records[source];
  if (text == null) return { spec, found: null, reason: `record "${source}" was not read` };
  let found = null;
  if (spec.coded) found = findCodedLink(text, spec.coded, spec.platform);
  else if (spec.listed) found = findListedLink(text, spec.listed, spec.platform);
  else if (spec.match) found = findMatchedLink(text, spec.match, spec.platform);
  else throw new Error(`link spec for ${spec.platform} has no locator`);
  return found
    ? { spec, found: { ...found, source } }
    : { spec, found: null, reason: `${PLATFORM_LABEL[spec.platform]} link not found in "${source}"` };
}

/**
 * Bundle membership as a record states it, from the record entry that holds
 * the bundle's link: a code list ("VP004+VP006+VP007+VP008"), a name list
 * ("4 ürün: Crown Ring Box, Eternal Rose, …") or only a count ("14 ürün",
 * "16 tasarım"). `null` when the entry says nothing about its contents.
 */
export function membershipFromText(text) {
  const codes = text.match(/\bVP\d{3}(?:\+VP\d{3})+/);
  if (codes) return { codes: codes[0].split("+") };
  const named = text.match(/\b(\d+) ürün: ([^·(\n]+)/);
  if (named && !/\bVP\d{3}/.test(named[2])) {
    return { count: Number(named[1]), names: named[2].split(",").map((s) => s.trim()).filter(Boolean) };
  }
  const counted = text.match(/\b(\d+) (?:ürün|tasarım)\b/);
  if (counted) return { count: Number(counted[1]) };
  return null;
}

/**
 * The record entry around a line: the line itself when it states membership,
 * otherwise its whole block (a line at column 0 and the indented lines under
 * it) — but only when that block names no other link of the same platform, so
 * one bundle is never checked against another bundle's contents.
 */
export function membershipNear(text, lineNo, platform) {
  const all = lines(text);
  const own = all[lineNo - 1] ?? "";
  const direct = membershipFromText(own);
  if (direct) return direct;
  let start = lineNo - 1;
  while (start > 0 && /^\s/.test(all[start])) start -= 1;
  let end = lineNo;
  while (end < all.length && /^\s/.test(all[end])) end += 1;
  const block = all.slice(start, end).join("\n");
  const linksInBlock = block.match(new RegExp(URL_IN_TEXT[platform].source, "g")) ?? [];
  if (new Set(linksInBlock).size !== 1) return null;
  return membershipFromText(block);
}

// ---------------------------------------------------------------------------
// Listing text
// ---------------------------------------------------------------------------

/** A section heading in a listing text: an upper-case line, ignoring a trailing "(…)". */
function isHeading(line) {
  const bare = line.replace(/\([^)]*\)/g, "").trim();
  return bare.length >= 4 && /^[A-Z0-9][A-Z0-9 &:,'’\-—–.]+$/.test(bare);
}

function headingKey(line) {
  return line.replace(/\([^)]*\)/g, "").replace(/[—–:].*$/, "").trim();
}

/**
 * Splits a listing description (the English Etsy text) into its hook line,
 * its introduction and its upper-case sections.
 */
export function parseListingText(text) {
  const paras = String(text ?? "")
    .replace(/\r\n/g, "\n")
    .split(/\n{2,}/)
    .map((p) => p.trim())
    .filter(Boolean);
  const sections = new Map();
  for (const p of paras) {
    const [head, ...rest] = p.split("\n");
    if (isHeading(head) && !sections.has(headingKey(head))) sections.set(headingKey(head), rest);
  }
  const prose = paras.filter((p) => !isHeading(p.split("\n")[0]));
  return { hook: prose[0] ?? "", intro: prose[1] ?? "", sections };
}

/** The first sentence of a paragraph. */
export function firstSentence(text) {
  const m = String(text ?? "").match(/^.+?[.!?](?=\s|$)/s);
  return (m ? m[0] : String(text ?? "")).replace(/\s+/g, " ").trim();
}

/**
 * "What's in the download", from a WHAT YOU GET section: its top-level
 * bullets, minus what belongs to one marketplace ("On Etsy the files come as
 * five downloads") or goes stale (a ZIP's size in megabytes).
 */
export function includesFromSection(sectionLines) {
  const out = [];
  for (const raw of sectionLines ?? []) {
    const line = raw.trim();
    if (!/^[•-]\s+/.test(line)) continue; // "◦" sub-bullets are detail, not contents
    let item = line.replace(/^[•-]\s+/, "");
    if (/^On (?:Etsy|Cults3D|Gumroad)\b/.test(item)) continue;
    item = item
      .replace(/,?\s*(?:all\s+)?in (?:one|a single) [\d.]+ MB ZIP\b/gi, "")
      .replace(/\s*\(single [\d.]+ MB ZIP download\)/gi, "")
      .replace(/,\s*with the settings built in:?\s*$/i, "")
      .replace(/:\s*$/, "")
      .replace(/\s+/g, " ")
      .trim();
    if (!item) continue;
    if (!/[.!?]$/.test(item)) item += ".";
    out.push(item);
  }
  return out;
}

/** The first quoted (`> `) paragraph under a markdown heading that starts with `heading`. */
export function quotedParagraphUnder(markdown, heading) {
  const all = lines(markdown);
  const start = all.findIndex((l) => /^#{2,4}\s/.test(l) && l.replace(/^#+\s*/, "").startsWith(heading));
  if (start < 0) return null;
  const para = [];
  for (let i = start + 1; i < all.length && !/^#{1,4}\s/.test(all[i]); i += 1) {
    const l = all[i];
    if (l.startsWith("> ") && l.trim() !== ">") para.push(l.slice(2).trim());
    else if (para.length) break;
  }
  return para.length ? para.join(" ").replace(/\*\*/g, "").trim() : null;
}

/** The quoted line under a markdown heading that starts with `prefix` (e.g. "FILES:"). */
export function quotedLineUnder(markdown, heading, prefix) {
  const all = lines(markdown);
  const start = all.findIndex((l) => /^#{2,4}\s/.test(l) && l.replace(/^#+\s*/, "").startsWith(heading));
  if (start < 0) return null;
  for (let i = start + 1; i < all.length && !/^#{1,4}\s/.test(all[i]); i += 1) {
    const l = all[i].replace(/^>\s?/, "").trim();
    if (l.startsWith(prefix)) return l.slice(prefix.length).trim();
  }
  return null;
}

// ---------------------------------------------------------------------------
// Validation
// ---------------------------------------------------------------------------

/**
 * Words the studio's copy never uses: nothing has been physically tested, and
 * no safety property is claimed for a 3D print.
 */
export const FORBIDDEN_WORDS = [
  /\bwater ?tight\b/i,
  /\bwaterproof\b/i,
  /\bfood[- ]safe\b/i,
  /\bpet[- ]safe\b/i,
  /\bdishwasher[- ]safe\b/i,
  /\bBPA\b/,
  /\bnon[- ]toxic\b/i,
  /\btested\b/i,
  /\bproven\b/i,
  /\btest[- ]printed\b/i,
];

/** Copy that would go stale or claim what the site cannot show. */
const STALE_OR_UNBACKED = [
  { re: /[$€£]\s?\d/, why: "a price" },
  { re: /\b\d+(?:[.,]\d{2})\s?(?:USD|EUR|GBP)\b/i, why: "a price" },
  { re: /\b\d+\s?% off\b/i, why: "a discount" },
  { re: /\b(?:ratings?|reviews?|best[- ]?sell\w*|sold out|\d+ sales)\b/i, why: "a rating, review or sales claim" },
  { re: /[^\s@<>()]+@[^\s@<>()]+\.[a-z]{2,}/i, why: "an e-mail address" },
  { re: /[ğĞşŞıİ]/, why: "Turkish text (records notes must not leak into the page)" },
];

/** Every user-facing string in the data, with where it sits. */
function* textsOf(value, at = "") {
  if (typeof value === "string") {
    yield [at, value];
  } else if (Array.isArray(value)) {
    for (let i = 0; i < value.length; i += 1) yield* textsOf(value[i], `${at}[${i}]`);
  } else if (value && typeof value === "object") {
    for (const [k, v] of Object.entries(value)) {
      // Paths and links are checked by format, not by wording.
      if (["url", "src", "small", "poster", "slug", "platform", "kind", "group", "code"].includes(k)) continue;
      yield* textsOf(v, at ? `${at}.${k}` : k);
    }
  }
}

/** Problems with a built data object; an empty array means it may be written. */
export function validateStudioData(data) {
  const problems = [];
  const slugs = new Set();
  const checkLinks = (owner, links) => {
    if (!Array.isArray(links) || links.length === 0) problems.push(`${owner}: no live link`);
    for (const l of links ?? []) {
      if (!URL_FORMAT[l.platform]?.test(l.url)) problems.push(`${owner}: malformed ${l.platform} link ${l.url}`);
    }
  };
  for (const p of data.products ?? []) {
    if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(p.slug)) problems.push(`${p.slug}: slug is not kebab-case`);
    if (slugs.has(p.slug)) problems.push(`${p.slug}: duplicate slug`);
    slugs.add(p.slug);
    checkLinks(p.slug, p.links);
    if (!p.images?.length) problems.push(`${p.slug}: no image`);
    for (const img of p.images ?? []) {
      if (!img.src?.startsWith(`/images/studio/${p.slug}/`)) problems.push(`${p.slug}: image outside its folder ${img.src}`);
      if (!img.alt?.trim()) problems.push(`${p.slug}: image without alt text`);
    }
    if (p.video && !p.video.src.startsWith("/video/studio/")) problems.push(`${p.slug}: video outside /video/studio/`);
  }
  for (const b of data.bundles ?? []) {
    if (slugs.has(b.slug)) problems.push(`${b.slug}: duplicate slug`);
    slugs.add(b.slug);
    checkLinks(b.slug, b.links);
    for (const l of b.links ?? []) {
      for (const member of l.productSlugs ?? []) {
        if (!data.products.some((p) => p.slug === member)) problems.push(`${b.slug}: member ${member} is not listed`);
      }
    }
  }
  const apparelSlugs = new Set();
  for (const a of data.apparel ?? []) {
    const where = `apparel ${a.slug}`;
    if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(a.slug)) problems.push(`${where}: slug is not kebab-case`);
    if (apparelSlugs.has(a.slug)) problems.push(`${where}: duplicate slug`);
    apparelSlugs.add(a.slug);
    if (!a.name?.trim() || !a.subtitle?.trim() || !a.summary?.trim()) problems.push(`${where}: missing name, subtitle or summary`);
    if (!Array.isArray(a.colours) || a.colours.length === 0) problems.push(`${where}: no shirt colour`);
    // Not on Amazon yet: no listing of any kind until the design is live (then it belongs on /merch).
    if ("links" in a || "asin" in a || "url" in a) problems.push(`${where}: an apparel design carries no link before it is live on Amazon`);
    for (const [name, kind] of [["mockup", "digital-mockup"], ["art", "artwork"]]) {
      const img = a[name];
      if (!img) {
        problems.push(`${where}: no ${name} picture`);
        continue;
      }
      if (img.kind !== kind) problems.push(`${where}: the ${name} picture must be labelled ${kind}`);
      if (!img.src?.startsWith(`/images/studio/apparel/${a.slug}/`)) problems.push(`${where}: picture outside its folder ${img.src}`);
      if (!img.alt?.trim()) problems.push(`${where}: picture without alt text`);
    }
  }
  const capsule = data.capsule ?? { designs: [] };
  if (capsule.designs.length && (!capsule.name?.trim() || !capsule.made?.trim())) problems.push("capsule: no name, or no line that says how it was made");
  for (const c of capsule.designs) {
    const where = `capsule ${c.slug}`;
    if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(c.slug)) problems.push(`${where}: slug is not kebab-case`);
    if (apparelSlugs.has(c.slug)) problems.push(`${where}: duplicate slug`);
    apparelSlugs.add(c.slug);
    if (!c.name?.trim() || !c.subtitle?.trim() || !c.summary?.trim()) problems.push(`${where}: missing name, subtitle or summary`);
    if (!Array.isArray(c.colours) || c.colours.length === 0) problems.push(`${where}: no shirt colour`);
    if ("links" in c || "asin" in c || "url" in c) problems.push(`${where}: a capsule design carries no link before it is live on Amazon`);
    for (const side of ["back", "front"]) {
      for (const [name, kind] of [["mockup", "digital-mockup"], ["art", "artwork"]]) {
        const img = c[side]?.[name];
        if (!img) {
          problems.push(`${where}: no ${side} ${name} picture`);
          continue;
        }
        if (img.kind !== kind) problems.push(`${where}: the ${side} ${name} picture must be labelled ${kind}`);
        if (!img.src?.startsWith(`/images/studio/apparel/${c.slug}/`)) problems.push(`${where}: picture outside its folder ${img.src}`);
        if (!img.alt?.trim()) problems.push(`${where}: picture without alt text`);
      }
    }
  }
  for (const [at, text] of textsOf(data)) {
    for (const re of FORBIDDEN_WORDS) if (re.test(text)) problems.push(`${at}: forbidden word ${re} in "${text}"`);
    for (const { re, why } of STALE_OR_UNBACKED) if (re.test(text)) problems.push(`${at}: ${why} in "${text}"`);
  }
  return problems;
}

// ---------------------------------------------------------------------------
// Media files
// ---------------------------------------------------------------------------

/** Pixel size of a WebP file from its header (lossy, lossless or extended), or `null`. */
export function webpSize(buf) {
  if (!buf || buf.length < 30) return null;
  if (buf.toString("ascii", 0, 4) !== "RIFF" || buf.toString("ascii", 8, 12) !== "WEBP") return null;
  const chunk = buf.toString("ascii", 12, 16);
  if (chunk === "VP8 ") {
    return { width: buf.readUInt16LE(26) & 0x3fff, height: buf.readUInt16LE(28) & 0x3fff };
  }
  if (chunk === "VP8L") {
    const bits = buf.readUInt32LE(21);
    return { width: (bits & 0x3fff) + 1, height: ((bits >>> 14) & 0x3fff) + 1 };
  }
  if (chunk === "VP8X") {
    return { width: 1 + buf.readUIntLE(24, 3), height: 1 + buf.readUIntLE(27, 3) };
  }
  return null;
}
