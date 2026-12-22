"use client";

import { SlidersHorizontal, X } from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { Suspense, useCallback, useEffect, useMemo, useRef, useState } from "react";

import { CatalogBookCard } from "./catalog-book-card";
import { CatalogListRow } from "./catalog-list-row";
import { availableSorts, effectiveSort, sortBooks } from "./catalog-sort";
import {
  CatalogToolbar,
  type SortOption,
  type ViewMode,
} from "./catalog-toolbar";
import { type CatalogItem, collectionsOf } from "./catalog-item";
import { FilterSidebar } from "./filter-sidebar";
import { useOverlay } from "@/lib/overlay/use-overlay";
import { Pagination } from "./pagination";
import { QuickView } from "./quick-view";

const PAGE_SIZE = 12; // 4 cols × 3 rows — larger cards, fuller catalog page (Issue 3)

const VALID_SORTS: ReadonlyArray<SortOption> = [
  "newest",
  "price-low",
  "price-high",
  "rating",
];
const VALID_VIEWS: ReadonlyArray<ViewMode> = ["grid", "list"];

/**
 * The single source of truth for the catalog's interactive state.
 *
 * Phase 2.F — URL-synced filters. Every interactive surface writes to
 * the URL via `router.replace`; the address bar is read by `<AddressReader>`
 * (below), which hands what it says to the shell; browser back/forward stays
 * in sync because the URL is authoritative. A refresh restores everything; a
 * shared link lands on the same filtered view; the back button rewinds filter
 * history one step at a time.
 *
 * The shell itself does NOT call `useSearchParams`. That hook makes the nearest
 * Suspense boundary render on the client only, and while the shell called it
 * the whole catalogue — every card, every link to a book — was missing from the
 * server's HTML: a crawler without JavaScript, a link preview, a phone before
 * hydration all saw an empty panel, and the first cover was not even requested
 * until the script had run (LCP 5.9 s on a throttled phone). The server now
 * renders the default view (newest first, page one, grid) and a reader that
 * renders nothing applies the address once the browser has it.
 *
 * Phase 2.I fold-in — the "Showing X-Y of 50,231" sahte global label
 * is gone; the toolbar now reflects the real catalog size.
 *
 * The page (`src/app/books/(index)/page.tsx`) stays a Server Component that
 * fetches `listPublishedBooks()` at SSG/ISR time and passes the baked-in
 * array as a prop here. Page classification stays `○ Static + ISR 1h` —
 * URL params only affect the client view, never the SSG payload.
 */

// URL param keys — kept short for shareable URLs.
const URL_KEYS = {
  query: "q",
  categories: "cat",
  formats: "fmt",
  rating: "r",
  sort: "sort",
  view: "view",
  page: "page",
} as const;

interface CatalogState {
  searchQuery: string;
  selectedCategories: Set<string>;
  selectedFormats: Set<string>;
  minRating: number;
  sortBy: SortOption;
  viewMode: ViewMode;
  currentPage: number;
}

const DEFAULT_STATE: CatalogState = {
  searchQuery: "",
  selectedCategories: new Set(),
  selectedFormats: new Set(),
  minRating: 0,
  sortBy: "newest",
  viewMode: "grid",
  currentPage: 1,
};

/**
 * Parse a `URLSearchParams` snapshot into a `CatalogState`, falling back
 * to defaults for any missing / malformed key. The catalog accepts
 * arbitrary URLs gracefully — `/books?p=hello` ignores `hello` rather
 * than throwing.
 */
function readStateFromParams(params: URLSearchParams): CatalogState {
  const categoriesParam = params.get(URL_KEYS.categories);
  const formatsParam = params.get(URL_KEYS.formats);
  const ratingParam = params.get(URL_KEYS.rating);
  const sortParam = params.get(URL_KEYS.sort);
  const viewParam = params.get(URL_KEYS.view);
  const pageParam = params.get(URL_KEYS.page);

  const ratingNum = ratingParam ? Number(ratingParam) : NaN;
  const pageNum = pageParam ? Number(pageParam) : NaN;

  const sort = (VALID_SORTS as readonly string[]).includes(sortParam ?? "")
    ? (sortParam as SortOption)
    : DEFAULT_STATE.sortBy;
  const view = (VALID_VIEWS as readonly string[]).includes(viewParam ?? "")
    ? (viewParam as ViewMode)
    : DEFAULT_STATE.viewMode;

  return {
    searchQuery: params.get(URL_KEYS.query) ?? "",
    selectedCategories: new Set(
      categoriesParam ? categoriesParam.split(",").filter(Boolean) : [],
    ),
    selectedFormats: new Set(
      formatsParam ? formatsParam.split(",").filter(Boolean) : [],
    ),
    minRating:
      Number.isFinite(ratingNum) && ratingNum >= 0 && ratingNum <= 5
        ? ratingNum
        : 0,
    sortBy: sort,
    viewMode: view,
    currentPage:
      Number.isFinite(pageNum) && pageNum >= 1 ? Math.floor(pageNum) : 1,
  };
}

