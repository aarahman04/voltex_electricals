import { useState } from "react";
import { TYPES, blankLine, closing, dueLabel, introduction, lineAmount, money, otherState, showDate, totals, unitPrice } from "../../lib/admin/invoice.js";
import InvoicePreview from "./InvoicePreview.jsx";
import ProductPicker from "./ProductPicker.jsx";
import Sheet from "./Sheet.jsx";
import { useConfirm } from "./useConfirm.jsx";

const Amount = (props) => <input type="number" inputMode="decimal" min={0} step="any" {...props} />;
const Done = ({ onClick }) => <button className="switch-btn" onClick={onClick}>Done</button>;

function PercentControl({ direction, percent, onChange, name }) {
  return <div className="invoice-percent" role="group" aria-label={`Change price by percent, ${name}`}>
    <button type="button" aria-pressed={direction === "down"} aria-label="Reduce price" onClick={() => onChange({ direction: "down" })}>−</button>
    <button type="button" aria-pressed={direction === "up"} aria-label="Increase price" onClick={() => onChange({ direction: "up" })}>+</button>
    <Amount aria-label={`Percent change, ${name}`} placeholder="0" value={percent} onChange={(e) => onChange({ percent: e.target.value })} /><span aria-hidden="true">%</span>
  </div>;
}

function Quantity({ line, name, change }) {
  const step = (by) => change({ qty: String(Math.max(0, Math.round(((Number(line.qty) || 0) + by) * 1000) / 1000)) });
  return <div className="invoice-qty"><button type="button" aria-label={`One less, ${name}`} onClick={() => step(-1)}>−</button><Amount aria-label={`Quantity, ${name}`} value={line.qty} onFocus={(e) => e.target.select()} onChange={(e) => change({ qty: e.target.value })} /><button type="button" aria-label={`One more, ${name}`} onClick={() => step(1)}>+</button></div>;
}

function OptionSelect({ line, change }) {
  return line.options.length > 0 && <select aria-label={`Option, ${line.description}`} value={line.options.findIndex((o) => o.description === line.description)} onChange={(e) => { const { description, code } = line.options[e.target.value]; change({ description, code }); }}><option value={-1} disabled>Choose option</option>{line.options.map((option, i) => <option key={i} value={i}>{option.label || "Standard"}{option.code && ` (${option.code})`}</option>)}</select>;
}

// Quantity and price are the two things every item needs, so they're on the
// row. Everything else about it is one tap away.
function Row({ line, index, change, onEdit }) {
  const name = line.description || `item ${index + 1}`;
  const percent = Number(line.percent);
  return <li className="invoice-row">
    <button type="button" className="invoice-row-name" aria-label={`Edit ${name}`} onClick={onEdit}><span>{index + 1}.</span><strong data-missing={!line.description.trim() || undefined}>{line.description || "No name yet"}</strong><span className="invoice-edit">Edit</span></button>
    <OptionSelect line={line} change={change} />
    <div className="invoice-row-numbers"><Quantity line={line} name={name} change={change} /><span aria-hidden="true">×</span><label className="invoice-price">₹<Amount aria-label={`Unit price, ${name}`} placeholder="Price" data-missing={!(Number(line.price) > 0)} value={line.price} onChange={(e) => change({ price: e.target.value })} /></label></div>
    <div className="invoice-row-total"><button type="button" className="admin-chip" onClick={onEdit}>{percent > 0 ? `${line.direction === "up" ? "+" : "−"}${percent}% · ₹${money(unitPrice(line))} each` : "+/− %"}</button><strong>₹{money(lineAmount(line))}</strong></div>
  </li>;
}

