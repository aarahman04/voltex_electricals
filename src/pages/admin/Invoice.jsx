import { useEffect, useRef, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { HSN, UNITS } from "../../lib/admin/codes.js";
import { TYPES, blankInvoice, blankLine, closing, introduction, isOurPerson, lineAmount, lineCode, lineHsn, makeBackup, money, nextReferences, readBackup, sameName, showDate, taxAdvice, today, totals, unitPrice, validGstin, withOption, withPlace } from "../../lib/admin/invoice.js";
import { search } from "../../lib/search.js";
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

const PERCENTS = ["2", "5", "10"];

// The usual percentages as buttons, and a box for any other.
function PercentChoices({ percent, onChange, name, bill = false, children }) {
  const [custom, setCustom] = useState(Boolean(percent) && !PERCENTS.includes(percent));
  const usual = PERCENTS.map((value) => <button key={value} type="button" aria-pressed={!custom && percent === value} onClick={() => { setCustom(false); onChange(value); }}>{value}%</button>);
  const own = <button type="button" aria-pressed={custom} onClick={() => { setCustom(true); onChange(""); }}>{bill ? "Custom %" : "Custom"}</button>;
  return <>
    <div className="choices" data-bill={bill || undefined}>{children}{bill ? <>{own}{usual}</> : <>{usual}{own}</>}</div>
    {custom && <label className="choice-box">How many percent?<span><Amount aria-label={`Percent, ${name}`} placeholder="0" autoFocus={!percent} value={percent} onChange={(e) => onChange(e.target.value)} />%</span></label>}
  </>;
}

function PriceChange({ direction, percent, onChange, name }) {
  const [mode, setMode] = useState(Number(percent) > 0 ? direction : "");
  return <div className="price-change" role="group" aria-label={`Change the price, ${name}`}>
    <div className="choices">{[["", "No"], ["down", "Discount"], ["up", "Increase"]].map(([id, label]) => <button key={id} type="button" aria-pressed={mode === id} onClick={() => { setMode(id); onChange(id ? { direction: id } : { percent: "" }); }}>{label}</button>)}</div>
    {mode && <div><span className="invoice-label">{mode === "down" ? "How much discount?" : "How much more?"}</span><PercentChoices percent={percent} name={name} onChange={(value) => onChange({ percent: value })} /></div>}
  </div>;
}

function BillDiscount({ invoice, patch }) {
  const rupees = invoice.discountType === "amount";
  const percent = rupees ? "" : invoice.discount;
  const [box, setBox] = useState(rupees);
  const set = (discountType, discount) => patch({ discountType, discount });
  return <>
    <PercentChoices key={String(box)} bill percent={percent} name="whole bill" onChange={(value) => { setBox(false); set("percent", value); }}>
      <button type="button" aria-pressed={!box && !percent} onClick={() => { setBox(false); set("percent", ""); }}>No discount</button>
      <button type="button" aria-pressed={box} onClick={() => { setBox(true); set("amount", ""); }}>Amount in ₹</button>
    </PercentChoices>
    {box && <label className="choice-box">How many rupees off?<span>₹<Amount aria-label="Discount in rupees" placeholder="0" value={invoice.discount} onChange={(e) => set("amount", e.target.value)} /></span></label>}
  </>;
}

function Quantity({ line, name, change, cell }) {
  const step = (by) => change({ qty: String(Math.max(0, Math.round(((Number(line.qty) || 0) + by) * 1000) / 1000)) });
  return <div className="invoice-qty"><button type="button" aria-label={`One less, ${name}`} onClick={() => step(-1)}>−</button><Amount data-cell={cell} aria-label={`Quantity, ${name}`} value={line.qty} onFocus={(e) => e.target.select()} onChange={(e) => change({ qty: e.target.value })} /><button type="button" aria-label={`One more, ${name}`} onClick={() => step(1)}>+</button></div>;
}

function OptionSelect({ line, choose }) {
  return line.options.length > 0 && <label>Size or colour<select aria-label={`Option, ${line.description}`} value={line.options.findIndex((o) => o.description === line.description)} onChange={(e) => { const { description, code } = line.options[e.target.value]; choose({ description, code }); }}><option value={-1} disabled>Choose option</option>{line.options.map((option, i) => <option key={i} value={i}>{option.label || "Standard"}{option.code && ` (${option.code})`}</option>)}</select></label>;
}

const isEmpty = (line) => !line.uid && !line.description.trim() && !Number(line.price);
const changeText = (line) => `${Number(line.percent)}% ${line.direction === "up" ? "more" : "off"}`;

// On a phone each item reads like a line on a receipt, and tapping it opens the
// one screen where everything about it is changed.
function ReceiptRow({ line, index, onEdit }) {
  const priced = Number(line.price) > 0;
  const percent = Number(line.percent);
  const name = line.description || `item ${index + 1}`;
  return <li className="receipt-row"><button type="button" aria-label={`Edit ${name}`} onClick={onEdit}>
    <span className="receipt-name"><strong data-missing={!line.description.trim() || undefined}>{line.description || "No name yet"}</strong>{priced && <span className="invoice-edit">Edit</span>}</span>
    {priced ? <span className="receipt-sum">
      <span><span>Quantity</span><strong>{line.qty || 0}</strong></span>
      <span><span>Price of one</span><strong>{percent > 0 && <s>₹{money(Number(line.price))}</s>}₹{money(unitPrice(line))}</strong>{percent > 0 && <span className="receipt-change">{changeText(line)}</span>}</span>
      <span><span>Total</span><strong>₹{money(lineAmount(line))}</strong></span>
    </span> : <span className="receipt-missing">Tap to add the price</span>}
  </button></li>;
}

// On a computer, name, quantity and price are typed straight into the row.
function Row({ line, index, change, choose, onEdit, onRemove }) {
  const name = line.description || `item ${index + 1}`;
  const percent = Number(line.percent);
  return <li className="invoice-row">
    <div className="invoice-row-name"><span>{index + 1}.</span><textarea rows={1} data-cell={`name-${index}`} aria-label={`Name of item ${index + 1}`} placeholder="Type the product name" data-missing={!line.description.trim() || undefined} value={line.description} onChange={(e) => change({ description: e.target.value })} /><button type="button" className="invoice-edit" aria-label={`Edit ${name}`} onClick={onEdit}>Edit</button></div>
    <OptionSelect line={line} choose={choose} />
    <div className="invoice-cell" data-label="Quantity"><Quantity line={line} name={name} change={change} cell={`qty-${index}`} /></div>
    <label className="invoice-cell" data-label="Price of one"><span className="invoice-price">₹<Amount data-cell={`price-${index}`} onFocus={(e) => e.target.select()} aria-label={`Unit price, ${name}`} placeholder="Price" data-missing={!(Number(line.price) > 0)} value={line.price} onChange={(e) => change({ price: e.target.value })} /></span></label>
    <div className="invoice-cell" data-label="Discount"><button type="button" className="invoice-off" data-set={percent > 0 || undefined} aria-label={percent > 0 ? `${changeText(line)}, change it for ${name}` : `Add a discount, ${name}`} onClick={onEdit}>{percent > 0 ? <><strong>{changeText(line)}</strong><span>₹{money(unitPrice(line))} each</span></> : "None"}</button></div>
    <div className="invoice-cell invoice-row-total" data-label="Total"><strong>₹{money(lineAmount(line))}</strong></div>
    <button type="button" className="invoice-row-remove" aria-label={`Remove ${name}`} title="Remove" onClick={onRemove}>×</button>
  </li>;
}

function ItemSheet({ line, index, count, change, choose, setLines, added, onRemove, onAnother, onClose }) {
  const name = line.description || `item ${index + 1}`;
  const field = (key) => ({ value: line[key], onChange: (e) => change({ [key]: e.target.value }) });
  const move = (by) => setLines((lines) => { const next = [...lines]; [next[index + by], next[index]] = [next[index], next[index + by]]; return next; });
  const nameBox = useRef(null);
  // A new one starts at its name.
  useEffect(() => { if (!line.uid && !line.description) nameBox.current.focus(); }, []); // oxlint-disable-line react/exhaustive-deps
  const description = <label>{"Product name"}<textarea ref={nameBox} rows={2} placeholder="For example: 4 sqmm wire, red" {...field("description")} /></label>;
  const [named] = useState(Boolean(line.description.trim()));
  const hsn = lineHsn(line);
  const [typeHsn, setTypeHsn] = useState(false);
  const ownHsn = typeHsn || (hsn !== "" && !HSN.some(([code]) => code === hsn));
  const percent = Number(line.percent);
  const price = Number(line.price) || 0;
  return <Sheet title={line.uid || named ? "Edit product" : "Type it by hand"} onClose={onClose} footer={<><button className="admin-button admin-danger-text" onClick={onRemove}>Remove</button><button className="admin-button" onClick={onAnother}>+ Add another</button><Done onClick={onClose} /></>}><div className="admin-fields item-screen">
    {added && <p role="status" className="admin-banner admin-success">Added {added}. Now the next one.</p>}
    {description}
    <OptionSelect line={line} choose={choose} />
    <div><span className="invoice-label">How many?</span><Quantity line={line} name={name} change={change} /></div>
    <label>Price of one, before GST<span className="money-box">₹<Amount aria-label={`Unit price, ${name}`} placeholder="Type the price" {...field("price")} /></span></label>
    <div><span className="invoice-label">Change this price?</span><PriceChange name={name} direction={line.direction} percent={line.percent} onChange={change} /></div>
    <dl className="item-sum" aria-label="How the price adds up">
      <div><dt>Price of one</dt><dd>₹{money(price)}</dd></div>
      {percent > 0 && <div className="item-sum-change" data-down={line.direction === "down" || undefined}><dt>{percent}% {line.direction === "down" ? "discount" : "increase"}</dt><dd>{line.direction === "down" ? "−" : "+"}₹{money(Math.abs(unitPrice(line) - price))}</dd></div>}
      {percent > 0 && <div><dt>New price of one</dt><dd>₹{money(unitPrice(line))}</dd></div>}
      <div><dt>How many</dt><dd>× {line.qty || 0}</dd></div>
      <div className="grand"><dt>Total</dt><dd>₹{money(lineAmount(line))}</dd></div>
    </dl>
    <div className="invoice-two"><label>Counted in<select {...field("unit")}>{!UNITS.some(([unit]) => unit === line.unit) && <option>{line.unit}</option>}{UNITS.map(([unit, text]) => <option key={unit} value={unit}>{text} ({unit})</option>)}</select></label><label>Item code<input {...field("code")} value={lineCode(line)} /></label></div>
    <label>HSN code<select value={ownHsn ? "own" : hsn} onChange={(e) => { setTypeHsn(e.target.value === "own"); if (e.target.value !== "own") change({ hsn: e.target.value }); }}><option value="">Choose what it is</option>{HSN.map(([code, text]) => <option key={code} value={code}>{text} ({code})</option>)}<option value="own">Type another code</option></select></label>
    {ownHsn && <label>Type the HSN code<input inputMode="numeric" {...field("hsn")} value={hsn} /></label>}
    <p className="admin-muted">The item code and HSN code fill in from the product name. Change them only if you need to.</p>
    <div className="admin-row-actions">{count > 1 && <><button className="admin-button" disabled={index === 0} onClick={() => move(-1)}>↑ Move up</button><button className="admin-button" disabled={index === count - 1} onClick={() => move(1)}>↓ Move down</button></>}<button className="admin-button" onClick={() => { setLines((lines) => lines.toSpliced(index + 1, 0, { ...line, id: blankLine().id })); onClose(); }}>Make a copy</button></div>
  </div></Sheet>;
}

function AllPricesSheet({ setLines, onDone, onClose }) {
  const [all, setAll] = useState({ direction: "down", percent: "" });
  function apply() {
    setLines((items) => items.map((line) => ({ ...line, ...all })));
    onDone(Number(all.percent) > 0 ? `${all.percent}% ${all.direction === "down" ? "discount on" : "added to"} every item` : "Every item at its own price");
    onClose();
  }
  return <Sheet title="Change all prices" onClose={onClose} footer={<button className="switch-btn" onClick={apply}>Apply to all items</button>}><div className="admin-fields item-screen">
    <p className="admin-muted">This changes the price of every item on this bill. It replaces a discount you gave on a single item.</p>
    <PriceChange name="all items" {...all} onChange={(fields) => setAll({ ...all, ...fields })} />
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
    <input aria-label={label || `Row ${index + 1}`} placeholder="Optional" value={value} onChange={(e) => set(index, 1, e.target.value)} />
    <button type="button" className="admin-button" aria-label={`Remove ${label || `row ${index + 1}`}`} onClick={() => onChange(pairs.filter((_, i) => i !== index))}>×</button>
  </div>)}<button type="button" className="admin-button" onClick={() => onChange([...pairs, ["", ""]])}>{addLabel}</button></div>;
}