/**
 * Serialize a `CatalogState` into URL query params, omitting any key that
 * matches the default value so the URL stays short. `/books` (no params)
 * is the canonical "no filters" URL.
 */
function writeStateToParams(state: CatalogState): URLSearchParams {
  const next = new URLSearchParams();
  if (state.searchQuery) next.set(URL_KEYS.query, state.searchQuery);
  if (state.selectedCategories.size > 0) {
    next.set(URL_KEYS.categories, Array.from(state.selectedCategories).join(","));
  }
  if (state.selectedFormats.size > 0) {
    next.set(URL_KEYS.formats, Array.from(state.selectedFormats).join(","));
  }
  if (state.minRating !== 0) {
    next.set(URL_KEYS.rating, String(state.minRating));
  }
  if (state.sortBy !== DEFAULT_STATE.sortBy) {
    next.set(URL_KEYS.sort, state.sortBy);
  }
  if (state.viewMode !== DEFAULT_STATE.viewMode) {
    next.set(URL_KEYS.view, state.viewMode);
  }
  if (state.currentPage !== 1) {
    next.set(URL_KEYS.page, String(state.currentPage));
  }
  return next;
}

/**
 * Tells the shell what the address bar says, and says it again whenever it
 * changes from outside (browser back/forward, a link with a query). It renders
 * nothing — so the only part of the page that has to wait for the browser is a
 * component with no output — and it sits under its own `<Suspense>` for the
 * reason in the shell's comment above.
 */
function AddressReader({ onQuery }: { onQuery: (query: string) => void }) {
  const searchParams = useSearchParams();
  const query = searchParams?.toString() ?? "";
  useEffect(() => {
    onQuery(query);
  }, [query, onQuery]);
  return null;
}