function ItemSheet({ line, index, count, change, setLines, onClose }) {
  const name = line.description || `item ${index + 1}`;
  const field = (key) => ({ value: line[key], onChange: (e) => change({ [key]: e.target.value }) });
  const move = (by) => setLines((lines) => { const next = [...lines]; [next[index + by], next[index]] = [next[index], next[index + by]]; return next; });
  return <Sheet title={`Item ${index + 1}`} onClose={onClose} footer={<><button className="admin-button admin-danger-text" onClick={() => { onClose(); setLines((lines) => lines.filter((item) => item.id !== line.id)); }}>Remove item</button><Done onClick={onClose} /></>}><div className="admin-fields">
    <label>Description<textarea rows={3} placeholder="What is it?" {...field("description")} /></label>
    <OptionSelect line={line} change={change} />
    <div className="invoice-two"><div><span className="invoice-label">Quantity</span><Quantity line={line} name={name} change={change} /></div><label>Unit<input list="invoice-units" {...field("unit")} /></label></div>
    <div className="invoice-two"><label>Unit price ₹<Amount placeholder="0" {...field("price")} /></label><div><span className="invoice-label">Change price by</span><PercentControl name={name} direction={line.direction} percent={line.percent} onChange={change} /></div></div>
    <p className="invoice-sum">{line.qty || 0} × ₹{money(unitPrice(line))} = <strong>₹{money(lineAmount(line))}</strong></p>
    <div className="invoice-two"><label>HSN code<input inputMode="numeric" {...field("hsn")} /></label><label>Item code<input {...field("code")} /></label></div>
    {count > 1 && <div className="admin-row-actions"><button className="admin-button" disabled={index === 0} onClick={() => move(-1)}>↑ Move up</button><button className="admin-button" disabled={index === count - 1} onClick={() => move(1)}>↓ Move down</button></div>}
  </div></Sheet>;
}

function BusinessSheet({ business, setBusiness, onClose }) {
  const field = (key) => ({ value: business[key], onChange: (e) => setBusiness({ ...business, [key]: e.target.value }) });
  return <Sheet title="Our details" onClose={onClose} footer={<Done onClick={onClose} />}><div className="admin-fields">
    <p className="admin-muted">Printed at the top of every page, and remembered for next time. Empty boxes are left off.</p>
    <label>Our name<input {...field("name")} /></label>
    <label>Phone<input type="tel" {...field("phone")} /></label>
    <label>Email<input type="email" {...field("email")} /></label>
    <label>Website<input inputMode="url" autoCapitalize="none" {...field("website")} /></label>
    <label>Address<textarea rows={3} {...field("address")} /></label>
    <div className="invoice-two"><label>GSTIN<input autoCapitalize="characters" {...field("gstin")} /></label><label>PAN<input autoCapitalize="characters" {...field("pan")} /></label></div>
    <label>Bank or UPI details<textarea rows={3} placeholder="Printed under the closing message" {...field("bank")} /></label>
  </div></Sheet>;
}

function Pairs({ pairs, onChange, addLabel }) {
  const set = (index, part, value) => onChange(pairs.map((pair, i) => (i === index ? pair.map((text, j) => (j === part ? value : text)) : pair)));
  return <div className="invoice-pairs">{pairs.map(([label, value], index) => <div key={index}>
    <input aria-label={`Name of row ${index + 1}`} placeholder="Name" value={label} onChange={(e) => set(index, 0, e.target.value)} />
    <input aria-label={label || `Row ${index + 1}`} placeholder="Leave empty to hide" value={value} onChange={(e) => set(index, 1, e.target.value)} />
    <button type="button" className="admin-button" aria-label={`Remove ${label || `row ${index + 1}`}`} onClick={() => onChange(pairs.filter((_, i) => i !== index))}>×</button>
  </div>)}<button type="button" className="admin-button" onClick={() => onChange([...pairs, ["", ""]])}>{addLabel}</button></div>;
}

function TermsSheet({ invoice, patch, onClose }) {
  return <Sheet title="Terms and references" onClose={onClose} footer={<Done onClick={onClose} />}><div className="admin-fields">
    <label>{dueLabel(invoice.type)}<input type="date" value={invoice.due} onChange={(e) => patch({ due: e.target.value })} /></label>
    <div><h3>Terms</h3><p className="admin-muted">GST rates are added by themselves.</p><Pairs pairs={invoice.terms} onChange={(terms) => patch({ terms })} addLabel="+ Add a term" /></div>
    <div><h3>References</h3><p className="admin-muted">Sales rep, place of supply, the customer’s PO.</p><Pairs pairs={invoice.references} onChange={(references) => patch({ references })} addLabel="+ Add a reference" /></div>
  </div></Sheet>;
}