function TermsSheet({ invoice, patch, onClose }) {
  return <Sheet title="Terms and references" onClose={onClose} footer={<Done onClick={onClose} />}><div className="admin-fields">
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

// Our own person on the job. The same rows are under "Terms and references",
// where they can be renamed ("Project manager") or more added.
function OurPerson({ invoice, patch, onMore }) {
  const rows = invoice.references;
  return <section className="invoice-card" id="invoice-ours"><h2>Our person in charge</h2><div className="admin-fields">
    <div className="admin-field-pair">{rows.map(([label, value], index) => (label.trim() || value) && isOurPerson(label) && <label key={index}>{{ "Sales rep.": "Our person’s name", Mobile: "Our person’s phone" }[label] ?? label}<input autoComplete="off" type={/mobile|phone/i.test(label) ? "tel" : "text"} value={value} onChange={(e) => patch({ references: rows.with(index, [label, e.target.value]) })} /></label>)}</div>
    <p className="admin-muted">Filled in on every new bill. A change here is for this bill only.</p>
    <button type="button" className="admin-button" onClick={onMore}>Change titles, PO number, place of supply</button>
  </div></section>;
}

function Customer({ bill, onPick }) {
  const { invoice, patch, customers } = bill;
  const { customer } = invoice;
  const field = (key) => ({ autoComplete: "off", value: customer[key], onChange: (e) => patch({ customer: { ...customer, [key]: e.target.value } }) });
  const known = customer.name.trim() && customers.find((item) => sameName(item, customer));
  const same = known && Object.keys(customer).every((key) => customer[key] === known[key]);
  const gstin = customer.gstin.trim();
  return <section className="invoice-card" id="invoice-customer"><h2>Customer details</h2><div className="admin-fields">
    <button type="button" className="admin-button" onClick={onPick}>Choose a saved customer</button>
    <label>Customer or company name<input autoCapitalize="words" {...field("name")} /></label>
    <div className="admin-field-pair"><label>Company phone<input type="tel" {...field("office")} /></label><label>GST number (GSTIN)<input autoCapitalize="characters" {...field("gstin")} />{gstin && !validGstin(gstin) && <span className="admin-muted">Not a full GSTIN yet: 15 letters and numbers.</span>}</label></div>
    <label>Company address<textarea rows={2} {...field("address")} /></label>
    <div className="admin-field-pair"><label>Person in charge<input autoCapitalize="words" {...field("person")} /></label><label>Person’s phone<input type="tel" {...field("phone")} /></label></div>
    <label>Delivery address<textarea rows={2} {...field("shipTo")} /></label>
    <button type="button" className="admin-button customer-save" disabled={!customer.name.trim() || same} onClick={() => bill.saveCustomer(customer)}>{same ? "Customer saved ✓" : known ? "Save the changes to this customer" : "Save this customer"}</button>
  </div></section>;
}

// The ones saved with the button, then anyone else billed before.
function CustomerSheet({ bill, askConfirm, onClose }) {
  const { invoice, patch, customers, others } = bill;
  const [find, setFind] = useState("");
  const billed = others.map((item) => item.customer).filter((item, index, all) => item.name.trim() && !customers.some((mine) => sameName(mine, item)) && all.findIndex((other) => sameName(other, item)) === index);
  const words = find.toLowerCase().split(/\s+/).filter(Boolean);
  const matching = (list) => list.filter((item) => words.every((word) => Object.values(item).join(" ").toLowerCase().includes(word)));
  const groups = [["Saved customers", matching(customers)], ["From earlier bills", matching(billed)]].filter(([, list]) => list.length);
  function pick(customer) {
    // Someone else's PO number and state don't belong on this one's bill.
    const moved = invoice.customer.name.trim() && !sameName(invoice.customer, customer);
    patch({ customer: { ...blankInvoice().customer, ...customer }, ...(moved ? { references: nextReferences(invoice.references, bill.business) } : {}) });
    onClose();
  }
  return <Sheet title="Choose a customer" onClose={onClose}>
    {customers.length + billed.length > 0 && <Find label="Search by name or phone" value={find} onChange={setFind} />}
    {!groups.length && <p className="admin-muted">{words.length ? "No customer matches that." : "No customers saved yet. Fill in their details and tap “Save this customer”, and they will be here next time."}</p>}
    {groups.map(([title, list]) => <div key={title}><h3 className="spec invoice-pick-heading">{title}</h3><ul className="customer-list">{list.map((item) => <li key={item.name}>
      <button type="button" onClick={() => pick(item)}><strong>{item.name}</strong><span className="admin-muted">{[item.person, item.phone || item.office, item.address.replace(/\n/g, ", ")].filter(Boolean).join(" · ")}</span></button>
      {customers.includes(item) && <button type="button" className="admin-button" aria-label={`Remove ${item.name} from saved customers`} onClick={async () => { if (await askConfirm(`Remove ${item.name} from your saved customers? Their bills stay.`)) bill.forgetCustomer(item); }}>×</button>}
    </li>)}</ul></div>)}
  </Sheet>;
}

// Long enough that scrolling to find something gets tiring.
const LONG = 5;

function Find({ label, value, onChange, children }) {
  return <div className="find"><input type="search" enterKeyHint="search" autoComplete="off" aria-label={label} placeholder={label} value={value} onChange={(e) => onChange(e.target.value)} />{children}</div>;
}

function Saved({ bill, onOpen, askConfirm }) {
  const [find, setFind] = useState("");
  const words = find.toLowerCase().split(/\s+/).filter(Boolean);
  const found = bill.saved.filter((item) => {
    const text = [item.customer.name, item.customer.phone, item.number, item.type, showDate(item.date)].join(" ").toLowerCase();
    return words.every((word) => text.includes(word));
  });
  const [message, setMessage] = useState("");
  function backUp() {
    const url = URL.createObjectURL(new Blob([makeBackup(bill.saved, bill.business, bill.customers)], { type: "application/json" }));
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
  const remove = async (item) => { if (await askConfirm(`Delete ${item.type.toLowerCase()} ${item.number} for ${item.customer.name || "no customer name"}? This cannot be undone.`, { yes: "Delete", no: "Keep it" })) bill.remove(item.id); };
  const then = (action) => () => { action(); onOpen(); };
  return <>
    <div className="invoice-backup"><p className="admin-muted">Kept on this device only. Back up now and then, or to move them to another device.</p><div className="admin-row-actions"><button className="admin-button" disabled={!bill.saved.length} onClick={backUp}>Back up</button><label className="admin-button">Restore<input type="file" accept="application/json,.json" className="sr-only" onChange={restore} /></label></div>{message && <p role="status" className="admin-banner invoice-hint">{message}</p>}</div>
    {!bill.saved.length ? <div className="admin-empty plate"><div><h2>Nothing here yet</h2><p>Quotations and invoices are kept here by themselves.</p></div></div> : <>{bill.saved.length > LONG && <Find label="Find a bill: name, number, date" value={find} onChange={setFind} />}{!found.length && <p className="invoice-none">No saved bill matches “{find}”.</p>}<div className="admin-restore-list invoice-saved">{found.map((item) => <article key={item.id}>
      <button type="button" className="invoice-saved-open" onClick={then(() => bill.open(item))}><span className="invoice-saved-name"><strong>{item.customer.name || "No customer name"}</strong><span className="invoice-edit">Open</span></span><span className="admin-muted">{[item.type, item.number, showDate(item.date), item.due && `Expires ${showDate(item.due)}`].filter(Boolean).join(" · ")}</span><span className="invoice-saved-total">₹{money(totals(item).total)}<span className="admin-muted">{item.sent ? `Sent ${showDate(item.sent)}` : "Not sent"}</span></span></button>
      <div className="admin-row-actions">{item.type !== "Tax Invoice" && <button className="admin-button invoice-convert" onClick={then(() => bill.toInvoice(item))}>Make tax invoice</button>}<button className="admin-button" onClick={then(() => bill.copy(item))}>Copy</button><button className="admin-button admin-danger-text" onClick={() => remove(item)}>Delete</button></div>
    </article>)}</div></>}
  </>;
}

const STEPS = ["Customer", "Products", "Total"];
const KINDS = { Quotation: "A price offer, before they buy", "Tax Invoice": "The GST bill, when they buy", "Proforma Invoice": "Asks for payment before the bill" };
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
    const box = section.querySelector("input, .choices button");
    box.focus({ preventScroll: true });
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
  const unfinished = lines.filter((line) => !line.description.trim() || lineAmount(line) === 0);
  const incomplete = unfinished.length;
  const field = (key) => ({ value: invoice[key], onChange: (e) => patch({ [key]: e.target.value }) });
  const changeLine = (id) => (fields) => setLines((items) => items.map((item) => (item.id === id ? { ...item, ...fields } : item)));
  const choose = (id) => (option) => setLines((items) => items.map((item) => (item.id === id ? withOption(item, option, bill.items) : item)));
  // Searching the items already on this bill, by the same rules as products.
  const [find, setFind] = useState("");
  const finding = lines.length > LONG ? find.trim() : "";
  const match = finding && search(lines.map((line) => ({ id: line.id, title: line.description, variants: [{ sku: lineCode(line) }] })), finding);
  const found = match && new Set(match.closest ? [] : match.items.map((item) => item.id));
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
  function fresh() { setStatus(""); setUndo(null); setFind(""); }
  // Straight to the next item without a price, however long the list is.
  function finish() {
    setFind("");
    if (!wide) return setEditing(unfinished[0].id);
    nextCell.current = `price-${lines.indexOf(unfinished[0])}`;
    requestAnimationFrame(goToCell);
  }
  function newOne() { bill.start(); fresh(); goTo(0); }
  function removeLine(line) {
    const index = lines.indexOf(line);
    setEditing(null);
    setLines((items) => items.filter((item) => item.id !== line.id));
    setUndo({ line, index });
  }
  function typeItem(line = blankLine()) {
    close();
    setFind("");
    if (!wide) { bill.add(line); return setEditing(line.id); }
    // On a computer it's typed into the row itself. One empty row is enough.
    const empty = lines.findIndex(isEmpty);
    nextCell.current = `name-${line.description || empty === -1 ? lines.length : empty}`;
    if (line.description || empty === -1) bill.add(line);
    else requestAnimationFrame(goToCell);
  }
  // Straight on to the next one, without closing in between.
  const [added, setAdded] = useState(null);
  function typeAnother(done) {
    closeItem(done);
    const line = blankLine();
    bill.add(line);
    setEditing(line.id);
    setAdded(isEmpty(done) ? null : { id: line.id, name: done.description || "it" });
  }
  // One opened by mistake and left empty shouldn't stay on the bill.
  function closeItem(line) {
    setEditing(null);
    if (isEmpty(line)) setLines((items) => items.filter((item) => item.id !== line.id));
  }
  // Tapping a part of the paper opens the place to change it.
  function pick(part, index) {
    close();
    if (part === "item") return setEditing(lines[index]?.id);
    if (["business", "terms", "messages"].includes(part)) return setSheet(part);
    goTo(part === "totals" ? 2 : 0);
    target.current = `invoice-${part}`;
    requestAnimationFrame(goToTarget);
  }
  // Like a spreadsheet: Enter goes from name to quantity to price to the next product,
  // and the arrow keys go up and down the column.
  function onCellKey(event) {
    const [column, row] = event.target.dataset.cell?.split("-") ?? [];
    if (!column || event.nativeEvent.isComposing) return;
    const cell = (name) => document.querySelector(`[data-cell="${name}"]`);
    const next = {
      Enter: () => ({ name: cell(`qty-${row}`), qty: cell(`price-${row}`) })[column] ?? document.querySelector(lines[row].uid ? "[data-quick-search]" : "[data-by-hand]"),
      ...column !== "name" && { ArrowDown: () => cell(`${column}-${Number(row) + 1}`),
      ArrowUp: () => cell(`${column}-${Number(row) - 1}`) },
    }[event.key];
    if (!next) return;
    // Arrow keys would otherwise change the number.
    event.preventDefault();
    next()?.focus();
  }
  // A product that's already on the invoice only had its quantity raised.
  function onAdded(line) {
    setFind("");
    const index = line.uid ? lines.findIndex((item) => item.uid === line.uid) : -1;
    nextCell.current = `qty-${index === -1 ? lines.length : index}`;
  }
  const nextCell = useRef(null);
  function goToCell() {
    const cell = nextCell.current && document.querySelector(`[data-cell="${nextCell.current}"]`);
    if (!cell) return;
    nextCell.current = null;
    cell.focus();
    cell.scrollIntoView({ block: "center" });
  }
  useEffect(goToCell);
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
    if (problems.length && !await askConfirm(`${problems.join(" ")} `.trim(), { title: "Something is missing", yes: "Continue anyway", no: "Go back and fix" })) return;
    setSheet("preview");
  }

  return <>
    {confirmation}
    <div className="invoice-top" ref={top}><h1 className="nameplate">{view === "saved" ? "Saved bills" : invoice.type}</h1><button className="admin-button" onClick={newOne}>+ New</button><button className="admin-button" onClick={() => (view === "saved" ? goTo(last) : setParams({ tab: "invoice", at: "all" }))}>{view === "saved" ? "← Back" : `Saved (${bill.saved.length})`}</button></div>
    {bill.failed && <p role="alert" className="admin-banner admin-error">This browser could not store your invoice. Share or print it before you close this page.</p>}
    {view === "saved" ? <Saved bill={bill} askConfirm={askConfirm} onOpen={() => { fresh(); goTo(1); }} /> : <>
      <nav className="invoice-steps" aria-label="Steps">{STEPS.map((name, index) => <button key={name} type="button" aria-current={step === index ? "step" : undefined} onClick={() => goTo(index)}><strong><span aria-hidden="true">{done[index] ? "✓" : index + 1}</span>{name}</strong><span>{[customer.name.trim() || "Add details", lines.length ? `${lines.length} ${lines.length === 1 ? "item" : "items"}` : "Add items", lines.length ? "Check, send" : "Nothing yet"][index]}</span></button>)}</nav>
      {invoice.sent && <div className="admin-banner invoice-sent">Sent on {showDate(invoice.sent)}. Changes here alter this {kind}.<span>{invoice.type !== "Tax Invoice" && <button className="admin-button" onClick={() => { bill.toInvoice(invoice); fresh(); goTo(0); }}>Make tax invoice</button>}<button className="admin-button" onClick={() => { bill.copy(invoice); fresh(); goTo(0); }}>Copy to a new one</button></span></div>}
      <div className="invoice-layout"><div className="invoice-form" data-step={step}>
        <div>
          <section className="invoice-card"><h2>What are you making?</h2><div className="invoice-types" role="group" aria-label="Kind of document">{TYPES.map((type) => <button key={type} type="button" className="pick-row" aria-pressed={invoice.type === type} onClick={() => bill.setType(type)}><strong>{type}</strong><span>{KINDS[type]}</span></button>)}</div>
            <div id="invoice-number"><label>Bill number<input maxLength={16} {...field("number")} /></label><p className="admin-muted number-note">The number goes up by one with every new bill, whoever the customer is. If your last bill had another number, type the next one here once and it carries on from there.</p>
              <div className="invoice-two invoice-dates"><label>Made on<input type="date" {...field("date")} /></label><label>Expires on<input type="date" min={invoice.date} {...field("due")} /></label></div>
              {invoice.due ? <button type="button" className="admin-button" onClick={() => patch({ due: "" })}>Remove the expiry date</button> : <p className="admin-muted">Leave “Expires on” empty if there is no expiry. It won’t be printed.</p>}
              {invoice.due && invoice.due < invoice.date && <p className="admin-banner invoice-hint">The expiry date is before the date it was made.</p>}</div>
            {taken && <p className="admin-banner invoice-hint">{invoice.number} is already used on another {invoice.type.toLowerCase()}.</p>}
          </section>
          <Customer key={invoice.id} bill={bill} onPick={() => setSheet("customers")} />
          <OurPerson invoice={invoice} patch={patch} onMore={() => setSheet("terms")} />
        </div>
        <section><div className="invoice-items-head"><h2>Products <span>{lines.length}</span></h2></div>
          {lines.length > LONG && <Find label="Find on this bill" value={find} onChange={setFind}>{!wide && <button type="button" className="switch-btn" onClick={() => setSheet("picker")}>+ Add</button>}</Find>}
          {found && <p className="find-count" role="status">{found.size ? `${found.size} of ${lines.length} products` : `“${finding}” is not on this bill.`}</p>}
          {wide && lines.length > 0 && <div className="invoice-columns" aria-hidden="true"><span>Product</span><span>Quantity</span><span>Price of one</span><span>Discount</span><span>Total</span></div>}
          <ol className="invoice-rows" onKeyDown={onCellKey}>{lines.map((line, index) => found && !found.has(line.id) ? null : !wide ? <ReceiptRow key={line.id} line={line} index={index} onEdit={() => setEditing(line.id)} /> : <Row key={line.id} line={line} index={index} change={changeLine(line.id)} choose={choose(line.id)} onEdit={() => setEditing(line.id)} onRemove={() => removeLine(line)} />)}</ol>
          {wide && <QuickAdd state={state} bill={bill} onAdded={onAdded} />}
          {!lines.length && <p className="invoice-none">{wide ? "Nothing here yet. Search for a product above, or type it by hand." : "Nothing here yet. Search the website’s products, or type your own by hand."}</p>}
          <div className="invoice-add"><button className={wide ? "admin-button" : "switch-btn"} onClick={() => setSheet("picker")}>{wide ? "Browse website products" : "Search website products"}</button><button className="admin-button by-hand" data-by-hand onClick={() => typeItem()}>+ Type it by hand</button><button className="admin-button" onClick={() => setSheet("paste")}>Paste a WhatsApp list</button></div>
          {lines.length > 1 && <button className="admin-button invoice-custom" onClick={() => setSheet("prices")}>Discount or increase on all items</button>}
        </section>
        <div>
          <section className="invoice-card" id="invoice-totals"><h2>Discount on the whole bill?</h2><BillDiscount key={invoice.id} invoice={invoice} patch={patch} /></section>
          <section className="invoice-card"><h2>GST</h2>
            {advice && <div className="admin-banner invoice-hint">This customer’s GSTIN is from {advice.state}, which normally means {advice.taxMode === "igst" ? "IGST" : "CGST + SGST"}.<button className="admin-button" onClick={() => patch({ taxMode: advice.taxMode, references: withPlace(invoice.references, advice.state) })}>Use {advice.taxMode === "igst" ? "IGST" : "CGST + SGST"}</button></div>}
            <div className="pick-list" role="group" aria-label="GST">{[
              ["split", `CGST ${invoice.cgst || 0}% + SGST ${invoice.sgst || 0}%`, "Customer is in our state"],
              ["igst", `IGST ${invoice.igst || 0}%`, "Customer is in another state"],
              ["none", "No GST", "Do not add GST to this bill"],
            ].map(([mode, title, note]) => <button key={mode} type="button" className="pick-row" aria-pressed={invoice.taxMode === mode} onClick={() => patch({ taxMode: mode })}><strong>{title}</strong><span>{note}</span></button>)}</div>
            <div className="admin-fields gst-rates">
              {invoice.taxMode === "split" && <div className="invoice-two"><label>CGST %<Amount {...field("cgst")} /></label><label>SGST %<Amount {...field("sgst")} /></label></div>}
              {invoice.taxMode === "igst" && <label>IGST %<Amount {...field("igst")} /></label>}
              <label className="invoice-check"><input type="checkbox" checked={invoice.roundOff} onChange={(e) => patch({ roundOff: e.target.checked })} />Round to the nearest rupee</label>
            </div>
          </section>
          <section className="invoice-card invoice-totals"><h2>Total to pay</h2>
            <dl><div><dt>Products</dt><dd>₹{money(sums.subtotal)}</dd></div>
              {sums.discount > 0 && <div><dt>Discount{invoice.discountType === "percent" && ` (${Number(invoice.discount)}%)`}</dt><dd>−₹{money(sums.discount)}</dd></div>}
              {sums.taxes.map((tax) => <div key={tax.label}><dt>{tax.label}</dt><dd>₹{money(tax.amount)}</dd></div>)}
              {sums.roundOff !== 0 && <div><dt>Round off</dt><dd>{sums.roundOff > 0 ? "+" : "−"}₹{money(Math.abs(sums.roundOff))}</dd></div>}
              <div className="grand"><dt>Grand total</dt><dd>₹{money(sums.total)}</dd></div></dl>
          </section>
          <section className="invoice-card invoice-more"><h2>Other details on the bill</h2>
            {[...(wide ? [] : [["customer", "Customer", [customer.name || "No name yet", customer.person, customer.phone]]]),
              ["business", "Our details", [business.name, business.phone, business.email]],
              ["terms", "Terms and references", [...listed(invoice.terms), ...listed(invoice.references)]],
              ["messages", "Messages", [introduction(invoice).replace(/\n/g, " ")]]]
              .map(([id, title, summary]) => <button key={id} type="button" onClick={() => (id === "customer" ? goTo(0) : setSheet(id))}><span><strong>{title}</strong><span className="admin-muted">{summary.filter(Boolean).join(" · ")}</span></span><span className="invoice-edit">Edit</span></button>)}
          </section>
        </div>
      </div>
      {wide && <aside className="invoice-live" aria-label="The invoice as it will print">{sheet !== "preview" && <PaperView invoice={invoice} business={business} onPick={pick} />}</aside>}</div>
    </>}
    {view === "edit" && <div className="admin-bottom-action invoice-bar"><div><strong className="invoice-bar-total">₹{money(sums.total)}</strong>{undo ? <button type="button" className="invoice-undo" onClick={() => { setLines((items) => items.toSpliced(undo.index, 0, undo.line)); setUndo(null); }}>Item removed. Undo</button> : incomplete ? <button type="button" className="invoice-undo" onClick={finish}>{incomplete} {incomplete === 1 ? "item needs" : "items need"} a price</button> : <span role="status" className="admin-muted">{status || (lines.length || customer.name ? "Saved" : "")}</span>}</div>
      {!wide && step > 0 && <button className="admin-button" onClick={() => goTo(step - 1)}>← {STEPS[step - 1]}</button>}
      {!wide && step < 2 ? <button className="switch-btn" onClick={() => goTo(step + 1)}>Next: {STEPS[step + 1]}</button> : <button className="switch-btn" disabled={!lines.length} onClick={preview}>Check and send{wide && <kbd aria-hidden="true">{keyName("P")}</kbd>}</button>}</div>}
    {sheet === "customers" && <CustomerSheet bill={bill} askConfirm={askConfirm} onClose={close} />}
    {sheet === "picker" && <ProductPicker state={state} bill={bill} onCustom={typeItem} onEdit={setEditing} onClose={close} />}
    {sheet === "prices" && <AllPricesSheet setLines={setLines} onDone={setStatus} onClose={close} />}
    {sheet === "paste" && <PasteList bill={bill} onClose={close} />}
    {sheet === "business" && <BusinessSheet business={business} setBusiness={bill.setBusiness} onClose={close} />}
    {sheet === "terms" && <TermsSheet invoice={invoice} patch={patch} onClose={close} />}
    {sheet === "messages" && <MessagesSheet invoice={invoice} business={business} patch={patch} onClose={close} />}
    {sheet === "preview" && <InvoicePreview invoice={invoice} business={business} onPick={pick} onSent={bill.markSent} onClose={close} />}
    {edited > -1 && <ItemSheet key={editing} line={lines[edited]} index={edited} count={lines.length} change={changeLine(editing)} choose={choose(editing)} setLines={setLines} onRemove={() => removeLine(lines[edited])} added={added?.id === editing && added.name} onAnother={() => typeAnother(lines[edited])} onClose={() => closeItem(lines[edited])} />}
  </>;
}
