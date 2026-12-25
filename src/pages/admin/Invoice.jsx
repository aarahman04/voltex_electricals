import { useState } from "react";
import { flushSync } from "react-dom";
import { lineAmount, money, showDate, totals, unitPrice } from "../../lib/admin/invoice.js";
import InvoicePrint from "./InvoicePrint.jsx";
import ProductPicker from "./ProductPicker.jsx";
import Sheet from "./Sheet.jsx";
import { useConfirm } from "./useConfirm.jsx";

const Amount = (props) => <input type="number" inputMode="decimal" min={0} step="any" {...props} />;

function PercentControl({ direction, percent, onChange, name }) {
  return <div className="invoice-percent" role="group" aria-label={`Change price by percent, ${name}`}>
    <button type="button" aria-pressed={direction === "down"} aria-label="Reduce price" onClick={() => onChange({ direction: "down" })}>−</button>
    <button type="button" aria-pressed={direction === "up"} aria-label="Increase price" onClick={() => onChange({ direction: "up" })}>+</button>
    <Amount aria-label={`Percent change, ${name}`} placeholder="0" value={percent} onChange={(e) => onChange({ percent: e.target.value })} /><span aria-hidden="true">%</span>
  </div>;
}

function Row({ line, index, count, setLines }) {
  const name = line.description || `item ${index + 1}`;
  const change = (fields) => setLines((lines) => lines.map((item) => (item.id === line.id ? { ...item, ...fields } : item)));
  const step = (by) => change({ qty: String(Math.max(0, Math.round(((Number(line.qty) || 0) + by) * 1000) / 1000)) });
  const moveUp = () => setLines((lines) => { const next = [...lines]; [next[index - 1], next[index]] = [next[index], next[index - 1]]; return next; });
  const adjusted = Number(line.percent) > 0;
  return <li className="invoice-row">
    <div className="invoice-row-top"><span className="spec">{index + 1}</span><textarea rows={2} aria-label={`Description, item ${index + 1}`} placeholder="What is it?" value={line.description} onChange={(e) => change({ description: e.target.value })} /><button type="button" className="admin-button admin-danger-text" aria-label={`Remove ${name}`} onClick={() => setLines((lines) => lines.filter((item) => item.id !== line.id))}>×</button></div>
    <div className="invoice-row-numbers">
      <div><span className="invoice-label">Quantity</span><div className="invoice-qty"><button type="button" aria-label={`One less, ${name}`} onClick={() => step(-1)}>−</button><Amount aria-label={`Quantity, ${name}`} value={line.qty} onChange={(e) => change({ qty: e.target.value })} /><button type="button" aria-label={`One more, ${name}`} onClick={() => step(1)}>+</button></div></div>
      <label>Unit price ₹<Amount aria-label={`Unit price, ${name}`} placeholder="Enter price" data-missing={!(Number(line.price) > 0)} value={line.price} onChange={(e) => change({ price: e.target.value })} /></label>
      <div><span className="invoice-label">Change price by</span><PercentControl name={name} direction={line.direction} percent={line.percent} onChange={change} /></div>
      <p className="invoice-amount"><span className="invoice-label">Amount</span><strong>₹{money(lineAmount(line))}</strong>{adjusted && <span className="admin-muted">at ₹{money(unitPrice(line))} each</span>}</p>
    </div>
    <details className="invoice-more"><summary>{["HSN, code and unit", line.hsn && `HSN ${line.hsn}`, line.code, line.unit].filter(Boolean).join(" · ")}</summary><div>
      {line.options.length > 0 && <label className="wide">Option<select value={line.options.findIndex((o) => o.description === line.description)} onChange={(e) => { const { description, code } = line.options[e.target.value]; change({ description, code }); }}><option value={-1} disabled>Choose option</option>{line.options.map((option, i) => <option key={i} value={i}>{option.label || "Standard"}{option.code && ` (${option.code})`}</option>)}</select></label>}
      <label>HSN code<input value={line.hsn} inputMode="numeric" onChange={(e) => change({ hsn: e.target.value })} /></label>
      <label>Item code<input value={line.code} onChange={(e) => change({ code: e.target.value })} /></label>
      <label>Unit<input list="invoice-units" value={line.unit} onChange={(e) => change({ unit: e.target.value })} /></label>
      {count > 1 && index > 0 && <button type="button" className="admin-button" onClick={moveUp}>↑ Move up</button>}
    </div></details>
  </li>;
}