function MessagesSheet({ invoice, business, patch, onClose }) {
  const text = (key, label, value) => <div><label>{label}<textarea rows={5} value={value} onChange={(e) => patch({ [key]: e.target.value })} /></label>{invoice[key] != null && <button type="button" className="admin-button invoice-reset" onClick={() => patch({ [key]: null })}>Use the standard text</button>}</div>;
  return <Sheet title="Messages" onClose={onClose} footer={<Done onClick={onClose} />}><div className="admin-fields">
    {text("introduction", "Above the items", introduction(invoice))}
    {text("closing", "At the end", closing(invoice, business))}
  </div></Sheet>;
}

function Customer({ bill }) {
  const { invoice, patch, saved } = bill;
  const { customer } = invoice;
  const field = (key) => ({ autoComplete: "off", value: customer[key], onChange: (e) => patch({ customer: { ...customer, [key]: e.target.value } }) });
  // Customers from saved invoices, offered while the name is being typed.
  const typed = customer.name.trim().toLowerCase();
  const known = typed.length < 2 ? [] : [...new Map(saved.map((item) => [item.customer.name.trim().toLowerCase(), item.customer]).reverse())]
    .filter(([name, details]) => name.includes(typed) && JSON.stringify(details) !== JSON.stringify(customer)).slice(0, 3);
  return <section className="invoice-card"><h2>Customer</h2><div className="admin-fields">
    <div className="admin-field-pair"><label>Customer name<input autoCapitalize="words" {...field("name")} /></label><label>Phone<input type="tel" {...field("phone")} /></label></div>
    {known.length > 0 && <div className="admin-chips invoice-known">{known.map(([name, details]) => <button type="button" className="admin-chip" key={name} onClick={() => patch({ customer: details })}>Fill in {details.name}</button>)}</div>}
    <details className="admin-optional"><summary>Address, GSTIN, contact person, ship to</summary><div className="admin-fields">
      <label>Address<textarea rows={2} {...field("address")} /></label>
      <div className="admin-field-pair"><label>Customer GSTIN<input autoCapitalize="characters" {...field("gstin")} /></label><label>Kind attention (contact person)<input autoCapitalize="words" {...field("person")} /></label></div>
      <label>Ship to, if different<textarea rows={2} {...field("shipTo")} /></label>
    </div></details>
  </div></section>;
}

function Saved({ bill, onOpen, onCopy, onDelete }) {
  if (!bill.saved.length) return <div className="admin-empty plate"><div><h2>No saved invoices yet</h2><p>Invoices you save, share or print appear here.</p></div></div>;
  return <div className="admin-restore-list invoice-saved">{bill.saved.map((item) => <article key={item.id}><div><strong>{item.customer.name || "No customer name"}</strong><p className="admin-muted">{[item.type, item.number, showDate(item.date)].filter(Boolean).join(" · ")}</p><p className="admin-current-price">₹{money(totals(item).total)}</p></div><div className="admin-row-actions"><button className="admin-button" onClick={() => onOpen(item)}>Open</button><button className="admin-button" onClick={() => onCopy(item)}>Copy</button><button className="admin-button admin-danger-text" onClick={() => onDelete(item)}>Delete</button></div></article>)}</div>;
}

