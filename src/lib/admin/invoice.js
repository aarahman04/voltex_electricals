// The arithmetic and shape of an invoice. No React and no storage, so it can be
// tested on its own: node --test src/lib/admin/invoice.test.js
// Typed amounts stay strings ("12." while typing) and are only read here.

const num = (value) => {
  const n = Number(value);
  return Number.isFinite(n) && n > 0 ? n : 0;
};
// toPrecision clears binary noise first: 1.005 * 100 is 100.49999999999999.
const round2 = (n) => Math.round(Number((n * 100).toPrecision(14))) / 100;
const newId = () => `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;

export const money = (n) => n.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

export const today = () => {
  const d = new Date();
  return [d.getFullYear(), d.getMonth() + 1, d.getDate()].map((part) => String(part).padStart(2, "0")).join("-");
};
export const showDate = (iso) => (iso ? iso.split("-").reverse().join("/") : "");

export const blankLine = (fields) => ({
  id: newId(), uid: null, options: [], description: "", code: "", hsn: "", unit: "NOS", qty: "1", price: "", direction: "up", percent: "", ...fields,
});

export const blankInvoice = (fields) => ({
  id: newId(),
  type: "Invoice",
  number: "",
  date: today(),
  customer: { name: "", phone: "", gstin: "", address: "" },
  lines: [],
  discountType: "percent",
  discount: "",
  taxMode: "split",
  cgst: "9",
  sgst: "9",
  igst: "18",
  roundOff: true,
  notes: "",
  ...fields,
});

// A product from the admin catalogue as an invoice row. `price` is the shop
// price, or null when none is set.
export function productLine(product, price) {
  const brand = product.brand === "No brand" || product.title.toLowerCase().startsWith(product.brand.toLowerCase()) ? "" : `${product.brand} `;
  const title = `${brand}${product.title}`;
  const options = (product.variants ?? []).map((v) => {
    const label = Object.values(v.options ?? {}).filter((value) => value && value !== "Default Title").join(" / ");
    return { label, description: label ? `${title} - ${label}` : title, code: v.sku || "" };
  });
  return blankLine({
    uid: product.uid,
    options: options.length > 1 ? options : [],
    description: options[0]?.description ?? title,
    code: options[0]?.code ?? "",
    price: price ? String(price) : "",
  });
}

export function unitPrice(line) {
  const change = num(line.percent) / 100;
  return round2(num(line.price) * (line.direction === "down" ? Math.max(0, 1 - change) : 1 + change));
}
export const lineAmount = (line) => round2(num(line.qty) * unitPrice(line));

export function totals(invoice) {
  const subtotal = round2(invoice.lines.reduce((sum, line) => sum + lineAmount(line), 0));
  const discount = Math.min(subtotal, invoice.discountType === "percent" ? round2(subtotal * num(invoice.discount) / 100) : round2(num(invoice.discount)));
  const taxable = round2(subtotal - discount);
  const rates = { split: [["CGST", invoice.cgst], ["SGST", invoice.sgst]], igst: [["IGST", invoice.igst]], none: [] }[invoice.taxMode];
  const taxes = rates.map(([name, rate]) => ({ label: `${name} (${num(rate)}%)`, amount: round2(taxable * num(rate) / 100) }));
  const exact = round2(taxes.reduce((sum, tax) => sum + tax.amount, taxable));
  const total = invoice.roundOff ? Math.round(exact) : exact;
  return { subtotal, discount, taxable, taxes, roundOff: round2(total - exact), total };
}

// "VE/26-27/009" -> "VE/26-27/010". Numbers that don't end in digits stay blank.
export function nextNumber(previous) {
  const match = /^(.*?)(\d+)$/.exec(previous ?? "");
  return match ? match[1] + String(Number(match[2]) + 1).padStart(match[2].length, "0") : "";
}
