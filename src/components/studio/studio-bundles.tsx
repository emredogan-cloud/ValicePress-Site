import type { CSSProperties } from "react";

import { IntentLink } from "@/components/navigation/intent-link";
import { StudioOutboundLink } from "@/components/studio/studio-outbound-link";
import { PLATFORM_NAME, STUDIO, bundleMembers, studioProduct, type StudioBundle, type StudioProduct } from "@/lib/studio";
import { studioPath } from "@/lib/studio-rooms";
import { STUDIO_SETS } from "@/lib/studio-sets";

/** "A, B and C" */
export function listNames(names: readonly string[]): string {
  if (names.length <= 1) return names.join("");
  return `${names.slice(0, -1).join(", ")} and ${names[names.length - 1]}`;
}

const products = (slugs: readonly string[]) => slugs.map((s) => studioProduct(s)).filter((p): p is StudioProduct => Boolean(p));

/**
 * Several sets in one download: a small shelf with what a bundle holds, still at one
 * scale, and a button for each shop that sells it. Where a bundle holds more in one
 * shop than in the other, the row says so. No price and no saving: both move.
 */
export function StudioBundles({ bundles = STUDIO.bundles }: { bundles?: readonly StudioBundle[] }) {
  return (
    <section id="bundles" aria-labelledby="bundles-heading" className="scroll-mt-16 px-[var(--gutter)] pt-[clamp(3rem,6vw,6rem)]">
      <h2 id="bundles-heading" className="font-serif text-[clamp(1.8rem,3vw,3rem)] font-[560] leading-[1.1] tracking-[-0.018em]">
        Bundles
      </h2>
      <p className="mt-3 max-w-[56ch] text-[1.125rem] leading-[1.5] text-fg-mid">The same files, several sets in one download.</p>
      <ul className="mt-6">
        {bundles.map((bundle) => (
          <Bundle key={bundle.slug} bundle={bundle} />
        ))}
      </ul>
    </section>
  );
}

/** Up to this many sets stand on the row's little shelf; more would only be a crowd. */
const MOST = 5;

function Bundle({ bundle }: { bundle: StudioBundle }) {
  const { shared, extra } = bundleMembers(bundle);
  const members = products(shared);
  const shown = members.length <= MOST ? members.filter((p) => STUDIO_SETS[p.slug]) : [];
  return (
    <li id={bundle.slug} className="grid scroll-mt-20 gap-x-10 gap-y-4 border-t border-ink/25 py-7 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)_15rem] lg:items-end">
      <div className={shown.length ? "" : "lg:col-span-2"}>
        <h3 className="font-serif text-[1.6rem] font-semibold leading-tight tracking-[-0.01em]">{bundle.name}</h3>
        <p className="mt-1.5 max-w-[46ch] leading-[1.5] text-fg-mid">{bundle.summary}</p>
        <p className="mt-2 max-w-[52ch] leading-[1.5]">
          {members.length <= MOST ? (
            <>
              Holds{" "}
              {members.map((p, k) => (
                <span key={p.slug}>
                  {k > 0 && (k === members.length - 1 ? " and " : ", ")}
                  <IntentLink href={studioPath(p.slug)} className="underline decoration-1 underline-offset-[0.2em] hover:decoration-2">
                    {p.name}
                  </IntentLink>
                </span>
              ))}
              .
            </>
          ) : (
            `Holds ${members.length} sets: ${listNames(members.map((p) => p.name))}.`
          )}
          {extra.map((e) => ` On ${PLATFORM_NAME[e.platform]} also ${listNames(products(e.slugs).map((p) => p.name))}.`)}
        </p>
      </div>

      {/* The names beside it say what stands here. A millimetre is as long as lets the whole shelf fit. */}
      {shown.length > 0 && (
        <div aria-hidden className="[container-type:inline-size]">
          <div
            className="flex items-end gap-[calc(14*var(--mm))] overflow-hidden border-b-[3px] border-ink/25 pb-[3px]"
            style={{ "--mm": `min(0.5px, calc(100cqw / ${Math.ceil(shown.reduce((sum, p) => sum + STUDIO_SETS[p.slug]!.to - STUDIO_SETS[p.slug]!.from + 14, 0))}))` } as CSSProperties}
          >
            {shown.map((p) => {
              const set = STUDIO_SETS[p.slug]!;
              return (
                <span
                  key={p.slug}
                  className="relative block shrink-0 night:brightness-75"
                  style={{ width: `calc(${set.to - set.from} * var(--mm))`, height: `calc(${set.high - Math.max(0, Math.min(40, set.above))} * var(--mm))` }}
                >
                  {/* eslint-disable-next-line @next/next/no-img-element -- the smallest cut of the picture on the wall above */}
                  <img
                    src={`${set.src}-${set.widths[0]}.webp`}
                    alt=""
                    width={set.widths[0]}
                    height={Math.round((set.widths[0] * set.height) / set.width)}
                    loading="lazy"
                    decoding="async"
                    className="absolute bottom-0 h-auto max-w-none"
                    style={{ width: `calc(${set.width} * var(--mm))`, left: `calc(${-set.from} * var(--mm))` }}
                  />
                </span>
              );
            })}
          </div>
        </div>
      )}

      <ul className="flex flex-wrap gap-2.5 lg:justify-end">
        {bundle.links.map((link) => (
          <li key={link.url}>
            <StudioOutboundLink
              href={link.url}
              product={bundle.slug}
              platform={link.platform}
              group="bundle"
              kind="digital"
              className="inline-flex min-h-11 items-center gap-2 rounded-[3px_3px_14px_3px] px-4 font-bold shadow-[inset_0_0_0_2px_rgb(var(--vp-ink)/0.5)] transition-colors hover:bg-ink hover:text-on-ink"
              label={PLATFORM_NAME[link.platform]}
              context={`${bundle.name}, bundle`}
            />
          </li>
        ))}
      </ul>
    </li>
  );
}
