import Portal from "../../components/Portal.jsx";
import { lineAmount, money, showDate, totals, unitPrice } from "../../lib/admin/invoice.js";

// The paper copy. Hidden on screen; admin.css shows only this when printing.
// The outer table is there for its thead/tfoot, which repeat on every page and
// stand in for page margins (real margins make browsers print the page URL).
export default function InvoicePrint({ invoice, business }) {
  const { subtotal, discount, taxable, taxes, roundOff, total } = totals(invoice);
  const { customer, lines } = invoice;
  const hasHsn = lines.some((line) => line.hsn);
  const hasCode = lines.some((line) => line.code);
  return <Portal><div className="invoice-print"><table className="invoice-page"><thead><tr><td /></tr></thead><tfoot><tr><td /></tr></tfoot><tbody><tr><td>
    <header>
      <div><h1>{business.name}</h1>{business.address && <p>{business.address}</p>}<p>{[business.phone, business.gstin && `GSTIN: ${business.gstin}`].filter(Boolean).join("  ·  ")}</p></div>
      <div><h2>{invoice.type}</h2>{invoice.number && <p>No. {invoice.number}</p>}<p>Date: {showDate(invoice.date)}</p></div>
    </header>
    {(customer.name || customer.address || customer.phone || customer.gstin) && <section className="invoice-customer"><h3>Bill to</h3><p><strong>{customer.name}</strong></p>{customer.address && <p>{customer.address}</p>}<p>{[customer.phone, customer.gstin && `GSTIN: ${customer.gstin}`].filter(Boolean).join("  ·  ")}</p></section>}
    <table className="invoice-items">
      <thead><tr><th>No.</th>{hasHsn && <th>HSN code</th>}{hasCode && <th>Item code</th>}<th className="wide">Description</th><th>Unit</th><th className="n">Qty</th><th className="n">Unit price (₹)</th><th className="n">Amount (₹)</th></tr></thead>
      <tbody>{lines.map((line, index) => <tr key={line.id}><td>{index + 1}</td>{hasHsn && <td>{line.hsn}</td>}{hasCode && <td>{line.code}</td>}<td className="wide">{line.description}</td><td>{line.unit}</td><td className="n">{money(Number(line.qty) || 0)}</td><td className="n">{money(unitPrice(line))}</td><td className="n">{money(lineAmount(line))}</td></tr>)}</tbody>
    </table>
    <div className="invoice-end">
      <div>{invoice.notes && <><h3>Notes</h3><p>{invoice.notes}</p></>}{business.bank && <><h3>Payment details</h3><p>{business.bank}</p></>}</div>
      <table><tbody>
        <tr><td>Subtotal</td><td className="n">{money(subtotal)}</td></tr>
        {discount > 0 && <><tr><td>Discount{invoice.discountType === "percent" && ` (${Number(invoice.discount)}%)`}</td><td className="n">−{money(discount)}</td></tr><tr><td>Taxable amount</td><td className="n">{money(taxable)}</td></tr></>}
        {taxes.map((tax) => <tr key={tax.label}><td>{tax.label}</td><td className="n">{money(tax.amount)}</td></tr>)}
        {roundOff !== 0 && <tr><td>Round off</td><td className="n">{money(roundOff)}</td></tr>}
        <tr className="grand"><td>Grand total</td><td className="n">{money(total)}</td></tr>
      </tbody></table>
    </div>
  </td></tr></tbody></table></div></Portal>;
}
