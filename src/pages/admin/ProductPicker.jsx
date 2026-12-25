import { useDeferredValue, useMemo, useState } from "react";
import { matchesQuery } from "../../data/products.js";
import { adminCatalogue, shopPrice } from "../../lib/admin/catalogue.js";
import { blankLine, productLine } from "../../lib/admin/invoice.js";
import { formatPrice } from "../../lib/price.js";
import Photo from "./Photo.jsx";
import Sheet from "./Sheet.jsx";

export default function ProductPicker({ state, bill, onClose }) {
  const [query, setQuery] = useState("");
  const [shown, setShown] = useState(30);
  const search = useDeferredValue(query);
  const products = useMemo(() => {
    const removed = new Set((state.curation?.removed ?? []).map((p) => p.uid));
    return adminCatalogue(state).filter((p) => !removed.has(p.uid));
  }, [state]);
  // Items typed by hand on earlier invoices, newest first, so cables and lugs
  // that aren't on the website only have to be typed once.
  const typed = useMemo(() => {
    const seen = new Map();
    for (const line of bill.saved.flatMap((item) => item.lines)) if (!line.uid && line.description && !seen.has(line.description)) seen.set(line.description, line);
    return [...seen.values()];
  }, [bill.saved]);
  const words = search.toLowerCase().split(/\s+/).filter(Boolean);
  const typedMatches = words.length ? typed.filter((line) => words.every((word) => `${line.description} ${line.code}`.toLowerCase().includes(word))) : typed.slice(0, 5);
  const matches = products.filter((p) => matchesQuery(p, search));
  return <Sheet title="Add products" onClose={onClose} footer={<button className="switch-btn" onClick={onClose}>Done · {bill.invoice.lines.length} {bill.invoice.lines.length === 1 ? "item" : "items"} in invoice</button>}>
    <label>Search products<input type="search" placeholder="Name, brand, model or colour" value={query} onChange={(e) => { setQuery(e.target.value); setShown(30); }} /></label>
    <button className="admin-button invoice-custom" onClick={() => { bill.add(blankLine({ description: query.trim() })); onClose(); }}>{query.trim() ? `+ Add “${query.trim()}” as your own item` : "+ Type an item that isn’t listed"}</button>
    {typedMatches.length > 0 && <><h3 className="spec invoice-pick-heading">Your items from saved invoices</h3><ul className="invoice-pick">{typedMatches.map((line) => <li key={line.id}><div><strong>{line.description}</strong><span className="admin-muted">{[line.code, formatPrice(Number(line.price))].filter(Boolean).join(" · ")}</span></div><button className="admin-button" aria-label={`Add ${line.description}`} onClick={() => bill.add({ ...line, id: blankLine().id, qty: "1" })}>Add</button></li>)}</ul></>}
    <h3 className="spec invoice-pick-heading">{matches.length} website products</h3>
    <ul className="invoice-pick">{matches.slice(0, shown).map((p) => {
      const count = bill.countOf(p.uid);
      const price = shopPrice(state, p);
      return <li key={p.uid}><div className="admin-photo"><Photo photo={p.images.primary} /></div><div><strong>{p.title}</strong><span className="admin-muted">{p.brand} · {formatPrice(price) || "No price set"}</span></div><button className="admin-button" aria-label={`Add ${p.title}`} data-added={count > 0} onClick={() => bill.add(productLine(p, price))}>{count ? `${count} added +` : "Add"}</button></li>;
    })}</ul>
    {matches.length > shown && <button className="admin-button admin-show-more" onClick={() => setShown(shown + 30)}>Show more products</button>}
  </Sheet>;
}