export function CatalogShell({
  books,
  priorityCovers = true,
}: {
  books: CatalogItem[];
  /**
   * Whether the first row's covers are the page's first screen, and so worth
   * preloading. False on /books, where the spiral library stands above the
   * grid: there the four preloads took 345 kB of a slow phone link from the
   * page's own scripts (measured 2026-10-22, 1.6 Mbps).
   */
  priorityCovers?: boolean;
}) {
  const router = useRouter();
  const pathname = usePathname();

  // The server and the first client render agree on the default view. A fresh
  // object, not a shared constant: its Sets are this visitor's to change.
  const [state, setState] = useState<CatalogState>(() => readStateFromParams(new URLSearchParams()));

  // What the address bar holds, as far as this component knows: "" until the
  // reader reports, then the URL's own query, then every write it makes. A change
  // that did not come from a write (browser back/forward) differs from it and is
  // adopted; compared as a serialized string so it cannot loop with the writer.
  const lastWrittenQuery = useRef<string>("");
  const adoptQuery = useCallback((query: string) => {
    if (query === lastWrittenQuery.current) return;
    lastWrittenQuery.current = query;
    setState(readStateFromParams(new URLSearchParams(query)));
  }, []);

  // Write state → URL whenever state changes. Search input is debounced
  // (300ms) so typing doesn't pollute history. Everything else commits
  // immediately because filter clicks are deliberate.
  const writeUrl = useCallback(
    (next: CatalogState) => {
      const params = writeStateToParams(next);
      const queryString = params.toString();
      // The address already says this, so there is nothing to write. Without
      // the guard every visit fired a `router.replace` to the page it was
      // already on ~300 ms after mounting: a needless server round trip, and
      // one that could undo a navigation the visitor had just started — when
      // that fetch is aborted by leaving the page, Next falls back to a browser
      // navigation to THIS page (Firefox: a hard navigation away landed back on
      // /books). `lastWrittenQuery` is what the address holds: it starts as the
      // URL's own query and follows every write and every outside change.
      if (queryString === lastWrittenQuery.current) return;
      lastWrittenQuery.current = queryString;
      const url = queryString ? `${pathname}?${queryString}` : pathname;
      router.replace(url, { scroll: false });
    },
    [pathname, router],
  );

  const debouncedSearchWrite = useRef<ReturnType<typeof setTimeout> | null>(
    null,
  );
  useEffect(() => {
    if (debouncedSearchWrite.current) clearTimeout(debouncedSearchWrite.current);
    debouncedSearchWrite.current = setTimeout(() => {
      writeUrl(state);
    }, 300);
    return () => {
      if (debouncedSearchWrite.current) clearTimeout(debouncedSearchWrite.current);
    };
    // The writer is debounced via this single effect; we re-run on every
    // state change so search typing collapses into one URL write.
  }, [state, writeUrl]);

  /* -------------------------------- filters ------------------------------ */
  // Only the sorts that order something are offered, and a link that asks for
  // one that is not (e.g. `?sort=rating` while nothing has been reviewed) gets
  // the default order rather than a dropdown with no matching option.
  const sorts = useMemo(() => availableSorts(books), [books]);
  const sortBy = effectiveSort(state.sortBy, books);

  const filtered = useMemo(() => {
    const needle = state.searchQuery.trim().toLowerCase();
    const arr = books.filter((b) => {
      if (needle && !b.title.toLowerCase().includes(needle)) return false;
      // Every collection the book is in, as the sidebar counts them — not only
      // its first by name (see `CatalogItem.categories`).
      if (
        state.selectedCategories.size &&
        !collectionsOf(b).some((c) => state.selectedCategories.has(c))
      ) {
        return false;
      }
      if (
        state.selectedFormats.size &&
        !b.formats.some((f) => state.selectedFormats.has(f))
      ) {
        return false;
      }
      if (state.minRating && b.rating < state.minRating) return false;
      return true;
    });

    return sortBooks(arr, sortBy);
  }, [books, state, sortBy]);

  /* ----------------------------- pagination ----------------------------- */
  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const safePage = Math.min(state.currentPage, totalPages);
  const pageStart = (safePage - 1) * PAGE_SIZE;
  const pageEnd = pageStart + PAGE_SIZE;
  const visible = filtered.slice(pageStart, pageEnd);

  /* ------------------------- filter handler helpers --------------------- */
  // Every filter change resets pagination to page 1 — without this the
  // user would land on page 5 after toggling a category that only has 8
  // matches, see an empty page, and be confused.
  const togglerForSetKey = (key: "selectedCategories" | "selectedFormats") => {
    return (name: string) => {
      setState((prev) => {
        const next = new Set(prev[key]);
        if (next.has(name)) next.delete(name);
        else next.add(name);
        return { ...prev, [key]: next, currentPage: 1 };
      });
    };
  };

  const onSearchChange = (q: string) =>
    setState((s) => ({ ...s, searchQuery: q, currentPage: 1 }));
  const onToggleCategory = togglerForSetKey("selectedCategories");
  const onToggleFormat = togglerForSetKey("selectedFormats");
  const onMinRatingChange = (v: number) =>
    setState((s) => ({ ...s, minRating: v, currentPage: 1 }));
  const onSortChange = (s: SortOption) =>
    setState((prev) => ({ ...prev, sortBy: s, currentPage: 1 }));
  const onViewChange = (v: ViewMode) =>
    setState((s) => ({ ...s, viewMode: v }));
  const onPageChange = (p: number) =>
    setState((s) => ({
      ...s,
      currentPage: Math.max(1, Math.min(p, totalPages)),
    }));
  const onResetAll = () =>
    setState({
      ...DEFAULT_STATE,
      // Replace the Sets with fresh instances so React picks up the change.
      selectedCategories: new Set(),
      selectedFormats: new Set(),
    });

  /* ------------------------- mobile filter sheet ------------------------- */
  /*
   * Below `lg:` the sidebar used to sit in normal flow ABOVE the results: on
   * the Redmi the first book cover was 1053px down — a screen and a half of
   * hero and filter controls before a single product, for a catalogue of 15.
   * The same <FilterSidebar> instance is now presented as a sheet on demand,
   * so filter state stays in one place.
   *
   * `lg:contents` on the wrapper is what keeps desktop untouched: at desktop
   * the wrapper generates no box at all, so <aside> remains a direct child of
   * the grid and its `lg:sticky lg:top-24 lg:self-start` behaves exactly as
   * before. Re-parenting it would have broken that.
   */
  const [filtersOpen, setFiltersOpen] = useState(false);

  /**
   * Quick View. Held here rather than inside each card so exactly one modal
   * can ever be open, and so the card stays a cheap, purely presentational
   * component that renders a real link.
   */
  const [quickBook, setQuickBook] = useState<CatalogItem | null>(null);

  const activeFilterCount =
    state.selectedCategories.size +
    state.selectedFormats.size +
    (state.minRating > 0 ? 1 : 0) +
    (state.searchQuery.trim() ? 1 : 0);

  // The filter sheet is the sidebar itself, restyled as a sheet below `lg`, so
  // it cannot be portaled (it would have to be rendered twice). It still gets
  // the shared overlay behaviour — counted scroll lock, Escape on the top
  // overlay only, focus moved in / trapped / returned — from the same hook the
  // `Dialog` uses. Two options differ from a portaled dialog:
  //   - `inertBackground: false` — the sheet lives INSIDE the app tree, so
  //     making the app inert would make the sheet inert too.
  //   - `history: false` — choosing a filter writes the URL with
  //     `router.replace`, which replaces the history entry the overlay would
  //     have pushed; Back would then rewind a filter instead of closing the
  //     sheet. The sheet has Close, "Show N books", Escape and the backdrop.
  const filtersPanelRef = useRef<HTMLDivElement | null>(null);
  useOverlay({
    open: filtersOpen,
    onClose: () => setFiltersOpen(false),
    panelRef: filtersPanelRef,
    inertBackground: false,
    history: false,
  });

  /* --------------------------------- render ----------------------------- */
  return (
    <div className="mx-auto grid max-w-[1440px] gap-8 px-4 pb-24 sm:px-6 lg:grid-cols-[300px_minmax(0,_1fr)] lg:gap-12">
      <Suspense fallback={null}>
        <AddressReader onQuery={adoptQuery} />
      </Suspense>

      {/* Filters trigger — phone and tablet only. */}
      <button
        type="button"
        onClick={() => setFiltersOpen(true)}
        aria-expanded={filtersOpen}
        aria-controls="catalog-filters"
        aria-haspopup="dialog"
        className="home-glass inline-flex h-11 w-full items-center justify-center gap-2 rounded-full border border-white/[0.08] text-sm font-medium text-fg-hi transition-colors hover:border-emerald-bright/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-bright/50 lg:hidden"
      >
        <SlidersHorizontal aria-hidden className="h-4 w-4" />
        Filters
        {activeFilterCount > 0 && (
          <span className="ml-1 inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-emerald-bright px-1.5 text-[12px] font-semibold text-[#032015]">
            {activeFilterCount}
          </span>
        )}
      </button>

      {/* Backdrop — sheet only. */}
      {filtersOpen && (
        <div
          aria-hidden
          onClick={() => setFiltersOpen(false)}
          className="fixed inset-0 z-[60] bg-black/70 backdrop-blur-sm lg:hidden"
        />
      )}

      {/* Sidebar. `lg:contents` dissolves this wrapper at desktop. */}
      <div
        ref={filtersPanelRef}
        id="catalog-filters"
        role={filtersOpen ? "dialog" : undefined}
        aria-modal={filtersOpen ? true : undefined}
        aria-label={filtersOpen ? "Filters" : undefined}
        tabIndex={filtersOpen ? -1 : undefined}
        className={`${
          filtersOpen
            ? "fixed inset-x-0 bottom-0 top-16 z-[70] overflow-y-auto overscroll-contain rounded-t-[24px] border-t border-white/[0.08] bg-[#0a1410] p-4 pb-[calc(1rem+env(safe-area-inset-bottom))]"
            : "hidden"
        } lg:contents`}
      >
        {/* Close only — FilterSidebar renders its own "Filters / Reset all"
            header, and two of them read as a mistake. The dialog is named by
            aria-label instead. */}
        {filtersOpen && (
          <div className="mb-2 flex justify-end lg:hidden">
            <button
              type="button"
              onClick={() => setFiltersOpen(false)}
              aria-label="Close filters"
              className="flex h-11 w-11 items-center justify-center rounded-full border border-white/[0.08] bg-white/[0.03] text-fg-mid transition-colors hover:text-fg-hi focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-bright/50"
            >
              <X aria-hidden className="h-5 w-5" />
            </button>
          </div>
        )}
        <FilterSidebar
          allBooks={books}
          searchQuery={state.searchQuery}
          selectedCategories={state.selectedCategories}
          selectedFormats={state.selectedFormats}
          minRating={state.minRating}
          onSearchChange={onSearchChange}
          onToggleCategory={onToggleCategory}
          onToggleFormat={onToggleFormat}
          onMinRatingChange={onMinRatingChange}
          onResetAll={onResetAll}
        />
        {filtersOpen && (
          <button
            type="button"
            onClick={() => setFiltersOpen(false)}
            className="home-cta-primary mt-4 inline-flex h-12 w-full items-center justify-center rounded-full text-sm font-semibold lg:hidden"
          >
            Show {filtered.length} {filtered.length === 1 ? "book" : "books"}
          </button>
        )}
      </div>

      {/* Main content */}
      <section className="min-w-0">
        <CatalogToolbar
          startIndex={visible.length === 0 ? 0 : pageStart + 1}
          endIndex={pageStart + visible.length}
          totalDisplayed={filtered.length}
          // Phase 2.I fold-in — the previous "50,231" sahte marketing
          // label is gone. We always show the real total catalog size
          // (the input `books` length) when no filters are active, and
          // the filtered count otherwise.
          totalGlobal={
            filtered.length === books.length
              ? books.length.toLocaleString("en-US")
              : filtered.length.toLocaleString("en-US")
          }
          sortBy={sortBy}
          sorts={sorts}
          viewMode={state.viewMode}
          onSortChange={onSortChange}
          onViewChange={onViewChange}
        />

        {/* Grid / list */}
        {books.length === 0 ? (
          <CatalogEmpty />
        ) : visible.length === 0 ? (
          <EmptyResults onReset={onResetAll} />
        ) : state.viewMode === "grid" ? (
          <ul data-catalog-grid className="mt-8 grid grid-cols-2 gap-5 sm:grid-cols-3 sm:gap-6 lg:grid-cols-3 xl:grid-cols-4">
            {visible.map((book, index) => (
              <li key={book.id} className="min-w-0">
                {/* The first row is above the fold; those four covers are
                    loaded eagerly so the catalogue never shows an empty
                    frame where a cover exists — unless the page put
                    something else on its first screen (`priorityCovers`). */}
                <CatalogBookCard
                  book={book}
                  priority={priorityCovers && index < 4}
                  onQuickView={setQuickBook}
                />
              </li>
            ))}
          </ul>
        ) : (
          <ul data-catalog-grid className="mt-8 flex flex-col gap-3 sm:gap-4">
            {visible.map((book) => (
              <li key={book.id}>
                <CatalogListRow book={book} onQuickView={setQuickBook} />
              </li>
            ))}
          </ul>
        )}

        {/* Quick View. One instance for the whole grid. */}
        {/* Keyed by slug: opening a different book remounts the panel, so
            its selected edition and preview page reset without an effect. */}
        <QuickView
          key={quickBook?.slug ?? "quick-view-closed"}
          book={quickBook}
          onClose={() => setQuickBook(null)}
        />

        {/* Pagination */}
        <div className="mt-14">
          <Pagination
            currentPage={safePage}
            totalPages={totalPages}
            onPageChange={onPageChange}
          />
        </div>
      </section>
    </div>
  );
}

