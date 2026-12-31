import { useMemo, useState } from "react";
import { money, parseList, recall } from "../../lib/admin/invoice.js";
import Sheet from "./Sheet.jsx";

export default function PasteList({ bill, onClose }) {
  const [text, setText] = useState("");
  const lines = useMemo(() => parseList(text).map((line) => recall(line, bill.items)), [text, bill.items]);
  return <Sheet title="Paste the customer’s list" onClose={onClose} footer={<button className="switch-btn" disabled={!lines.length} onClick={() => { bill.addAll(lines); onClose(); }}>{lines.length ? `Add ${lines.length} ${lines.length === 1 ? "item" : "items"}` : "Add items"}</button>}>
    <label>Copy the message and paste it here<textarea rows={7} placeholder={"Copper lug 16 sqmm - 20 nos\n4 sqmm 3 core cable - 90 mtr @ 254\nAnchor 6A switch x 77"} value={text} onChange={(e) => setText(e.target.value)} /></label>
    <p className="admin-muted invoice-paste-note">One item per line, from WhatsApp, an email or Excel. Items you’ve sold before get their last price.</p>
    {lines.length > 0 && <><h3 className="spec invoice-pick-heading">Check before adding</h3><ul className="invoice-pick">{lines.map((line, index) => <li key={index}><div className="invoice-pick-name"><strong>{line.description}</strong><span className="admin-muted">{[line.hsn && `HSN ${line.hsn}`, line.code, Number(line.price) > 0 ? `₹${money(Number(line.price))}` : "No price yet"].filter(Boolean).join(" · ")}</span></div><strong className="invoice-paste-qty">{line.qty} {line.unit}</strong></li>)}</ul></>}
  </Sheet>;
}
