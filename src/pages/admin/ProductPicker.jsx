import { useDeferredValue, useMemo, useState } from "react";
import { catalog } from "../../data/catalog.js";
import { adminCatalogue, shopPrice } from "../../lib/admin/catalogue.js";
import { blankLine, productLine } from "../../lib/admin/invoice.js";
import { formatPrice } from "../../lib/price.js";
import { search } from "../../lib/search.js";
import Photo from "./Photo.jsx";
import Sheet from "./Sheet.jsx";

export default function ProductPicker({ state, bill, onCustom, onClose }) {
  const [query, setQuery] = useState("");
  const [shown, setShown] = useState(30);
  const wanted = useDeferredValue(query);
  const products = useMemo(() => {
    const removed = new Set((state.curation?.removed ?? []).map((p) => p.uid));
    return adminCatalogue(state, catalog).filter((p) => !removed.has(p.uid));
  }, [state]);
  // Items typed by hand on earlier invoices, newest first, so cables and lugs
  // that aren't on the website only have to be typed once.
  const typed = useMemo(() => {
    const seen = new Map();
    for (const line of bill.saved.flatMap((item) => item.lines)) if (!line.uid && line.description && !seen.has(line.description)) seen.set(line.description, { ...line, title: line.description, variants: [{ sku: line.code }] });
    return [...seen.values()];
  }, [bill.saved]);
  const { items: matches, closest } = useMemo(() => (wanted.trim() ? search(products, wanted) : { items: products }), [products, wanted]);
  const typedMatches = useMemo(() => {
    if (!wanted.trim()) return typed.slice(0, 5);
    const found = search(typed, wanted);
    return found.closest ? [] : found.items;
  }, [typed, wanted]);
  const count = bill.invoice.lines.length;
  return <Sheet title="Add products" onClose={onClose} footer={<button className="switch-btn" onClick={onClose}>Done{count > 0 && ` · ${count} ${count === 1 ? "item" : "items"} added`}</button>}>
    <div className="invoice-search"><input type="search" enterKeyHint="search" aria-label="Search products" placeholder="Search: havells fan, 9w bulb…" value={query} onChange={(e) => { setQuery(e.target.value); setShown(30); }} /></div>
    <button className="admin-button invoice-custom" onClick={() => onCustom(blankLine({ description: query.trim() }))}>{query.trim() ? `+ Add “${query.trim()}” as your own item` : "+ Type an item that isn’t listed"}</button>
    {typedMatches.length > 0 && <><h3 className="spec invoice-pick-heading">Your items from saved invoices</h3><ul className="invoice-pick">{typedMatches.map(({ title, ...line }) => <li key={line.id}><div><strong>{title}</strong><span className="admin-muted">{[line.code, formatPrice(Number(line.price))].filter(Boolean).join(" · ")}</span></div><button className="admin-button" aria-label={`Add ${title}`} onClick={() => bill.add({ ...line, variants: undefined, id: blankLine().id, qty: "1" })}>Add</button></li>)}</ul></>}
    <h3 className="spec invoice-pick-heading">{closest ? "No exact match. Closest products" : `${matches.length.toLocaleString("en-IN")} website products`}</h3>
    <ul className="invoice-pick">{matches.slice(0, shown).map((p) => {
      const added = bill.countOf(p.uid);
      const price = shopPrice(state, p);
      return <li key={p.uid}><div className="admin-photo"><Photo photo={p.images.primary} /></div><div><strong>{p.title}</strong><span className="admin-muted">{p.brand} · {formatPrice(price) || "No price set"}</span></div>
        {added ? <div className="invoice-qty invoice-pick-qty"><button type="button" aria-label={`One less, ${p.title}`} onClick={() => bill.step(p.uid, -1)}>−</button><output>{added}</output><button type="button" aria-label={`One more, ${p.title}`} onClick={() => bill.step(p.uid, 1)}>+</button></div>
          : <button className="admin-button" aria-label={`Add ${p.title}`} onClick={() => bill.add(productLine(p, price))}>Add</button>}</li>;
    })}</ul>
    {matches.length > shown && <button className="admin-button admin-show-more" onClick={() => setShown(shown + 30)}>Show more products</button>}
  </Sheet>;
}
