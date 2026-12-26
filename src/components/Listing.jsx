import { useEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { useLocation, useSearchParams } from "react-router-dom";
import { hasOptionValue } from "../data/products.js";
import { filterByQuery } from "../lib/search.js";
import { displayTitle } from "../lib/specSummary.js";
import { useDebouncedValue } from "../lib/useDebouncedValue.js";
import FilterPanel from "./FilterPanel.jsx";
import ProductCard from "./ProductCard.jsx";
import Portal from "./Portal.jsx";
import { useScrollLock } from "../lib/useScrollLock.js";

const PAGE_SIZE = 24;
// How far each visited list had been opened with "Load more", so coming back
// from a product shows the same list. Keyed by history entry.
const openedTo = new Map();

const SORTS = [
  { value: "featured", label: "Featured" },
  { value: "az", label: "A–Z" },
  { value: "options", label: "Most options" },
];

// One filtered, sorted, URL-synced product grid. Category listings and the
// all-products page are the same view with a different starting set and a
// different facet list.
export default function Listing({
  baseProducts,
  facets,
  subcategories = [],
  searchParam = "q",
  defaultSortLabel = "Featured",
  children,
}) {
  const [params, setParams] = useSearchParams();
  const { key: historyKey } = useLocation();

  const selectedFacets = useMemo(() => {
    const out = {};
    for (const facet of facets) {
      const raw = params.get(facet.id);
      if (raw) out[facet.id] = raw.split(",").filter(Boolean);
    }
    return out;
  }, [params, facets]);

  const selectedSubs = useMemo(
    () => (params.get("sub") ? params.get("sub").split(",").filter(Boolean) : []),
    [params],
  );
  const search = params.get(searchParam) ?? "";
  const debouncedSearch = useDebouncedValue(search, 200);
  const sort = params.get("sort") ?? "featured";
  const [filtersOpen, setFiltersOpen] = useState(false);
  const filterButton = useRef(null);
  useScrollLock(filtersOpen);
  useEffect(() => {
    if (!filtersOpen) return;
    const trigger = filterButton.current;
    const closeOnEscape = (event) => { if (event.key === "Escape") setFiltersOpen(false); };
    window.addEventListener("keydown", closeOnEscape);
    return () => { window.removeEventListener("keydown", closeOnEscape); trigger?.focus(); };
  }, [filtersOpen]);

  const patch = (mutate) =>
    setParams(
      (prev) => {
        mutate(prev);
        return prev;
      },
      { replace: true },
    );

  const toggleSub = (name) =>
    patch((p) => {
      const next = selectedSubs.includes(name)
        ? selectedSubs.filter((s) => s !== name)
        : [...selectedSubs, name];
      if (next.length) p.set("sub", next.join(","));
      else p.delete("sub");
    });

  const toggleFacet = (facetId, value) =>
    patch((p) => {
      const current = selectedFacets[facetId] ?? [];
      const next = current.includes(value)
        ? current.filter((v) => v !== value)
        : [...current, value];
      if (next.length) p.set(facetId, next.join(","));
      else p.delete(facetId);
    });

  const setSearch = (value) =>
    patch((p) => (value ? p.set(searchParam, value) : p.delete(searchParam)));
  const setSort = (value) =>
    patch((p) => (value === "featured" ? p.delete("sort") : p.set("sort", value)));
  // Only what this list set. On the search page "q" is the search itself.
  const clearFilters = () =>
    patch((p) => [searchParam, "sub", "sort", ...facets.map((f) => f.id)].forEach((name) => p.delete(name)));

  const activeCount =
    selectedSubs.length +
    Object.values(selectedFacets).reduce((n, v) => n + v.length, 0) +
    (search.trim() ? 1 : 0);

  const filtered = useMemo(() => {
    const query = debouncedSearch.trim().toLowerCase();
    let items = baseProducts.filter((p) => {
      if (selectedSubs.length && !selectedSubs.includes(p.subcategory)) return false;
      for (const facet of facets) {
        const values = selectedFacets[facet.id] ?? [];
        if (!values.length) continue;
        if (!values.some((value) => hasOptionValue(p, facet.key, value))) {
          return false;
        }
      }
      return true;
    });
    if (query) items = filterByQuery(items, query);

    if (sort === "az") {
      items = [...items].sort((a, b) =>
        displayTitle(a).localeCompare(displayTitle(b)),
      );
    } else if (sort === "options") {
      items = [...items].sort(
        (a, b) => (b.variants?.length ?? 0) - (a.variants?.length ?? 0),
      );
    }
    return items;
  }, [baseProducts, facets, selectedFacets, selectedSubs, debouncedSearch, sort]);

  const [visibleCount, setVisibleCount] = useState(() => openedTo.get(historyKey) ?? PAGE_SIZE);
  useEffect(() => { openedTo.set(historyKey, visibleCount); }, [historyKey, visibleCount]);
  // A new filtered set (different filters/sort/search) pages back to the
  // start — adjusted during render (React's documented pattern) rather than
  // in an effect, same approach as Search.jsx's syncedQuery.
  const [pagedFor, setPagedFor] = useState(filtered);
  if (filtered !== pagedFor) {
    setPagedFor(filtered);
    setVisibleCount(PAGE_SIZE);
  }
  const visible = filtered.slice(0, visibleCount);

  const filterProps = {
    subcategories,
    selectedSubs,
    onToggleSub: toggleSub,
    facets,
    selectedFacets,
    onToggleFacet: toggleFacet,
    search,
    onSearchChange: setSearch,
    onClear: clearFilters,
    activeCount,
  };

  return (
    <>
      <div className="grid grid-cols-1 gap-10 lg:grid-cols-[240px_1fr] lg:gap-12">
        <aside className="hidden lg:block">
          <div className="catalog-filters thin-scroll sticky top-24 max-h-[calc(100vh-8rem)] overflow-y-auto">
            <FilterPanel {...filterProps} />
          </div>
        </aside>

        <div className="min-w-0">
          <div className="listing-toolbar mb-6 flex flex-wrap items-center justify-between gap-3">
            <button
              type="button"
              ref={filterButton}
              onClick={() => setFiltersOpen(true)}
              aria-expanded={filtersOpen}
              aria-controls="catalogue-filters"
              className="flex min-h-11 w-full items-center justify-center gap-2.5 rounded-[8px] border border-seam bg-surface px-4 py-2.5 text-sm font-medium text-ink transition-colors hover:border-seam-strong sm:w-auto lg:hidden"
            >
              Filters
              {activeCount > 0 && (
                <span className="spec rounded-[4px] bg-amber px-1.5 py-0.5 text-surface">
                  {activeCount}
                </span>
              )}
            </button>

            <p className="spec hidden text-ink-muted sm:block">
              {filtered.length} of {baseProducts.length}
            </p>

            {/* Was the last native <select> in the app. Three options, so it
                reads better as the same switch the filters use than as an OS
                dropdown. */}
            <div className="flex w-full items-center gap-2.5 sm:ml-auto sm:w-auto">
              <span id="sort-label" className="spec hidden text-ink-muted sm:block">
                Sort
              </span>
              <div
                aria-labelledby="sort-label"
                className="flex w-full gap-1 rounded-[8px] border border-seam bg-surface p-1"
              >
                {SORTS.map((s) => (
                  <button
                    key={s.value}
                    type="button"
                    aria-pressed={sort === s.value}
                    onClick={() => setSort(s.value)}
                    className={`whitespace-nowrap rounded-[5px] min-h-10 flex-1 px-3 text-[13px] font-medium transition-colors ${
                      sort === s.value
                        ? "bg-amber-tint text-ink"
                        : "text-ink-muted hover:text-ink"
                    }`}
                  >
                    {s.value === "featured" ? defaultSortLabel : s.label}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {filtered.length === 0 ? (
            <div className="flex flex-col items-start gap-4 rounded-[12px] border border-dashed border-seam p-12">
              <p className="text-base text-ink">No models match these filters.</p>
              <button
                type="button"
                onClick={clearFilters}
                className="spec border-b border-amber/50 pb-0.5 text-amber transition-colors hover:border-amber"
              >
                Clear filters
              </button>
            </div>
          ) : (
            <>
              <div className="grid grid-cols-2 gap-4 sm:gap-5 lg:grid-cols-3 xl:grid-cols-4">
                {visible.map((product) => (
                  <ProductCard key={product.uid} product={product} />
                ))}
              </div>

              {visibleCount < filtered.length && (
                <div className="mt-8 flex justify-center">
                  <button
                    type="button"
                    onClick={() => setVisibleCount((n) => n + PAGE_SIZE)}
                    className="switch-btn switch-btn--ghost"
                  >
                    Load more ({filtered.length - visibleCount} left)
                  </button>
                </div>
              )}
            </>
          )}

          {children}
        </div>
      </div>

      <Portal><AnimatePresence>
        {filtersOpen && (
          <>
            <motion.div
              className="fixed inset-0 z-50 bg-ink/30 lg:hidden"
              aria-hidden="true"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setFiltersOpen(false)}
            />
            <motion.div
              id="catalogue-filters"
              role="dialog"
              aria-modal="true"
              aria-label="Product filters"
              onKeyDown={(event) => {
                if (event.key !== "Tab") return;
                const controls = [...event.currentTarget.querySelectorAll('button, input, select, a[href], [tabindex="0"]')].filter((element) => !element.disabled && element.getClientRects().length);
                const first = controls[0];
                const last = controls.at(-1);
                if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last?.focus(); }
                else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first?.focus(); }
              }}
              className="thin-scroll fixed inset-x-0 bottom-0 z-50 max-h-[86vh] overflow-y-auto rounded-t-[16px] border-t border-seam bg-paper p-6 lg:hidden"
              initial={{ y: "100%" }}
              animate={{ y: 0 }}
              exit={{ y: "100%" }}
              transition={{ type: "tween", duration: 0.28, ease: [0.16, 1, 0.3, 1] }}
            >
              <div className="mb-7 flex items-center justify-between border-b border-seam pb-4">
                <h3 className="nameplate text-xl text-ink">Filters</h3>
                <button
                  type="button"
                  autoFocus
                  onClick={() => setFiltersOpen(false)}
                  className="spec rounded-[7px] bg-ink px-4 py-2 text-surface"
                >
                  Show {filtered.length}
                </button>
              </div>
              <FilterPanel {...filterProps} />
            </motion.div>
          </>
        )}
      </AnimatePresence></Portal>
    </>
  );
}
