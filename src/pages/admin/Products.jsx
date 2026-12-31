import { useMemo, useRef, useState } from "react";
import { catalogFull } from "../../data/catalogFull.js";
import { getBrands } from "../../data/products.js";
import { filterByQuery } from "../../lib/search.js";
import { adminCatalogue, shopPrice, startPrice } from "../../lib/admin/catalogue.js";
import { uploadPhoto } from "../../lib/admin/api.js";
import { productLine } from "../../lib/admin/invoice.js";
import { keyName } from "../../lib/admin/keys.js";
import { productFields } from "../../lib/admin/product.js";
import Photo from "./Photo.jsx";
import PhotoEditor from "./PhotoEditor.jsx";
import ProductForm from "./ProductForm.jsx";
import Sheet from "./Sheet.jsx";
import { useConfirm } from "./useConfirm.jsx";

const PAGE = 50;
const LIVE = "The website updates in about 2 minutes.";

// Saved only when asked: each save is a new version of the website.
function PriceBox({ product, price, brandPrice, busy, onSave }) {
  // Without a website price, the brand's own is in the box, ready to use or change.
  const start = price ?? (brandPrice ? Math.round(brandPrice) : "");
  const [value, setValue] = useState(start);
  const changed = String(value) !== String(start);
  const offer = !price && start !== "";
  return <form className="product-price" onSubmit={(e) => { e.preventDefault(); if (value !== "" ? changed || offer : price) onSave(value === "" ? null : Number(value)); }}>
    <label><span>Website price ₹</span><input type="number" inputMode="numeric" min={1} max={10000000} step={1} aria-label={`Website price for ${product.title}`} placeholder="No price" value={value} disabled={busy} onChange={(e) => setValue(e.target.value)} onKeyDown={(e) => { if (e.key === "Escape") setValue(start); }} /></label>
    {changed ? <button className="switch-btn" disabled={busy}>{value === "" ? "Take off" : "Save"}</button> : offer ? <button className="admin-button" disabled={busy}>Show on website</button> : null}
    {offer && !changed && <span className="admin-muted">Brand’s price, not on the website</span>}
  </form>;
}

