import { useDeferredValue, useEffect, useMemo, useRef, useState } from "react";
import { catalog } from "../../data/catalog.js";
import { adminCatalogue, shopPrice } from "../../lib/admin/catalogue.js";
import { blankLine, money, productLine, recall } from "../../lib/admin/invoice.js";
import { formatPrice } from "../../lib/price.js";
import { search } from "../../lib/search.js";
import Photo from "./Photo.jsx";
import Sheet from "./Sheet.jsx";

export default function ProductPicker({ state, bill, onCustom, onClose }) {
  const [query, setQuery] = useState("");
  const [shown, setShown] = useState(30);
  const input = useRef(null);
  const wanted = useDeferredValue(query);
  // On a phone the keyboard would hide the list before it's been seen.
  useEffect(() => { if (window.matchMedia("(pointer: fine)").matches) input.current.focus(); }, []);
  const products = useMemo(() => {
    const removed = new Set((state.curation?.removed ?? []).map((p) => p.uid));
    return adminCatalogue(state, catalog).filter((p) => !removed.has(p.uid));
  }, [state]);
  // Items typed by hand on earlier invoices, so cables and lugs that aren't on
  // the website only have to be typed once.
  const typed = useMemo(() => [...bill.items.values()].filter((line) => !line.uid).map((line) => ({ line, title: line.description, variants: [{ sku: line.code }] })), [bill.items]);
  const { items: matches, closest } = useMemo(() => {
    if (wanted.trim()) return search(products, wanted);
    // Nothing typed yet: products sold before come first.
    const sold = new Set([...bill.items.values()].map((line) => line.uid));
    const before = products.filter((p) => sold.has(p.uid));
    return { items: before.length ? [...before, ...products.filter((p) => !sold.has(p.uid))] : products };
  }, [products, wanted, bill.items]);
  const typedMatches = useMemo(() => {
    if (!wanted.trim()) return typed.slice(0, 5);
    const found = search(typed, wanted);
    return found.closest ? [] : found.items;
  }, [typed, wanted]);
  const { lines } = bill.invoice;
  const addProduct = (p) => bill.add(productLine(p, shopPrice(state, p)));
  const addTyped = (line) => bill.add({ ...line, id: blankLine().id, qty: "1" });
  // Enter adds the first match and is ready for the next search.
  function addFirst(event) {
    event.preventDefault();
    if (!query.trim() || wanted !== query) return;
    if (typedMatches.length) addTyped(typedMatches[0].line);
    else if (matches.length && !closest) addProduct(matches[0]);
    else return;
    input.current.select();
  }
  const setPrice = (id, price) => bill.setLines((items) => items.map((item) => (item.id === id ? { ...item, price } : item)));

  return <Sheet title="Add products" onClose={onClose} footer={<button className="switch-btn" onClick={onClose}>Done{lines.length > 0 && ` · ${lines.length} ${lines.length === 1 ? "item" : "items"}`}</button>}>
    <form className="invoice-search" onSubmit={addFirst}><input ref={input} type="search" enterKeyHint="search" aria-label="Search products" placeholder="Search: havells fan, 9w bulb…" value={query} onChange={(e) => { setQuery(e.target.value); setShown(30); }} /><p className="admin-muted invoice-enter">Press Enter to add the first match.</p></form>
    <button className="admin-button invoice-custom" onClick={() => onCustom(blankLine({ description: query.trim() }))}>{query.trim() ? `+ Add “${query.trim()}” as your own item` : "+ Type an item"}</button>
    {typedMatches.length > 0 && <><h3 className="spec invoice-pick-heading">Your own items</h3><ul className="invoice-pick">{typedMatches.map(({ line, title }) => {
      const added = lines.filter((item) => !item.uid && item.description === title).length;
      return <li key={line.id}><div className="invoice-pick-name"><strong>{title}</strong><span className="admin-muted">{[line.code, Number(line.price) > 0 && `Last sold at ₹${money(Number(line.price))}`].filter(Boolean).join(" · ")}</span></div><button className="admin-button" data-added={added > 0} aria-label={`Add ${title}`} onClick={() => addTyped(line)}>{added ? "Added ✓" : "Add"}</button></li>;
    })}</ul></>}
    <h3 className="spec invoice-pick-heading">{closest ? "No exact match. Closest products" : `${matches.length.toLocaleString("en-IN")} website products`}</h3>
    <ul className="invoice-pick">{matches.slice(0, shown).map((p) => {
      const added = bill.countOf(p.uid);
      const line = added > 0 && lines.findLast((item) => item.uid === p.uid);
      const price = shopPrice(state, p);
      const last = recall(productLine(p), bill.items).price;
      return <li key={p.uid} data-added={added > 0}><div className="admin-photo"><Photo photo={p.images.primary} /></div><div className="invoice-pick-name"><strong>{p.title}</strong><span className="admin-muted">{[p.brand, price ? formatPrice(price) : last ? `Last sold at ₹${money(Number(last))}` : "No price set"].join(" · ")}</span></div>
        {line ? <div className="invoice-pick-added"><div className="invoice-qty"><button type="button" aria-label={`One less, ${p.title}`} onClick={() => bill.step(p.uid, -1)}>−</button><output>{added}</output><button type="button" aria-label={`One more, ${p.title}`} onClick={() => bill.step(p.uid, 1)}>+</button></div><label className="invoice-price">₹<input type="number" inputMode="decimal" min={0} step="any" aria-label={`Unit price, ${p.title}`} placeholder="Price" data-missing={!(Number(line.price) > 0)} value={line.price} onChange={(e) => setPrice(line.id, e.target.value)} /></label></div>
          : <button className="admin-button" aria-label={`Add ${p.title}`} onClick={() => addProduct(p)}>Add</button>}</li>;
    })}</ul>
    {matches.length > shown && <button className="admin-button admin-show-more" onClick={() => setShown(shown + 30)}>Show more products</button>}
  </Sheet>;
}
