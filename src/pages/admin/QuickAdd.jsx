import { useEffect, useId, useRef, useState } from "react";
import { shopPrice } from "../../lib/admin/catalogue.js";
import { blankLine, money, productLine, recall } from "../../lib/admin/invoice.js";
import { useProductSearch } from "../../lib/admin/useProductSearch.js";
import { keyName } from "../../lib/admin/keys.js";
import Photo from "./Photo.jsx";

// The fast way on a computer: type, arrow keys, Enter. onAdded gets the line,
// so the cursor can move on to its quantity.
export default function QuickAdd({ state, bill, onAdded }) {
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const listId = useId();
  const list = useRef(null);
  const { products, own, closest, ready } = useProductSearch(state, bill.items, query);
  const text = query.trim();
  const choices = text ? [
    ...own.slice(0, 3).map(({ line }) => ({ id: line.id, title: line.description, note: "Not on the website", price: Number(line.price), line: () => ({ ...line, id: blankLine().id, qty: "1" }) })),
    ...products.slice(0, 8).map((p) => ({ id: p.uid, title: p.title, note: `${p.brand} · ${p.subcategory}`, product: p, line: () => productLine(p, shopPrice(state, p)) })).map((option) => ({ ...option, price: Number(recall(option.line(), bill.items).price) })),
  ] : [];
  const custom = { id: "custom", title: `Add “${text}”`, note: "Not on the website. You set the price.", line: () => blankLine({ description: text }) };
  // With no exact match, Enter should not add something else by surprise.
  const options = !text ? [] : closest || !choices.length ? [custom, ...choices] : [...choices, custom];
  const index = Math.min(active, options.length - 1);

  // Bring the search box up when the list wouldn't fit below it.
  const box = useRef(null);
  const listed = open && options.length > 0;
  useEffect(() => {
    if (!listed) return;
    const { top, bottom } = box.current.getBoundingClientRect();
    if (bottom + 480 > window.innerHeight) window.scrollBy({ top: top - 72 });
  }, [listed]);

  function choose(option) {
    const line = option.line();
    bill.add(line);
    setQuery(""); setOpen(false); setActive(0);
    onAdded(line);
  }
  function move(event, next) {
    event.preventDefault();
    setOpen(true);
    setActive(next);
    list.current?.children[next]?.scrollIntoView({ block: "nearest" });
  }
  function onKeyDown(event) {
    if (event.nativeEvent.isComposing || !options.length) return;
    if (event.key === "ArrowDown") move(event, (index + 1) % options.length);
    else if (event.key === "ArrowUp") move(event, (index - 1 + options.length) % options.length);
    else if (event.key === "Enter") { event.preventDefault(); if (ready && open) choose(options[index]); }
    else if (event.key === "Escape") { event.preventDefault(); setOpen(false); }
  }
  return <div className="quick-add" ref={box} onBlur={(e) => { if (!e.currentTarget.contains(e.relatedTarget)) setOpen(false); }}>
    <input type="search" role="combobox" data-quick-search aria-label="Add a product" aria-expanded={listed} aria-controls={listId} aria-activedescendant={listed ? `${listId}-${index}` : undefined} aria-autocomplete="list" autoComplete="off" placeholder="Type a product name to add it: havells fan, 9w bulb…" value={query} onFocus={() => setOpen(true)} onChange={(e) => { setQuery(e.target.value); setOpen(true); setActive(0); }} onKeyDown={onKeyDown} />
    {!query && <kbd aria-hidden="true">{keyName("K")}</kbd>}
    {listed && <div className="quick-list"><ul id={listId} role="listbox" aria-label="Products" ref={list}>{options.map((option, i) => <li key={option.id} id={`${listId}-${i}`} role="option" aria-selected={i === index} data-custom={option.id === "custom" || undefined} onMouseMove={() => setActive(i)} onMouseDown={(e) => e.preventDefault()} onClick={() => choose(option)}>
      {option.product ? <span className="admin-photo"><Photo photo={option.product.images.primary} product={option.product} /></span> : <span className="quick-plus" aria-hidden="true">+</span>}
      <span className="quick-name"><strong>{option.title}</strong>{option.note && <span>{option.note}</span>}</span>
      {option.id !== "custom" && <span className="quick-price">{option.price ? `₹${money(option.price)}` : "No price"}</span>}
    </li>)}</ul><p>{closest ? "No exact match. These are the closest." : "↑ ↓ to choose, Enter to add"}</p></div>}
  </div>;
}
