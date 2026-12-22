import { StudioOutboundLink } from "@/components/studio/studio-outbound-link";
import { PLATFORM_NAME, bundleMembers, type StudioBundle, type StudioProduct } from "@/lib/studio";

/** "A, B and C" */
function listNames(names: string[]): string {
  if (names.length <= 1) return names.join("");
  return `${names.slice(0, -1).join(", ")} and ${names[names.length - 1]}`;
}

/**
 * A bundle: what it holds (by name, and as a row of the members' renders) and
 * a link to each platform that sells it. A bundle can hold more on one
 * platform than another (the Complete Collection on Cults3D also has the
 * Collection I organizers); that difference is said, not hidden. No price and
 * no discount: both move during the opening sale.
 *
 * Server Component; only the links are client code.
 */
export function StudioBundleCard({ bundle, products }: { bundle: StudioBundle; products: StudioProduct[] }) {
  const bySlug = new Map(products.map((p) => [p.slug, p]));
  const { shared, extra } = bundleMembers(bundle);
  const members = shared.map((s) => bySlug.get(s)).filter((p): p is StudioProduct => Boolean(p));
  const thumbs = members.slice(0, 5);
  const titleId = `${bundle.slug}-title`;

  return (
    <article
      id={bundle.slug}
      aria-labelledby={titleId}
      className="flex scroll-mt-24 flex-col rounded-[22px] border border-[rgba(201,162,92,0.16)] bg-[linear-gradient(180deg,#14110d_0%,#0d0b09_100%)] p-5"
    >
      <ul aria-hidden className="flex">
        {thumbs.map((p, i) => (
          <li
            key={p.slug}
            className="relative -ml-3 h-14 w-[74px] overflow-hidden rounded-[10px] bg-[#ebe8e3] ring-2 ring-[#0f0c0a] first:ml-0"
            style={{ zIndex: thumbs.length - i }}
          >
            {/* eslint-disable-next-line @next/next/no-img-element -- a member's 800 px render, shown small; decorative (the names are in the text). */}
            <img src={p.images[0]?.small} alt="" width={74} height={56} loading="lazy" decoding="async" className="h-full w-full object-cover" />
          </li>
        ))}
        {members.length > thumbs.length && (
          <li className="relative -ml-3 flex h-14 w-14 items-center justify-center rounded-[10px] bg-[#1d1710] text-[12px] font-semibold text-[#f1e3c0] ring-2 ring-[#0f0c0a]">
            +{members.length - thumbs.length}
          </li>
        )}
      </ul>

      <h3 id={titleId} className="mt-5 font-serif text-[21px] font-medium leading-tight text-[#f4ead2]">
        {bundle.name}
      </h3>
      <p className="mt-2 text-[14px] leading-relaxed text-fg-mid">{bundle.summary}</p>
      <p className="mt-3 text-[13px] leading-relaxed text-fg-soft">
        Holds {members.length}: {listNames(members.map((p) => p.name))}.
      </p>
      {extra.map((e) => (
        <p key={e.platform} className="mt-1.5 text-[13px] leading-relaxed text-fg-soft">
          On {PLATFORM_NAME[e.platform]} it also holds {listNames(e.slugs.map((s) => bySlug.get(s)?.name ?? s))}.
        </p>
      ))}

      <ul className="mt-auto flex flex-wrap gap-2.5 pt-5">
        {bundle.links.map((link) => (
          <li key={link.url}>
            <StudioOutboundLink
              href={link.url}
              product={bundle.slug}
              platform={link.platform}
              group="bundle"
              kind="digital"
              className="inline-flex min-h-11 items-center gap-2 rounded-full border border-[rgba(201,162,92,0.45)] px-5 text-[13px] font-semibold text-[#f1e3c0] transition-colors hover:border-[rgba(201,162,92,0.8)] hover:bg-[rgba(201,162,92,0.1)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#c9a25c] focus-visible:ring-offset-2 focus-visible:ring-offset-[#0d0b09]"
              label={`Bundle on ${PLATFORM_NAME[link.platform]}`}
              context={bundle.name}
            />
          </li>
        ))}
      </ul>
    </article>
  );
}
