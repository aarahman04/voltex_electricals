import { useEffect, useRef, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { TYPES, blankLine, closing, dueLabel, introduction, lineAmount, makeBackup, money, readBackup, showDate, taxAdvice, today, totals, unitPrice, validGstin, withOption, withPlace } from "../../lib/admin/invoice.js";
import InvoicePreview from "./InvoicePreview.jsx";
import PaperView from "./PaperView.jsx";
import PasteList from "./PasteList.jsx";
import QuickAdd from "./QuickAdd.jsx";
import ProductPicker from "./ProductPicker.jsx";
import Sheet from "./Sheet.jsx";
import { isCommand, keyName } from "../../lib/admin/keys.js";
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

function Quantity({ line, name, change, cell }) {
  const step = (by) => change({ qty: String(Math.max(0, Math.round(((Number(line.qty) || 0) + by) * 1000) / 1000)) });
  return <div className="invoice-qty"><button type="button" aria-label={`One less, ${name}`} onClick={() => step(-1)}>−</button><Amount data-cell={cell} aria-label={`Quantity, ${name}`} value={line.qty} onFocus={(e) => e.target.select()} onChange={(e) => change({ qty: e.target.value })} /><button type="button" aria-label={`One more, ${name}`} onClick={() => step(1)}>+</button></div>;
}

function OptionSelect({ line, choose }) {
  return line.options.length > 0 && <select aria-label={`Option, ${line.description}`} value={line.options.findIndex((o) => o.description === line.description)} onChange={(e) => { const { description, code } = line.options[e.target.value]; choose({ description, code }); }}><option value={-1} disabled>Choose option</option>{line.options.map((option, i) => <option key={i} value={i}>{option.label || "Standard"}{option.code && ` (${option.code})`}</option>)}</select>;
}

// Quantity and price are the two things every item needs, so they're on the
// row. Everything else about it is one tap away.
function Row({ line, index, change, choose, onEdit, onRemove }) {
  const name = line.description || `item ${index + 1}`;
  const percent = Number(line.percent);
  return <li className="invoice-row">
    <button type="button" className="invoice-row-name" aria-label={`Edit ${name}`} onClick={onEdit}><span>{index + 1}.</span><strong data-missing={!line.description.trim() || undefined}>{line.description || "No name yet"}</strong><span className="invoice-edit">Edit</span></button>
    <OptionSelect line={line} choose={choose} />
    <div className="invoice-row-numbers"><Quantity line={line} name={name} change={change} cell={`qty-${index}`} /><span aria-hidden="true">×</span><label className="invoice-price">₹<Amount data-cell={`price-${index}`} onFocus={(e) => e.target.select()} aria-label={`Unit price, ${name}`} placeholder="Price" data-missing={!(Number(line.price) > 0)} value={line.price} onChange={(e) => change({ price: e.target.value })} /></label></div>
    <div className="invoice-row-total"><button type="button" className="admin-chip" onClick={onEdit}>{percent > 0 ? `${line.direction === "up" ? "+" : "−"}${percent}% · ₹${money(unitPrice(line))} each` : "+/− %"}</button><strong>₹{money(lineAmount(line))}</strong><button type="button" className="invoice-row-remove" aria-label={`Remove ${name}`} title="Remove" onClick={onRemove}>×</button></div>
  </li>;
}

function ItemSheet({ line, index, count, change, choose, setLines, onRemove, onClose }) {
  const name = line.description || `item ${index + 1}`;
  const field = (key) => ({ value: line[key], onChange: (e) => change({ [key]: e.target.value }) });
  const move = (by) => setLines((lines) => { const next = [...lines]; [next[index + by], next[index]] = [next[index], next[index + by]]; return next; });
  return <Sheet title={`Item ${index + 1}`} onClose={onClose} footer={<><button className="admin-button admin-danger-text" onClick={onRemove}>Remove item</button><Done onClick={onClose} /></>}><div className="admin-fields">
    <label>Description<textarea rows={3} placeholder="What is it?" {...field("description")} /></label>
    <OptionSelect line={line} choose={choose} />
    <div className="invoice-two"><div><span className="invoice-label">Quantity</span><Quantity line={line} name={name} change={change} /></div><label>Unit<input list="invoice-units" {...field("unit")} /></label></div>
    <div className="invoice-two"><label>Unit price ₹<Amount placeholder="0" {...field("price")} /></label><div><span className="invoice-label">Change price by</span><PercentControl name={name} direction={line.direction} percent={line.percent} onChange={change} /></div></div>
    <p className="invoice-sum">{line.qty || 0} × ₹{money(unitPrice(line))} = <strong>₹{money(lineAmount(line))}</strong></p>
    <div className="invoice-two"><label>HSN code<input inputMode="numeric" {...field("hsn")} /></label><label>Item code<input {...field("code")} /></label></div>
    <div className="admin-row-actions">{count > 1 && <><button className="admin-button" disabled={index === 0} onClick={() => move(-1)}>↑ Move up</button><button className="admin-button" disabled={index === count - 1} onClick={() => move(1)}>↓ Move down</button></>}<button className="admin-button" onClick={() => { setLines((lines) => lines.toSpliced(index + 1, 0, { ...line, id: blankLine().id })); onClose(); }}>Duplicate</button></div>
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
  const { invoice, patch, others } = bill;
  const { customer } = invoice;
  const field = (key) => ({ autoComplete: "off", value: customer[key], onChange: (e) => patch({ customer: { ...customer, [key]: e.target.value } }) });
  // Customers from saved invoices, offered while the name is being typed.
  const typed = customer.name.trim().toLowerCase();
  const known = typed.length < 2 ? [] : [...new Map(others.map((item) => [item.customer.name.trim().toLowerCase(), item.customer]).reverse())]
    .filter(([name, details]) => name.includes(typed) && JSON.stringify(details) !== JSON.stringify(customer)).slice(0, 3);
  const gstin = customer.gstin.trim();
  const extra = [customer.address, gstin && `GSTIN ${gstin}`, customer.person, customer.shipTo && "Ship to added"].filter(Boolean).join(" · ").replace(/\n/g, ", ");
  return <section className="invoice-card" id="invoice-customer"><h2>Customer</h2><div className="admin-fields">
    <div className="admin-field-pair"><label>Customer name<input autoCapitalize="words" {...field("name")} /></label><label>Phone<input type="tel" {...field("phone")} /></label></div>
    {known.length > 0 && <div className="admin-chips invoice-known">{known.map(([name, details]) => <button type="button" className="admin-chip" key={name} onClick={() => patch({ customer: details })}>Fill in {details.name}</button>)}</div>}
    <details className="admin-optional"><summary>Address and GSTIN <span>{extra || "Also contact person, ship to"}</span></summary><div className="admin-fields">
      <label>Address<textarea rows={2} {...field("address")} /></label>
      <div className="admin-field-pair"><label>Customer GSTIN<input autoCapitalize="characters" {...field("gstin")} />{gstin && !validGstin(gstin) && <span className="admin-muted">Not a full GSTIN yet: 15 letters and numbers.</span>}</label><label>Kind attention (contact person)<input autoCapitalize="words" {...field("person")} /></label></div>
      <label>Ship to, if different<textarea rows={2} {...field("shipTo")} /></label>
    </div></details>
  </div></section>;
}

function Saved({ bill, onOpen, askConfirm }) {
  const [message, setMessage] = useState("");
  function backUp() {
    const url = URL.createObjectURL(new Blob([makeBackup(bill.saved, bill.business)], { type: "application/json" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = `Voltex invoices ${today()}.json`;
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 60000);
    setMessage("Backup downloaded. Send it to your other device and choose Restore there.");
  }
  async function restore(event) {
    const [file] = event.target.files;
    event.target.value = "";
    if (!file) return;
    try {
      const added = bill.restore(readBackup(await file.text()));
      setMessage(`${added} ${added === 1 ? "invoice" : "invoices"} added or updated.`);
    } catch (error) { setMessage(error.message); }
  }
  const remove = async (item) => { if (await askConfirm(`Delete ${item.type.toLowerCase()} ${item.number} for ${item.customer.name || "no customer name"}? This cannot be undone.`)) bill.remove(item.id); };
  const then = (action) => () => { action(); onOpen(); };
  return <>
    <div className="invoice-backup"><p className="admin-muted">Kept on this device only. Back up now and then, or to move them to another device.</p><div className="admin-row-actions"><button className="admin-button" disabled={!bill.saved.length} onClick={backUp}>Back up</button><label className="admin-button">Restore<input type="file" accept="application/json,.json" className="sr-only" onChange={restore} /></label></div>{message && <p role="status" className="admin-banner invoice-hint">{message}</p>}</div>
    {!bill.saved.length ? <div className="admin-empty plate"><div><h2>Nothing here yet</h2><p>Quotations and invoices are kept here by themselves.</p></div></div> : <div className="admin-restore-list invoice-saved">{bill.saved.map((item) => <article key={item.id}>
      <button type="button" className="invoice-saved-open" onClick={then(() => bill.open(item))}><span className="invoice-saved-name"><strong>{item.customer.name || "No customer name"}</strong><span className="invoice-edit">Open</span></span><span className="admin-muted">{[item.type, item.number, showDate(item.date)].filter(Boolean).join(" · ")}</span><span className="invoice-saved-total">₹{money(totals(item).total)}<span className="admin-muted">{item.sent ? `Sent ${showDate(item.sent)}` : "Not sent"}</span></span></button>
      <div className="admin-row-actions">{item.type !== "Tax Invoice" && <button className="admin-button invoice-convert" onClick={then(() => bill.toInvoice(item))}>Make tax invoice</button>}<button className="admin-button" onClick={then(() => bill.copy(item))}>Copy</button><button className="admin-button admin-danger-text" onClick={() => remove(item)}>Delete</button></div>
    </article>)}</div>}
  </>;
}

const STEPS = ["Customer", "Items", "Total"];
const PLACES = ["customer", "items", "total", "all"];

export default function Invoice({ state, bill }) {
  const { invoice, business, patch, setLines } = bill;
  const { confirm: askConfirm, confirmation } = useConfirm();
  // Phones show one step at a time; wider screens show them all. The place is
  // in the address, so a phone's Back goes back a step, not out of the invoice.
  const [params, setParams] = useSearchParams();
  const [first] = useState(invoice.lines.length ? 1 : 0);
  const [last, setLast] = useState(first);
  const place = PLACES.indexOf(params.get("at"));
  const view = place === 3 ? "saved" : "edit";
  const step = place < 0 || place === 3 ? first : place;
  const [sheet, setSheet] = useState(null);
  const [editing, setEditing] = useState(null);
  const [all, setAll] = useState({ direction: "up", percent: "" });
  const [status, setStatus] = useState("");
  const [undo, setUndo] = useState(null);
  const [wide, setWide] = useState(() => window.matchMedia("(min-width: 1000px)").matches);
  const top = useRef(null);
  useEffect(() => {
    const media = window.matchMedia("(min-width: 1000px)");
    const update = () => setWide(media.matches);
    media.addEventListener("change", update);
    return () => media.removeEventListener("change", update);
  }, []);
  // The place picked on the paper may only show after the next render.
  const target = useRef(null);
  function goToTarget() {
    const section = target.current && document.getElementById(target.current);
    if (!section?.getClientRects().length) return;
    target.current = null;
    section.scrollIntoView({ block: "center" });
    section.querySelector("input").focus({ preventScroll: true });
  }
  useEffect(goToTarget);
  // Back also closes whatever was open on top.
  useEffect(() => {
    const close = () => { setSheet(null); setEditing(null); };
    window.addEventListener("popstate", close);
    return () => window.removeEventListener("popstate", close);
  }, []);
  const { customer, lines } = invoice;
  const sums = totals(invoice);
  const incomplete = lines.filter((line) => !line.description.trim() || lineAmount(line) === 0).length;
  const field = (key) => ({ value: invoice[key], onChange: (e) => patch({ [key]: e.target.value }) });
  const changeLine = (id) => (fields) => setLines((items) => items.map((item) => (item.id === id ? { ...item, ...fields } : item)));
  const choose = (id) => (option) => setLines((items) => items.map((item) => (item.id === id ? withOption(item, option, bill.items) : item)));
  const edited = lines.findIndex((line) => line.id === editing);
  const close = () => setSheet(null);
  const listed = (pairs) => pairs.filter(([, value]) => value).map(([label, value]) => `${label}: ${value}`);
  const kind = invoice.type === "Quotation" ? "quotation" : "invoice";
  const taken = invoice.number && bill.others.some((item) => item.type === invoice.type && item.number === invoice.number);
  const advice = taxAdvice(invoice, business);
  const missing = [!invoice.number && `${kind} number`, !customer.name.trim() && "customer’s name", invoice.type === "Tax Invoice" && !business.gstin && "GSTIN of ours"].filter(Boolean);
  const done = [!missing.length, lines.length > 0 && !incomplete, Boolean(invoice.sent)];

  function goTo(next) {
    setLast(next);
    if (next !== place) setParams({ tab: "invoice", at: PLACES[next] }, { replace: wide });
    if (!wide) requestAnimationFrame(() => top.current?.scrollIntoView({ block: "start" }));
  }
  function fresh() { setStatus(""); setUndo(null); }
  function newOne() { bill.start(); fresh(); goTo(0); }
  function removeLine(line) {
    const index = lines.indexOf(line);
    setEditing(null);
    setLines((items) => items.filter((item) => item.id !== line.id));
    setUndo({ line, index });
  }
  function typeItem(line = blankLine()) { bill.add(line); close(); setEditing(line.id); }
  // Tapping a part of the paper opens the place to change it.
  function pick(part, index) {
    close();
    if (part === "item") return setEditing(lines[index]?.id);
    if (["business", "terms", "messages"].includes(part)) return setSheet(part);
    goTo(part === "totals" ? 2 : 0);
    target.current = `invoice-${part}`;
    requestAnimationFrame(goToTarget);
  }
  // Like a spreadsheet: Enter goes from quantity to price to the next product,
  // and the arrow keys go up and down the column.
  function onCellKey(event) {
    const [column, row] = event.target.dataset.cell?.split("-") ?? [];
    if (!column || event.nativeEvent.isComposing) return;
    const cell = (name) => document.querySelector(`[data-cell="${name}"]`);
    const next = {
      Enter: () => (column === "qty" ? cell(`price-${row}`) : document.querySelector("[data-quick-search]")),
      ArrowDown: () => cell(`${column}-${Number(row) + 1}`),
      ArrowUp: () => cell(`${column}-${Number(row) - 1}`),
    }[event.key];
    if (!next) return;
    // Arrow keys would otherwise change the number.
    event.preventDefault();
    next()?.focus();
  }
  // A product that's already on the invoice only had its quantity raised.
  function onAdded(line) {
    const index = line.uid ? lines.findIndex((item) => item.uid === line.uid) : -1;
    nextCell.current = `qty-${index === -1 ? lines.length : index}`;
  }
  const nextCell = useRef(null);
  useEffect(() => {
    const cell = nextCell.current && document.querySelector(`[data-cell="${nextCell.current}"]`);
    if (!cell) return;
    nextCell.current = null;
    cell.focus();
    cell.scrollIntoView({ block: "nearest" });
  });
  const printing = useRef(null);
  useEffect(() => { printing.current = view === "edit" && lines.length > 0 && !sheet && preview; });
  useEffect(() => {
    // Ctrl P or ⌘P checks the invoice first, and names the file properly.
    const onPrint = (event) => { if (isCommand(event, "p") && printing.current) { event.preventDefault(); printing.current(); } };
    window.addEventListener("keydown", onPrint);
    return () => window.removeEventListener("keydown", onPrint);
  }, []);
  async function preview() {
    const problems = [incomplete > 0 && `${incomplete} ${incomplete === 1 ? "item has" : "items have"} no name, quantity or price.`, missing.length > 0 && `Missing: ${missing.join(", ")}.`].filter(Boolean);
    if (problems.length && !await askConfirm(`${problems.join(" ")} Continue anyway?`)) return;
    setSheet("preview");
  }

  return <>
    {confirmation}
    <datalist id="invoice-units">{["NOS", "MTR", "SET", "BOX", "PAC", "KG", "ROL", "PAIR"].map((unit) => <option key={unit} value={unit} />)}</datalist>
    <div className="invoice-top" ref={top}><h1 className="nameplate">{view === "saved" ? "All invoices" : invoice.type}</h1><button className="admin-button" onClick={newOne}>+ New</button><button className="admin-button" onClick={() => (view === "saved" ? goTo(last) : setParams({ tab: "invoice", at: "all" }))}>{view === "saved" ? "← Back" : `All (${bill.saved.length})`}</button></div>
    {bill.failed && <p role="alert" className="admin-banner admin-error">This browser could not store your invoice. Share or print it before you close this page.</p>}
    {view === "saved" ? <Saved bill={bill} askConfirm={askConfirm} onOpen={() => { fresh(); goTo(1); }} /> : <>
      <nav className="invoice-steps" aria-label="Steps">{STEPS.map((name, index) => <button key={name} type="button" aria-current={step === index ? "step" : undefined} onClick={() => goTo(index)}><span aria-hidden="true">{done[index] ? "✓" : index + 1}</span>{name}{index === 1 && lines.length > 0 && ` (${lines.length})`}</button>)}</nav>
      {invoice.sent && <div className="admin-banner invoice-sent">Sent on {showDate(invoice.sent)}. Changes here alter this {kind}.<span>{invoice.type !== "Tax Invoice" && <button className="admin-button" onClick={() => { bill.toInvoice(invoice); fresh(); goTo(0); }}>Make tax invoice</button>}<button className="admin-button" onClick={() => { bill.copy(invoice); fresh(); goTo(0); }}>Copy to a new one</button></span></div>}
      <div className="invoice-layout"><div className="invoice-form" data-step={step}>
        <div>
          <section className="invoice-card" id="invoice-number"><div className="invoice-types" role="group" aria-label="Kind of document">{TYPES.map((type) => <button key={type} type="button" aria-pressed={invoice.type === type} onClick={() => bill.setType(type)}>{type.replace(" Invoice", "")}{type !== "Quotation" && <span> Invoice</span>}</button>)}</div>
            <div className="invoice-two"><label>Number<input placeholder="VE/26-27/001" {...field("number")} /></label><label>Date<input type="date" {...field("date")} /></label></div>
            {taken && <p className="admin-banner invoice-hint">{invoice.number} is already used on another {invoice.type.toLowerCase()}.</p>}
          </section>
          <Customer key={invoice.id} bill={bill} />
        </div>
        <section><div className="invoice-items-head"><h2>Items <span>{lines.length}</span></h2></div>
          {lines.length > 0 && <div className="invoice-columns" aria-hidden="true"><span>Item</span><span>Quantity</span><span>Unit price</span><span>Amount</span></div>}
          <ol className="invoice-rows" onKeyDown={onCellKey}>{lines.map((line, index) => <Row key={line.id} line={line} index={index} change={changeLine(line.id)} choose={choose(line.id)} onEdit={() => setEditing(line.id)} onRemove={() => removeLine(line)} />)}</ol>
          {wide && <QuickAdd state={state} bill={bill} onAdded={onAdded} />}
          {!lines.length && <p className="invoice-none">No items yet. {wide ? "Type a product name below to add the first one." : "Search your products, paste the customer’s list, or type your own."}</p>}
          <div className="invoice-add"><button className={wide ? "admin-button" : "switch-btn"} onClick={() => setSheet("picker")}>{wide ? "Browse all products" : "+ Add products"}</button><button className="admin-button" onClick={() => setSheet("paste")}>Paste a list</button><button className="admin-button" onClick={() => typeItem()}>+ Type an item</button></div>
          {lines.length > 1 && <details className="admin-optional"><summary>Change every price by %</summary><form className="invoice-all" onSubmit={(e) => { e.preventDefault(); setLines((items) => items.map((line) => ({ ...line, ...all }))); setStatus(Number(all.percent) > 0 ? `All prices ${all.direction === "up" ? "up" : "down"} ${all.percent}%` : "Percentages cleared"); }}><PercentControl name="all items" {...all} onChange={(fields) => setAll({ ...all, ...fields })} /><button className="admin-button">Apply to all</button></form></details>}
        </section>
        <div>
          <section className="invoice-card invoice-totals" id="invoice-totals"><h2>Total</h2>
            <dl><div><dt>Subtotal</dt><dd>₹{money(sums.subtotal)}</dd></div>
              <div><dt><label>Discount<span className="invoice-discount"><Amount aria-label="Discount" placeholder="0" {...field("discount")} /><select aria-label="Discount type" {...field("discountType")}><option value="percent">%</option><option value="amount">₹</option></select></span></label></dt><dd>{sums.discount > 0 && "−"}₹{money(sums.discount)}</dd></div>
              {sums.taxes.map((tax) => <div key={tax.label}><dt>{tax.label}</dt><dd>₹{money(tax.amount)}</dd></div>)}
              {sums.roundOff !== 0 && <div><dt>Round off</dt><dd>{sums.roundOff > 0 ? "+" : "−"}₹{money(Math.abs(sums.roundOff))}</dd></div>}
              <div className="grand"><dt>Grand total</dt><dd>₹{money(sums.total)}</dd></div></dl>
            {advice && <div className="admin-banner invoice-hint">This customer’s GSTIN is from {advice.state}, which normally means {advice.taxMode === "igst" ? "IGST" : "CGST + SGST"}.<button className="admin-button" onClick={() => patch({ taxMode: advice.taxMode, references: withPlace(invoice.references, advice.state) })}>Use {advice.taxMode === "igst" ? "IGST" : "CGST + SGST"}</button></div>}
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
        </div>
      </div>
      {wide && <aside className="invoice-live" aria-label="The invoice as it will print">{sheet !== "preview" && <PaperView invoice={invoice} business={business} onPick={pick} />}</aside>}</div>
    </>}
    {view === "edit" && <div className="admin-bottom-action invoice-bar"><div><strong className="invoice-bar-total">₹{money(sums.total)}</strong>{undo ? <button type="button" className="invoice-undo" onClick={() => { setLines((items) => items.toSpliced(undo.index, 0, undo.line)); setUndo(null); }}>Item removed. Undo</button> : <span role="status" className="admin-muted">{incomplete ? `${incomplete} to complete` : status || (lines.length || customer.name ? "Saved" : "")}</span>}</div>
      {!wide && step < 2 ? <button className="switch-btn" onClick={() => goTo(step + 1)}>Next: {STEPS[step + 1].toLowerCase()}</button> : <button className="switch-btn" disabled={!lines.length} onClick={preview}>Check and send{wide && <kbd aria-hidden="true">{keyName("P")}</kbd>}</button>}</div>}
    {sheet === "picker" && <ProductPicker state={state} bill={bill} onCustom={typeItem} onClose={close} />}
    {sheet === "paste" && <PasteList bill={bill} onClose={close} />}
    {sheet === "business" && <BusinessSheet business={business} setBusiness={bill.setBusiness} onClose={close} />}
    {sheet === "terms" && <TermsSheet invoice={invoice} patch={patch} onClose={close} />}
    {sheet === "messages" && <MessagesSheet invoice={invoice} business={business} patch={patch} onClose={close} />}
    {sheet === "preview" && <InvoicePreview invoice={invoice} business={business} onPick={pick} onSent={bill.markSent} onClose={close} />}
    {edited > -1 && <ItemSheet key={editing} line={lines[edited]} index={edited} count={lines.length} change={changeLine(editing)} choose={choose(editing)} setLines={setLines} onRemove={() => removeLine(lines[edited])} onClose={() => setEditing(null)} />}
  </>;
}
