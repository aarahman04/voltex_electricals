import { useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { facetsFor, searchProducts } from "../data/products.js";
import { PUBLISHED, categoryPath } from "../data/taxonomy.js";
import Listing from "../components/Listing.jsx";
import { usePageMeta } from "../lib/usePageMeta.js";

export default function Search() {
  const [params, setParams] = useSearchParams();
  const query = params.get("q") ?? "";
  usePageMeta(query ? `Search: ${query}` : "Search");
  const [draft, setDraft] = useState(query);
  // A new search fired from elsewhere (header pill, hero) while already on
  // this page updates the URL but not this local draft — adjust it during
  // render (React's documented pattern) rather than in an effect, so there's
  // no extra render pass and no risk of clobbering an in-progress edit.
  const [syncedQuery, setSyncedQuery] = useState(query);
  if (query !== syncedQuery) {
    setSyncedQuery(query);
    setDraft(query);
  }

  const { items: results, closest } = useMemo(
    () => (query.trim().length >= 2 ? searchProducts(query) : { items: [], closest: false }),
    [query],
  );
  // Filters come from the results, so every choice leads somewhere.
  const facets = useMemo(() => {
    const categories = new Set(results.map((p) => p.category));
    return facetsFor(results, categories.size === 1 ? [...categories][0] : null);
  }, [results]);

  const submit = (e) => {
    e.preventDefault();
    // Starts clean: filters from the last search don't carry over.
    setParams(draft.trim() ? { q: draft.trim() } : {});
  };

  return (
    <div className="site-width py-8 sm:py-12">
      <header className="page-heading mb-10">
        <p className="spec mb-3 text-amber">Search</p>
        <h1 className="nameplate mb-6 text-4xl sm:text-5xl">Find your next essential.</h1>
        <form onSubmit={submit} className="flex max-w-xl items-center gap-3 rounded-[10px] border border-seam bg-surface px-4 transition-shadow focus-within:border-amber focus-within:shadow-[0_0_0_4px_rgba(238,122,27,0.12)]">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="shrink-0 text-ink-muted">
            <circle cx="11" cy="11" r="7" />
            <path strokeLinecap="round" d="m20 20-3.5-3.5" />
          </svg>
          <input
            type="search"
            aria-label="Search products"
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            placeholder="Model, brand, type — “Atomberg 1200mm”"
            className="h-14 min-w-0 w-full bg-transparent text-[15px] text-ink outline-none placeholder:text-ink-muted/60"
          />
          <button type="submit" className="switch-btn shrink-0 !py-2 text-sm">
            Search
          </button>
        </form>
        {query.trim().length >= 2 && (
          <p className="spec mt-4 text-ink-muted">
            {closest
              ? `Nothing matches all of “${query.trim()}”. Showing the ${results.length} closest.`
              : `${results.length} ${results.length === 1 ? "result" : "results"} for “${query.trim()}”`}
          </p>
        )}
      </header>

      {query.trim().length < 2 ? (
        <p className="text-sm text-ink-muted">
          Type at least two characters. You can search product names, model
          codes, brands and types.
        </p>
      ) : results.length === 0 ? (
        <div className="text-sm text-ink-muted">
          <p>Nothing matches “{query.trim()}”. Try fewer words, or browse:</p>
          <div className="mt-4 flex flex-wrap gap-2">
            {PUBLISHED.map((name) => <Link key={name} to={categoryPath(name)} className="switch-btn switch-btn--ghost text-sm">{name}</Link>)}
          </div>
        </div>
      ) : (
        <Listing key={query} baseProducts={results} facets={facets} searchParam="within" defaultSortLabel="Best match" />
      )}
    </div>
  );
}
