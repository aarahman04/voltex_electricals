import { useDeferredValue, useMemo } from "react";
import { catalog } from "../../data/catalog.js";
import { search } from "../search.js";
import { adminCatalogue } from "./catalogue.js";

// Everything that can go on an invoice: the website's products, ones added in
// the admin a moment ago, and items typed by hand on earlier invoices.
export function useProductSearch(state, items, query) {
  const wanted = useDeferredValue(query).trim();
  const products = useMemo(() => {
    const removed = new Set((state.curation?.removed ?? []).map((p) => p.uid));
    // Newest first, so a product just added is easy to find.
    const all = adminCatalogue(state, catalog).filter((p) => !removed.has(p.uid));
    return [...all.filter((p) => p.uid.startsWith("admin--")).reverse(), ...all.filter((p) => !p.uid.startsWith("admin--"))];
  }, [state]);
  const typed = useMemo(() => [...items.values()].filter((line) => !line.uid).map((line) => ({ line, title: line.description, variants: [{ sku: line.code }] })), [items]);
  const found = useMemo(() => {
    if (wanted) return search(products, wanted);
    // Nothing typed yet: products sold before come first.
    const sold = new Set([...items.values()].map((line) => line.uid));
    const before = products.filter((p) => sold.has(p.uid));
    return { items: before.length ? [...before, ...products.filter((p) => !sold.has(p.uid))] : products };
  }, [products, wanted, items]);
  const own = useMemo(() => {
    if (!wanted) return typed.slice(0, 5);
    const near = search(typed, wanted);
    return near.closest ? [] : near.items;
  }, [typed, wanted]);
  return { products: found.items, closest: found.closest, own, ready: wanted === query.trim() };
}