export default function Products({ state, save, setShellBusy, bill }) {
  const { confirm: askConfirm, confirmation } = useConfirm();
  const [query, setQuery] = useState("");
  const [filters, setFilters] = useState({ show: "all", brand: "", category: "", type: "" });
  const [shown, setShown] = useState(PAGE);
  const [selected, setSelected] = useState(() => new Set());
  const anchor = useRef(null);
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState("");
  const [error, setError] = useState("");
  const [editing, setEditing] = useState(null);
  const [photos, setPhotos] = useState(null);
  const [progress, setProgress] = useState("");
  const { curation } = state;
  const everything = useMemo(() => adminCatalogue(state, catalogFull), [state]);
  const removed = useMemo(() => new Set((curation.removed ?? []).map((p) => p.uid)), [curation]);
  const products = useMemo(() => everything.filter((p) => !removed.has(p.uid)), [everything, removed]);
  const { show, brand, category, type } = filters;
  const isAdmin = (p) => p.uid.startsWith("admin--");
  const matching = useMemo(() => filterByQuery(products, query).filter((p) =>
    (show !== "ours" || p.uid.startsWith("admin--")) && (show !== "priced" || shopPrice(state, p)) && (show !== "photo" || p.images.primary?.startsWith("/images/")) &&
    (!brand || p.brandSlug === brand) && (!category || p.category === category) && (!type || p.subcategory === type)), [products, query, show, brand, category, type, state]);
  const removedList = show === "removed" ? [...(curation.removed ?? [])].reverse().filter((p) => p.title.toLowerCase().includes(query.trim().toLowerCase())) : [];
  const count = show === "removed" ? removedList.length : matching.length;
  const categories = [...new Set(products.map((p) => p.category))].sort();
  const types = [...new Set(products.filter((p) => (!category || p.category === category) && (!brand || p.brandSlug === brand)).map((p) => p.subcategory))].sort();
  const filter = (fields) => { setFilters({ ...filters, ...fields }); setShown(PAGE); setSelected(new Set()); };
  const filtered = query || brand || category || type || show !== "all";

  async function run(action, message) {
    setBusy(true); setShellBusy(true); setError(""); setStatus("Saving…");
    try { await save(action); setStatus(message ?? ""); return true; }
    catch (err) { setError(err.message); setStatus(""); return false; }
    finally { setBusy(false); setShellBusy(false); }
  }
  async function update(product) {
    setBusy(true); setShellBusy(true); setError("");
    try {
      const fields = productFields(product);
      const images = [];
      for (const photo of product.images) {
        if (typeof photo !== "string") setProgress(`Uploading photo ${images.length + 1} of ${product.images.length}`);
        images.push(await uploadPhoto(photo));
      }
      setProgress("Saving changes…");
      await save({ type: "update", id: product.id, fields, images });
      setEditing(null); setStatus(`Saved. ${LIVE}`);
    } finally { setBusy(false); setShellBusy(false); setProgress(""); }
  }
  function toggle(uid, shift) {
    const next = new Set(selected);
    const [from, to] = [matching.findIndex((p) => p.uid === anchor.current), matching.findIndex((p) => p.uid === uid)];
    if (shift && from !== -1) for (const p of matching.slice(Math.min(from, to), Math.max(from, to) + 1)) next.add(p.uid);
    else if (!next.delete(uid)) next.add(uid);
    anchor.current = uid;
    setSelected(next);
  }
  async function remove(list) {
    const what = list.length === 1 ? `“${list[0].title}”` : `${list.length} products`;
    if (!await askConfirm(`Remove ${what} from the website? You can bring ${list.length === 1 ? "it" : "them"} back from “Removed”.`)) return;
    const items = list.map((p) => ({ uid: p.uid, title: `${p.brand === "No brand" ? "" : `${p.brand} `}${p.title}`.slice(0, 200) }));
    if (await run({ type: "remove", items }, `Removed ${what}. ${LIVE}`)) setSelected(new Set());
  }
  const edit = (p) => {
    setError("");
    if (!isAdmin(p)) return setPhotos(p);
    const product = state.products.find((item) => item.id === p.id);
    setEditing({ ...product, brand: product.brand || "", price: product.price ?? "" });
  };
  const chosen = matching.filter((p) => selected.has(p.uid));

  return <>
    {confirmation}
    <div className="page-top"><h1 className="nameplate">Products</h1><p className="admin-muted">{products.length.toLocaleString("en-IN")} on the website</p></div>
    <div className="product-tools">
      <div className="quick-add"><input type="search" data-quick-search aria-label="Search products" placeholder="Search by name, brand, size or code" value={query} onChange={(e) => { setQuery(e.target.value); setShown(PAGE); setSelected(new Set()); }} />{!query && <kbd aria-hidden="true">{keyName("K")}</kbd>}</div>
      <select aria-label="Brand" value={brand} onChange={(e) => filter({ brand: e.target.value, type: "" })}><option value="">All brands</option>{getBrands().map((b) => <option key={b.slug} value={b.slug}>{b.name}</option>)}<option value="other">No brand</option></select>
      <select aria-label="Category" value={category} onChange={(e) => filter({ category: e.target.value, type: "" })}><option value="">All categories</option>{categories.map((c) => <option key={c}>{c}</option>)}</select>
      <select aria-label="Type" value={type} onChange={(e) => filter({ type: e.target.value })}><option value="">All types</option>{types.map((t) => <option key={t}>{t}</option>)}</select>
    </div>
    <div className="admin-chips product-show">{[["all", "On the website"], ["ours", "Added by us"], ["priced", "With a website price"], ["photo", `Needs a photo (${products.filter((p) => p.images.primary?.startsWith("/images/")).length})`], ["removed", `Removed (${removed.size})`]].map(([id, label]) => <button key={id} type="button" className="admin-chip" aria-pressed={show === id} onClick={() => filter({ show: id })}>{label}</button>)}</div>
    {error && !editing && <p role="alert" className="admin-banner admin-error">{error}</p>}{status && <p role="status" className="admin-banner admin-success">{status}</p>}
    <div className="product-count"><span className="admin-muted">{count.toLocaleString("en-IN")} {count === 1 ? "product" : "products"}</span>{filtered && <button type="button" className="admin-chip" onClick={() => { setQuery(""); filter({ show: "all", brand: "", category: "", type: "" }); }}>Clear filters</button>}</div>
    {!count && <div className="admin-empty plate"><div><h2>Nothing found</h2><p>Try fewer words, or clear the filters.</p></div></div>}
    {show === "removed" ? <ul className="product-list">{removedList.slice(0, shown).map((p) => <li key={p.uid} className="product-gone"><strong>{p.title}</strong><button className="admin-button" disabled={busy} onClick={() => run({ type: "restore", uid: p.uid }, `“${p.title}” is back. ${LIVE}`)}>Put back</button></li>)}</ul>
      : <ul className="product-list">{matching.slice(0, shown).map((p) => {
        const price = shopPrice(state, p);
        const onInvoice = bill.countOf(p.uid);
        return <li key={p.uid} data-selected={selected.has(p.uid) || undefined}>
          <label className="product-tick"><input type="checkbox" aria-label={`Select ${p.title}`} checked={selected.has(p.uid)} disabled={busy} onChange={(e) => toggle(p.uid, e.nativeEvent.shiftKey)} /></label>
          <button type="button" className="product-open" aria-label={`${isAdmin(p) ? "Edit" : "Photos of"} ${p.title}`} disabled={busy} onClick={() => edit(p)}><span className="admin-photo"><Photo photo={p.images.primary} product={p} /></span><span className="product-name"><strong>{p.title}</strong><span className="admin-muted">{p.brand} · {p.subcategory}{isAdmin(p) && " · Added by us"}</span></span></button>
          <PriceBox key={`${p.uid}-${price ?? ""}`} product={p} price={price} brandPrice={startPrice(state, p)} busy={busy} onSave={(amount) => run({ type: "price", uid: p.uid, price: amount }, `${amount == null ? "Price taken off" : "Price saved"}. ${LIVE}`)} />
          <div className="product-actions"><button className="admin-button" data-added={onInvoice > 0} aria-label={`Add ${p.title} to the invoice`} onClick={() => bill.add(productLine(p, price))}>{onInvoice ? `On invoice: ${onInvoice}` : "Add to invoice"}</button><button className="admin-button" disabled={busy} onClick={() => edit(p)}>{isAdmin(p) ? "Edit" : "Photos"}</button>
            {isAdmin(p) ? <button className="admin-button admin-danger-text" disabled={busy} onClick={async () => { if (await askConfirm(`Delete “${p.title}” and all its photos? This cannot be undone.`)) run({ type: "delete", ids: [p.id] }, `Deleted. ${LIVE}`); }}>Delete</button> : <button className="admin-button admin-danger-text" disabled={busy} onClick={() => remove([p])}>Remove</button>}</div>
        </li>;
      })}</ul>}
    {shown < count && <button className="admin-button admin-show-more" onClick={() => setShown(shown + PAGE)}>Show more ({(count - shown).toLocaleString("en-IN")} left)</button>}
    {chosen.length > 0 && <div className="admin-bottom-action product-bar"><div><strong>{chosen.length} selected</strong></div><div className="product-bar-buttons"><button className="admin-button" disabled={busy} onClick={() => setSelected(new Set())}>Clear</button><button className="admin-button" disabled={busy} onClick={() => { for (const p of chosen) bill.add(productLine(p, shopPrice(state, p))); setStatus(`Added ${chosen.length} to the invoice.`); setSelected(new Set()); }}>Add to invoice</button><button className="admin-button admin-danger-text" disabled={busy} onClick={() => remove(chosen)}>Remove from website</button></div></div>}
    {photos && <PhotoEditor product={photos} curation={curation} run={save} onClose={(message) => { setPhotos(null); if (message) setStatus(message); }} />}
    {editing && <Sheet title="Edit product" busy={busy} onClose={() => setEditing(null)} footer={<button className="switch-btn" form="admin-edit-product" disabled={busy}>{busy ? "Saving…" : "Save changes"}</button>}>{progress && <p role="status" className="admin-banner">{progress}</p>}<ProductForm formId="admin-edit-product" hideAction value={editing} onChange={setEditing} taxonomy={state.taxonomy} onSubmit={update} busy={busy} /></Sheet>}
  </>;
}
