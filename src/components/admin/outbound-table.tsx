import type { Stat } from "@/lib/admin/stat";
import type { OutboundOverview, OutboundRow } from "@/lib/db/queries/admin-overview";
import { PLATFORM_NAME, STUDIO } from "@/lib/studio";

const SHOPS = [...Object.entries(PLATFORM_NAME), ["amazon", "Amazon"]] as const;
const STUDIO_NAMES = new Map([...STUDIO.products, ...STUDIO.bundles].map((thing) => [thing.slug, thing.name]));

/** A slug the lists no longer know keeps its own words: a product that was taken down still had its clicks. */
function nameOf(row: OutboundRow): string {
  if (row.slug === null) return "Not named";
  if (row.kind === "book") return row.title ?? row.slug;
  if (row.slug === "shop") return "The shop itself";
  return STUDIO_NAMES.get(row.slug) ?? row.slug;
}

/** Which product sent how many people to which shop. */
export function OutboundTable({ stat }: { stat: Stat<OutboundOverview> }) {
  const shops = stat.state === "ok" ? SHOPS.map(([key, name]) => ({ key, name, total: stat.value.rows.reduce((n, r) => n + (r.byShop[key] ?? 0), 0) })) : [];
  return (
    <div className="rounded-2xl border border-ink/[0.06]" data-stat="Sent to a shop" data-state={stat.state}>
      {stat.state !== "ok" ? (
        <p className="p-5 text-[13px] text-fg-soft">{stat.state === "unavailable" ? stat.reason : stat.message}</p>
      ) : stat.value.rows.length === 0 ? (
        <p className="p-5 text-[13px] text-fg-soft">Nobody followed a link to a shop in this window.</p>
      ) : (
        // Wider than a phone, and nothing in it takes the focus: the box itself does, so that the arrow keys can move it.
        <div role="region" aria-label="Clicks by product and shop" tabIndex={0} className="overflow-x-auto rounded-2xl">
          <table className="w-full min-w-[640px] text-left text-[13px]">
            <caption className="sr-only">Clicks by product and shop</caption>
            <thead className="border-b border-ink/[0.07] text-[12px] text-fg-soft">
              <tr>
                <th scope="col" className="px-4 py-3 font-medium">Product</th>
                {shops.map((shop) => (
                  <th key={shop.key} scope="col" className="px-4 py-3 text-right font-medium">
                    {shop.name}
                  </th>
                ))}
                <th scope="col" className="px-4 py-3 text-right font-medium">All</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-ink/[0.04]">
              {stat.value.rows.map((row) => (
                <tr key={`${row.kind} ${row.slug}`}>
                  <th scope="row" className="px-4 py-2.5 font-normal text-fg-hi">
                    {nameOf(row)}
                    {row.kind === "book" && <span className="text-fg-soft"> (book)</span>}
                  </th>
                  {shops.map((shop) => (
                    <td key={shop.key} className="px-4 py-2.5 text-right tabular-nums text-fg-mid">
                      {row.byShop[shop.key]?.toLocaleString("en-US") ?? ""}
                    </td>
                  ))}
                  <td className="px-4 py-2.5 text-right tabular-nums text-fg-hi">{row.total.toLocaleString("en-US")}</td>
                </tr>
              ))}
            </tbody>
            <tfoot className="border-t border-ink/[0.07] text-fg-hi">
              <tr>
                <th scope="row" className="px-4 py-2.5 font-medium">All</th>
                {shops.map((shop) => (
                  <td key={shop.key} className="px-4 py-2.5 text-right tabular-nums">
                    {shop.total.toLocaleString("en-US")}
                  </td>
                ))}
                <td className="px-4 py-2.5 text-right tabular-nums">{stat.value.total.toLocaleString("en-US")}</td>
              </tr>
            </tfoot>
          </table>
        </div>
      )}
    </div>
  );
}