function Business({ bill, onClose }) {
  const { business, setBusiness } = bill;
  const field = (key) => ({ value: business[key], onChange: (e) => setBusiness({ ...business, [key]: e.target.value }) });
  return <Sheet title="Your business details" onClose={onClose} footer={<button className="switch-btn" onClick={onClose}>Done</button>}><div className="admin-fields">
    <p className="admin-muted">Printed on every invoice. Leave a box empty to leave it off.</p>
    <label>Business name<input {...field("name")} /></label><label>GSTIN<input {...field("gstin")} /></label><label>Phone<input {...field("phone")} /></label><label>Address<textarea rows={3} {...field("address")} /></label><label>Bank or UPI details<textarea rows={3} {...field("bank")} /></label>
  </div></Sheet>;
}

function Saved({ bill, onOpen, onCopy, onDelete }) {
  if (!bill.saved.length) return <div className="admin-empty plate"><div><h2>No saved invoices yet</h2><p>Invoices you save or print appear here.</p></div></div>;
  return <div className="admin-restore-list invoice-saved">{bill.saved.map((item) => <article key={item.id}><div><strong>{item.customer.name || "No customer name"}</strong><p className="admin-muted">{[item.type, item.number, showDate(item.date)].filter(Boolean).join(" · ")}</p><p className="admin-current-price">₹{money(totals(item).total)}</p></div><div className="admin-row-actions"><button className="admin-button" onClick={() => onOpen(item)}>Open</button><button className="admin-button" onClick={() => onCopy(item)}>Copy</button><button className="admin-button admin-danger-text" onClick={() => onDelete(item)}>Delete</button></div></article>)}</div>;
}

