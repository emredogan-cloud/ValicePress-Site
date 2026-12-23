import { StudioOutboundLink } from "@/components/studio/studio-outbound-link";
import { studioLinkText, type StudioProduct } from "@/lib/studio";

const BUTTON = "inline-flex min-h-12 items-center gap-2 rounded-[3px_3px_14px_3px] px-5 text-[1.0625rem] font-bold transition-colors";
/** The first shop is the one we send people to; the others say the same thing more quietly. */
const LOOK = [
  `${BUTTON} bg-ink text-on-ink hover:bg-ink-mid`,
  `${BUTTON} shadow-[inset_0_0_0_2px_rgb(var(--vp-ink)/0.55)] hover:shadow-[inset_0_0_0_2px_rgb(var(--vp-ink))] hover:bg-ink/10`,
];

/**
 * Where a product is sold: one button for each listing the records have as live.
 * Files and printed pieces are told apart, because one is a download and the other
 * comes by post. No price: it moves, and the shop shows it.
 */
export function ProductShops({ product, className = "" }: { product: StudioProduct; className?: string }) {
  const files = product.links.filter((l) => l.kind === "digital");
  const printed = product.links.filter((l) => l.kind === "printed");
  const groups = [
    { lead: "Get the files on", links: files },
    { lead: files.length ? "Or have it printed" : "Printed to order", links: printed },
  ].filter((g) => g.links.length > 0);

  return (
    <div className={`grid gap-4 ${className}`}>
      {groups.map((group, g) => (
        <div key={group.lead}>
          <p className="mb-2 text-ink-mid">{group.lead}</p>
          <ul className="flex flex-wrap gap-2.5">
            {group.links.map((link, k) => (
              <li key={link.url}>
                <StudioOutboundLink
                  href={link.url}
                  product={product.slug}
                  platform={link.platform}
                  group={product.group}
                  kind={link.kind}
                  className={LOOK[g === 0 && k === 0 ? 0 : 1]}
                  label={studioLinkText(link, product.group)}
                  context={product.name}
                />
                {link.note && <p className="mt-1.5 max-w-[22ch] text-[1rem] text-ink-mid">{link.note}</p>}
              </li>
            ))}
          </ul>
        </div>
      ))}
    </div>
  );
}