/* -------------------------------------------------------------------------- */
/* Empty-results state — shown when filters yield zero matches                */
/* -------------------------------------------------------------------------- */

/**
 * Nothing is published yet — distinct from "your filters matched nothing".
 * Offering a "reset filters" button when the catalog itself is empty sends
 * the reader in a circle, so this state offers the newsletter instead.
 */
function CatalogEmpty() {
  return (
    <div className="home-glass mt-10 rounded-2xl px-8 py-10 sm:py-16 text-center">
      <p className="font-serif text-xl text-fg-hi">
        The first editions are still at the press.
      </p>
      <p className="mx-auto mt-3 max-w-md text-sm leading-relaxed text-fg-soft">
        Valice Press publishes a small number of carefully made books rather
        than a large number of quick ones. Nothing is listed here yet.
      </p>
      <Link
        href="/#newsletter"
        className="home-cta-secondary mt-7 inline-flex h-10 items-center rounded-full px-5 text-sm font-medium"
      >
        Hear when the first one ships
      </Link>
    </div>
  );
}

function EmptyResults({ onReset }: { onReset: () => void }) {
  return (
    <div className="home-glass mt-10 rounded-2xl px-8 py-10 sm:py-16 text-center">
      <p className="font-serif text-xl text-fg-hi">
        No books match these filters.
      </p>
      <p className="mt-2 text-sm text-fg-soft">
        Try widening the price range, or clear the filters to start over.
      </p>
      <button
        type="button"
        onClick={onReset}
        className="home-cta-secondary mt-7 inline-flex h-10 items-center rounded-full px-5 text-sm font-medium"
      >
        Reset filters
      </button>
    </div>
  );
}