export default function Invoice({ state, bill }) {
  const { invoice, patch, setLines } = bill;
  const { confirm: askConfirm, confirmation } = useConfirm();
  const [view, setView] = useState("edit");
  const [sheet, setSheet] = useState(null);
  const [all, setAll] = useState({ direction: "up", percent: "" });
  const [status, setStatus] = useState("");
  const { customer, lines } = invoice;
  const sums = totals(invoice);
  const incomplete = lines.filter((line) => !line.description.trim() || lineAmount(line) === 0).length;
  const field = (key) => ({ value: invoice[key], onChange: (e) => patch({ [key]: e.target.value }) });
  const customerField = (key) => ({ value: customer[key], onChange: (e) => patch({ customer: { ...customer, [key]: e.target.value } }) });

  // Replacing the invoice on screen: ask first if it would be lost.
  async function replace(action) {
    if (bill.unsaved && !await askConfirm("The invoice you’re working on has changes that aren’t saved. Continue without saving it?")) return;
    action(); setView("edit"); setStatus("");
  }
  async function print() {
    if (incomplete && !await askConfirm(`${incomplete} ${incomplete === 1 ? "item has" : "items have"} no name, quantity or price. Print anyway?`)) return;
    flushSync(() => { bill.save(); setStatus("Saved"); });
    // The browser offers the page title as the PDF's file name.
    const title = document.title;
    document.title = [bill.business.name, invoice.type, invoice.number, customer.name].filter(Boolean).join(" - ").replace(/[\\/:*?"<>|]/g, "-");
    window.addEventListener("afterprint", () => { document.title = title; }, { once: true });
    window.print();
  }

  return <>
    {confirmation}
    <InvoicePrint invoice={invoice} business={bill.business} />
    <datalist id="invoice-units">{["NOS", "MTR", "SET", "BOX", "PKT", "KG", "ROLL", "PAIR"].map((unit) => <option key={unit} value={unit} />)}</datalist>
    <div className="admin-page-heading"><p className="spec">Add, price, print</p><h1 className="nameplate">Invoice</h1><p>Add products, set quantities and prices, then print or save as PDF.</p></div>
    <div className="admin-chips admin-remove-tabs">{[["edit", "Current invoice"], ["saved", `Saved (${bill.saved.length})`]].map(([id, label]) => <button key={id} className="admin-chip" aria-pressed={view === id} onClick={() => setView(id)}>{label}</button>)}<button className="admin-chip" onClick={() => setSheet("business")}>Business details</button><button className="admin-chip" onClick={() => replace(bill.start)}>+ New invoice</button></div>
    {bill.failed && <p role="alert" className="admin-banner admin-error">This browser could not store your invoice. Print it before you close this page.</p>}
    {view === "saved" ? <><p className="admin-muted invoice-device-note">Saved on this device only. Clearing this browser’s data deletes them, so keep the PDFs too.</p><Saved bill={bill} onOpen={(item) => replace(() => bill.open(item))} onCopy={(item) => replace(() => bill.copy(item))} onDelete={async (item) => { if (await askConfirm(`Delete the saved invoice ${item.number} for ${item.customer.name || "no customer name"}? This cannot be undone.`)) bill.remove(item.id); }} /></> : <div className="invoice-layout">
      <div>
        <section className="invoice-card"><h2>Customer</h2><div className="admin-fields">
          <div className="admin-field-pair"><label>Customer name<input autoComplete="off" {...customerField("name")} /></label><label>Phone<input type="tel" autoComplete="off" {...customerField("phone")} /></label></div>
          <div className="invoice-doc"><label>Document<select {...field("type")}>{["Invoice", "Tax Invoice", "Quotation", "Proforma Invoice"].map((type) => <option key={type}>{type}</option>)}</select></label><label>Number<input placeholder="e.g. 001" {...field("number")} /></label><label>Date<input type="date" {...field("date")} /></label></div>
          <details className="admin-optional"><summary>Customer address and GSTIN</summary><div className="admin-fields"><label>Address<textarea rows={2} {...customerField("address")} /></label><label>Customer GSTIN<input autoComplete="off" {...customerField("gstin")} /></label></div></details>
          {invoice.type === "Tax Invoice" && !(bill.business.gstin && invoice.number && customer.name) && <p className="admin-banner invoice-hint">A tax invoice needs your GSTIN (in Business details), an invoice number and the customer’s name.</p>}
        </div></section>
        <section className="invoice-items-editor"><div className="invoice-items-head"><h2>Items <span>{lines.length}</span></h2><button className="switch-btn" onClick={() => setSheet("picker")}>Add products</button></div>
          {!lines.length ? <div className="admin-empty plate"><div><h3>No items yet</h3><p>Add products here, or tap “Add to invoice” in Manage.</p></div></div> : <>
            {lines.length > 1 && <form className="invoice-all" onSubmit={(e) => { e.preventDefault(); setLines((items) => items.map((line) => ({ ...line, ...all }))); setStatus(Number(all.percent) > 0 ? `All prices ${all.direction === "up" ? "increased" : "reduced"} by ${all.percent}%` : "Percentages cleared"); }}><span>Change every price by</span><PercentControl name="all items" {...all} onChange={(fields) => setAll({ ...all, ...fields })} /><button className="admin-button">Apply to all</button></form>}
            <ol className="invoice-rows">{lines.map((line, index) => <Row key={line.id} line={line} index={index} count={lines.length} setLines={setLines} />)}</ol>
          </>}
        </section>
      </div>
      <aside className="invoice-card invoice-totals"><h2>Total</h2>
        <dl><div><dt>Subtotal</dt><dd>₹{money(sums.subtotal)}</dd></div>
          <div><dt><label>Discount<span className="invoice-discount"><Amount aria-label="Discount" placeholder="0" {...field("discount")} /><select aria-label="Discount type" {...field("discountType")}><option value="percent">%</option><option value="amount">₹</option></select></span></label></dt><dd>{sums.discount > 0 && "−"}₹{money(sums.discount)}</dd></div>
          {sums.taxes.map((tax) => <div key={tax.label}><dt>{tax.label}</dt><dd>₹{money(tax.amount)}</dd></div>)}
          {sums.roundOff !== 0 && <div><dt>Round off</dt><dd>₹{money(sums.roundOff)}</dd></div>}
          <div className="grand"><dt>Grand total</dt><dd>₹{money(sums.total)}</dd></div></dl>
        <details className="admin-optional"><summary>Tax and rounding</summary><div className="admin-fields">
          <label>Tax<select {...field("taxMode")}><option value="split">CGST + SGST (same state)</option><option value="igst">IGST (other state)</option><option value="none">No tax</option></select></label>
          {invoice.taxMode === "split" && <div className="invoice-two"><label>CGST %<Amount {...field("cgst")} /></label><label>SGST %<Amount {...field("sgst")} /></label></div>}
          {invoice.taxMode === "igst" && <label>IGST %<Amount {...field("igst")} /></label>}
          <label className="invoice-check"><input type="checkbox" checked={invoice.roundOff} onChange={(e) => patch({ roundOff: e.target.checked })} />Round to the nearest rupee</label>
        </div></details>
        <label>Notes on the invoice<textarea rows={3} placeholder="Delivery, warranty, payment terms…" {...field("notes")} /></label>
      </aside>
    </div>}
    {view === "edit" && <div className="admin-bottom-action"><div><strong className="invoice-bar-total">₹{money(sums.total)}</strong><span role="status" className="admin-muted">{bill.unsaved ? incomplete ? `${incomplete} to complete` : "Not saved yet" : status}</span></div><div className="invoice-bar-buttons"><button className="admin-button" disabled={!lines.length} onClick={() => { bill.save(); setStatus("Saved"); }}>Save</button><button className="switch-btn" disabled={!lines.length} onClick={print}>Print / PDF</button></div></div>}
    {sheet === "picker" && <ProductPicker state={state} bill={bill} onClose={() => setSheet(null)} />}
    {sheet === "business" && <Business bill={bill} onClose={() => setSheet(null)} />}
  </>;
}
