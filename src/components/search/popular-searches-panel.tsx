import Link from "next/link";
import { ArrowUpRight, TrendingUp } from "lucide-react";

import type { CatalogItem } from "@/components/catalog/catalog-item";

/**
 * Left panel — Popular searches.
 *
 * Per the brief: header with tiny trending icon + 5 list rows. Each row:
 *   - mini CSS-rendered book cover (LEFT)
 *   - title + author (CENTER)
 *   - emerald search count (RIGHT — strictly accent color `#16c784`)
 *   - circular arrow (FAR RIGHT)
 *
 * No harsh separators between rows — soft glow dividers instead.
 * Clicking a row navigates to `/search?q=<title>`.
 */
export function PopularSearchesPanel({ picks }: { picks: CatalogItem[] }) {
  // Phase 2.J removed the fake "12.4K searches" counts (analytics we do not
  // collect). This pass removed the rest of the fiction: the five rows were
  // hard-coded bestsellers by other publishers, each linking to a search
  // that returns nothing. The list now shows real published titles, and
  // renders nothing at all when there are none.
  if (picks.length === 0) return null;

  const popular = picks.slice(0, 5);
  const coverFor = (book: CatalogItem) => book.cover;

  return (
    <div className="home-glass relative overflow-hidden rounded-[28px] p-6 sm:p-7">
      {/* Top emerald edge line */}
      <div
        aria-hidden
        className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-glow/40 to-transparent"
      />

      {/* Header */}
      <header className="flex items-center gap-2.5">
        <span className="flex h-7 w-7 items-center justify-center rounded-lg border border-glow-deep/30 bg-glow-deep/10 text-glow shadow-[0_0_12px_-2px_rgb(var(--vp-glow)/0.4)]">
          <TrendingUp aria-hidden className="h-3.5 w-3.5" strokeWidth={2.2} />
        </span>
        <h2 className="font-serif text-[18px] font-medium text-fg-hi">
          Popular searches
        </h2>
      </header>

      {/* List */}
      <ul className="mt-5">
        {popular.map((p, i) => {
          const cover = coverFor(p);
          return (
            <li key={p.slug}>
              <Link
                href={`/search?q=${encodeURIComponent(p.title)}`}
                className="group flex items-center gap-4 rounded-xl px-2 py-3 transition-colors hover:bg-ink/[0.025]"
              >
                {/* Mini cover */}
                <div
                  className="relative h-12 w-9 flex-shrink-0 overflow-hidden rounded-md shadow-[0_4px_10px_-4px_rgba(0,0,0,0.6)]"
                  style={{ background: cover.gradient }}
                >
                  {/* Cover corner glow */}
                  <div
                    aria-hidden
                    className="absolute -right-2 -top-2 h-6 w-6 rounded-full opacity-60"
                    style={{
                      background: `radial-gradient(circle, ${cover.accent}55 0%, transparent 70%)`,
                    }}
                  />
                  {/* Right-edge highlight */}
                  <div
                    aria-hidden
                    className="absolute right-0 top-[2px] bottom-[2px] w-[1.5px]"
                    style={{
                      background:
                        "linear-gradient(180deg, rgba(255,255,255,0.18) 0%, rgba(255,255,255,0.04) 50%, rgba(255,255,255,0.14) 100%)",
                    }}
                  />
                </div>

                {/* Title + author */}
                <div className="min-w-0 flex-1">
                  <p className="truncate font-serif text-[15px] font-medium leading-tight text-fg-hi transition-colors group-hover:text-glow">
                    {p.title}
                  </p>
                  <p className="mt-0.5 truncate text-[12px] lg:text-[11px] text-fg-soft">
                    {p.author}
                  </p>
                </div>

                {/* Phase 2.J — search-count badge removed (was sahte
                    marketing data). The list reads cleanly without it. */}

                {/* Arrow */}
                <span
                  aria-hidden
                  className="flex h-7 w-7 flex-shrink-0 items-center justify-center rounded-full border border-ink/[0.06] bg-ink/[0.02] text-fg-soft transition-all group-hover:border-glow/40 group-hover:bg-glow/10 group-hover:text-glow"
                >
                  <ArrowUpRight className="h-3.5 w-3.5" strokeWidth={2} />
                </span>
              </Link>

              {/* Soft glow divider — hidden on last row */}
              {i < popular.length - 1 && (
                <div
                  aria-hidden
                  className="pointer-events-none mx-auto h-px w-[92%] bg-gradient-to-r from-transparent via-ink/[0.05] to-transparent"
                />
              )}
            </li>
          );
        })}
      </ul>
    </div>
  );
}