export default function Invoice({ state, bill }) {
  const { invoice, business, patch, setLines } = bill;
  const { confirm: askConfirm, confirmation } = useConfirm();
  const [view, setView] = useState("edit");
  const [sheet, setSheet] = useState(null);
  const [editing, setEditing] = useState(null);
  const [all, setAll] = useState({ direction: "up", percent: "" });
  const [status, setStatus] = useState("");
  const { customer, lines } = invoice;
  const sums = totals(invoice);
  const incomplete = lines.filter((line) => !line.description.trim() || lineAmount(line) === 0).length;
  const field = (key) => ({ value: invoice[key], onChange: (e) => patch({ [key]: e.target.value }) });
  const changeLine = (id) => (fields) => setLines((items) => items.map((item) => (item.id === id ? { ...item, ...fields } : item)));
  const edited = lines.findIndex((line) => line.id === editing);
  const close = () => setSheet(null);
  const listed = (pairs) => pairs.filter(([, value]) => value).map(([label, value]) => `${label}: ${value}`);
  const taken = invoice.number && bill.saved.some((item) => item.id !== invoice.id && item.type === invoice.type && item.number === invoice.number);
  const elsewhere = otherState(invoice, business);
  const missing = invoice.type === "Tax Invoice" && [!business.gstin && "our GSTIN", !invoice.number && "an invoice number", !customer.name && "the customer’s name"].filter(Boolean);

  // Replacing the invoice on screen: ask first if it would be lost.
  async function replace(action) {
    if (bill.unsaved && !await askConfirm("The invoice you’re working on has changes that aren’t saved. Continue without saving it?")) return;
    action(); setView("edit"); setStatus("");
  }
  async function preview() {
    const problems = [incomplete > 0 && `${incomplete} ${incomplete === 1 ? "item has" : "items have"} no name, quantity or price.`, missing?.length > 0 && `A tax invoice also needs ${missing.join(" and ")}.`].filter(Boolean);
    if (problems.length && !await askConfirm(`${problems.join(" ")} Continue anyway?`)) return;
    setSheet("preview");
  }

  return <>
    {confirmation}
    <datalist id="invoice-units">{["NOS", "MTR", "SET", "BOX", "PAC", "KG", "ROL", "PAIR"].map((unit) => <option key={unit} value={unit} />)}</datalist>
    <div className="invoice-top"><h1 className="nameplate">Invoice</h1><button className="admin-button" onClick={() => replace(bill.start)}>+ New</button><button className="admin-button" aria-pressed={view === "saved"} onClick={() => setView(view === "saved" ? "edit" : "saved")}>{view === "saved" ? "← Back" : `Saved (${bill.saved.length})`}</button></div>
    {bill.failed && <p role="alert" className="admin-banner admin-error">This browser could not store your invoice. Share or print it before you close this page.</p>}
    {view === "saved" ? <><p className="admin-muted invoice-device-note">Saved on this device only. Clearing this browser’s data deletes them, so keep the PDFs too.</p><Saved bill={bill} onOpen={(item) => replace(() => bill.open(item))} onCopy={(item) => replace(() => bill.copy(item))} onDelete={async (item) => { if (await askConfirm(`Delete the saved invoice ${item.number} for ${item.customer.name || "no customer name"}? This cannot be undone.`)) bill.remove(item.id); }} /></> : <div className="invoice-layout">
      <div className="invoice-main">
        <section className="invoice-card"><div className="invoice-types" role="group" aria-label="Kind of document">{TYPES.map((type) => <button key={type} type="button" aria-pressed={invoice.type === type} onClick={() => bill.setType(type)}>{type.replace(" Invoice", "")}{type !== "Quotation" && <span> Invoice</span>}</button>)}</div>
          <div className="invoice-two"><label>Number<input placeholder="VE/26-27/001" {...field("number")} /></label><label>Date<input type="date" {...field("date")} /></label></div>
          {taken && <p className="admin-banner invoice-hint">{invoice.number} is already used on another saved {invoice.type.toLowerCase()}.</p>}
        </section>
        <Customer key={invoice.id} bill={bill} />
        <section><div className="invoice-items-head"><h2>Items <span>{lines.length}</span></h2></div>
          <ol className="invoice-rows">{lines.map((line, index) => <Row key={line.id} line={line} index={index} change={changeLine(line.id)} onEdit={() => setEditing(line.id)} />)}</ol>
          <div className="invoice-add"><button className="switch-btn" onClick={() => setSheet("picker")}>+ Add products</button><button className="admin-button" onClick={() => { const line = blankLine(); bill.add(line); setEditing(line.id); }}>+ Type my own item</button></div>
          {lines.length > 1 && <details className="admin-optional"><summary>Change every price by %</summary><form className="invoice-all" onSubmit={(e) => { e.preventDefault(); setLines((items) => items.map((line) => ({ ...line, ...all }))); setStatus(Number(all.percent) > 0 ? `All prices ${all.direction === "up" ? "increased" : "reduced"} by ${all.percent}%` : "Percentages cleared"); }}><PercentControl name="all items" {...all} onChange={(fields) => setAll({ ...all, ...fields })} /><button className="admin-button">Apply to all</button></form></details>}
        </section>
      </div>
      <aside>
        <section className="invoice-card invoice-totals"><h2>Total</h2>
          <dl><div><dt>Subtotal</dt><dd>₹{money(sums.subtotal)}</dd></div>
            <div><dt><label>Discount<span className="invoice-discount"><Amount aria-label="Discount" placeholder="0" {...field("discount")} /><select aria-label="Discount type" {...field("discountType")}><option value="percent">%</option><option value="amount">₹</option></select></span></label></dt><dd>{sums.discount > 0 && "−"}₹{money(sums.discount)}</dd></div>
            {sums.taxes.map((tax) => <div key={tax.label}><dt>{tax.label}</dt><dd>₹{money(tax.amount)}</dd></div>)}
            {sums.roundOff !== 0 && <div><dt>Round off</dt><dd>{sums.roundOff > 0 ? "+" : "−"}₹{money(Math.abs(sums.roundOff))}</dd></div>}
            <div className="grand"><dt>Grand total</dt><dd>₹{money(sums.total)}</dd></div></dl>
          {invoice.taxMode === "split" && elsewhere && <div className="admin-banner invoice-hint">This customer’s GSTIN is from {elsewhere}, which normally means IGST.<button className="admin-button" onClick={() => patch({ taxMode: "igst", references: invoice.references.map(([label, value]) => [label, /place of supply/i.test(label) ? elsewhere : value]) })}>Use IGST</button></div>}
          <details className="admin-optional"><summary>GST and rounding</summary><div className="admin-fields">
            <label>Tax<select {...field("taxMode")}><option value="split">CGST + SGST (same state)</option><option value="igst">IGST (other state)</option><option value="none">No tax</option></select></label>
            {invoice.taxMode === "split" && <div className="invoice-two"><label>CGST %<Amount {...field("cgst")} /></label><label>SGST %<Amount {...field("sgst")} /></label></div>}
            {invoice.taxMode === "igst" && <label>IGST %<Amount {...field("igst")} /></label>}
            <label className="invoice-check"><input type="checkbox" checked={invoice.roundOff} onChange={(e) => patch({ roundOff: e.target.checked })} />Round to the nearest rupee</label>
          </div></details>
        </section>
        <section className="invoice-card invoice-more"><h2>Also on the page</h2>
          {[["business", "Our details", [business.name, business.phone, business.email]],
            ["terms", "Terms and references", [invoice.due && `${dueLabel(invoice.type)}: ${showDate(invoice.due)}`, ...listed(invoice.terms), ...listed(invoice.references)]],
            ["messages", "Messages", [introduction(invoice).replace(/\n/g, " ")]]]
            .map(([id, title, summary]) => <button key={id} type="button" onClick={() => setSheet(id)}><span><strong>{title}</strong><span className="admin-muted">{summary.filter(Boolean).join(" · ")}</span></span><span className="invoice-edit">Edit</span></button>)}
        </section>
      </aside>
    </div>}
    {view === "edit" && <div className="admin-bottom-action"><div><strong className="invoice-bar-total">₹{money(sums.total)}</strong><span role="status" className="admin-muted">{incomplete ? `${incomplete} to complete` : bill.unsaved ? "Not saved yet" : status}</span></div><div className="invoice-bar-buttons"><button className="admin-button" disabled={!lines.length} onClick={() => { bill.save(); setStatus("Saved"); }}>Save</button><button className="switch-btn" disabled={!lines.length} onClick={preview}>Preview and send</button></div></div>}
    {sheet === "picker" && <ProductPicker state={state} bill={bill} onCustom={(line) => { bill.add(line); close(); setEditing(line.id); }} onClose={close} />}
    {sheet === "business" && <BusinessSheet business={business} setBusiness={bill.setBusiness} onClose={close} />}
    {sheet === "terms" && <TermsSheet invoice={invoice} patch={patch} onClose={close} />}
    {sheet === "messages" && <MessagesSheet invoice={invoice} business={business} patch={patch} onClose={close} />}
    {sheet === "preview" && <InvoicePreview invoice={invoice} business={business} onSend={() => { bill.save(); setStatus("Saved"); }} onClose={close} />}
    {edited > -1 && <ItemSheet key={editing} line={lines[edited]} index={edited} count={lines.length} change={changeLine(editing)} setLines={setLines} onClose={() => setEditing(null)} />}
  </>;
}
