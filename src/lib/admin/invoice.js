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

export const TYPES = ["Quotation", "Tax Invoice", "Proforma Invoice"];

export const blankInvoice = (fields) => ({
  id: newId(),
  type: "Tax Invoice",
  number: "",
  date: today(),
  due: "",
  customer: { name: "", phone: "", gstin: "", address: "", person: "", shipTo: "" },
  // [label, value] pairs, so a row can be renamed or added. Empty ones don't print.
  terms: [["Payment", "Immediate"], ["Delivery", ""]],
  references: [["Sales rep.", ""], ["Mobile", ""], ["Place of supply", "Telangana"], ["Customer PO", ""], ["PO date", ""]],
  // null means the standard wording for the document type.
  introduction: null,
  closing: null,
  lines: [],
  discountType: "percent",
  discount: "",
  taxMode: "split",
  cgst: "9",
  sgst: "9",
  igst: "18",
  roundOff: true,
  ...fields,
});

// The seller block printed on every page. All of it can be edited in the app.
export const BUSINESS = {
  name: "Voltex Electricals",
  address: "5-4-674, Daily Hindi Milap, Opposite BJP Office, Hyderabad, Telangana – 500001",
  phone: "+91 63099 33720",
  email: "voltexelectricals.india@gmail.com",
  website: "www.voltexelectricals.co.in",
  gstin: "36ABDFV2532J1Z3",
  pan: "ABDFV2532J",
  bank: "",
};

// Invoices and business details stored before these fields existed.
export function upgradeInvoice({ notes, ...stored }) {
  const blank = blankInvoice();
  return {
    ...blank,
    ...stored,
    type: stored.type === "Invoice" ? "Tax Invoice" : stored.type,
    customer: { ...blank.customer, ...stored.customer },
    closing: stored.closing ?? (notes || null),
  };
}
export const upgradeBusiness = (stored) =>
  "email" in stored ? { ...BUSINESS, ...stored } : { ...BUSINESS, ...Object.fromEntries(Object.entries(stored).filter(([, value]) => value)) };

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
  const taxes = rates.map(([name, rate]) => ({ name, rate: num(rate), label: `${name} (${num(rate)}%)`, amount: round2(taxable * num(rate) / 100) }));
  const exact = round2(taxes.reduce((sum, tax) => sum + tax.amount, taxable));
  const total = invoice.roundOff ? Math.round(exact) : exact;
  return { subtotal, discount, taxable, taxes, roundOff: round2(total - exact), total };
}

// "VE/26-27/009" -> "VE/26-27/010". Numbers that don't end in digits stay blank.
export function nextNumber(previous) {
  const match = /^(.*?)(\d+)$/.exec(previous ?? "");
  return match ? match[1] + String(Number(match[2]) + 1).padStart(match[2].length, "0") : "";
}

// The number after the last one used for this kind of document, skipping any
// already taken (an old invoice saved again is newest in the list).
export function suggestNumber(type, saved) {
  let number = nextNumber(saved.find((item) => item.type === type && item.number)?.number);
  while (number && saved.some((item) => item.type === type && item.number === number)) number = nextNumber(number);
  return number;
}

const ONES = ["", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten", "eleven", "twelve", "thirteen", "fourteen", "fifteen", "sixteen", "seventeen", "eighteen", "nineteen"];
const TENS = ["", "", "twenty", "thirty", "forty", "fifty", "sixty", "seventy", "eighty", "ninety"];

function spell(n) {
  const under100 = n % 100;
  const small = under100 < 20 ? ONES[under100] : [TENS[Math.floor(under100 / 10)], ONES[under100 % 10]].filter(Boolean).join("-");
  const parts = [
    [Math.floor(n / 1e7), "crore"],
    [Math.floor(n / 1e5) % 100, "lakh"],
    [Math.floor(n / 1000) % 100, "thousand"],
    [Math.floor(n / 100) % 10, "hundred"],
  ].filter(([count]) => count).map(([count, unit]) => `${spell(count)} ${unit}`);
  if (small) parts.push(parts.length ? `and ${small}` : small);
  return parts.join(" ");
}

// 1153665 -> "Eleven lakh fifty-three thousand six hundred and sixty-five rupees only."
export function inWords(amount) {
  const paise = Math.round(amount * 100);
  const rupees = Math.floor(paise / 100);
  const text = [
    `${spell(rupees) || "zero"} ${rupees === 1 ? "rupee" : "rupees"}`,
    paise % 100 && `${spell(paise % 100)} paise`,
  ].filter(Boolean).join(" and ");
  return `${text[0].toUpperCase()}${text.slice(1)} only.`;
}

export const dueLabel = (type) => (type === "Tax Invoice" ? "Payment due" : "Valid until");

export function introduction(invoice) {
  if (invoice.introduction != null) return invoice.introduction;
  const text = invoice.type === "Quotation"
    ? "Dear Sir/Madam,\nAs requested, we are pleased to quote the following rates for the supply of electrical materials."
    : "Details of the electrical materials supplied are as follows.";
  return invoice.taxMode === "none" ? text : `${text} Unit prices exclude GST.`;
}

export const closing = (invoice, business) =>
  invoice.closing ?? `Thank you for ${invoice.type === "Quotation" ? "considering" : "choosing"} ${business.name || "us"}. Please contact us with any questions about this ${invoice.type.toLowerCase()}.`;

const quantity = (n) => n.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 3 });

// Everything the paper shows, as text. The shape print-template.html expects.
export function paperData(invoice, business) {
  const { customer } = invoice;
  const sums = totals(invoice);
  const signed = (n) => `${n < 0 ? "−" : "+"}${money(Math.abs(n))}`;
  return {
    title: invoice.type.toUpperCase(),
    numberLabel: `${{ Quotation: "Quotation", "Proforma Invoice": "Proforma" }[invoice.type] ?? "Invoice"} No.`,
    number: invoice.number,
    date: showDate(invoice.date),
    seller: {
      ...business,
      contact: [business.phone && `Mobile: ${business.phone}`, business.email && `Email: ${business.email}`, business.website].filter(Boolean).join("\u00a0\u00a0 | \u00a0\u00a0"),
    },
    buyerLabel: invoice.type === "Tax Invoice" ? "Bill to" : "To,",
    buyer: customer,
    terms: [
      [dueLabel(invoice.type), showDate(invoice.due)],
      ...invoice.terms,
      ...sums.taxes.map((tax) => [tax.name, `${tax.rate}%`]),
    ],
    references: invoice.references,
    introduction: introduction(invoice),
    items: invoice.lines.map((line) => ({
      hsn: line.hsn,
      code: line.code,
      description: line.description,
      unit: line.unit,
      qty: quantity(num(line.qty)),
      price: money(unitPrice(line)),
      amount: money(lineAmount(line)),
    })),
    totals: [
      ...(sums.discount ? [["Subtotal (₹)", money(sums.subtotal)], [invoice.discountType === "percent" ? `Discount (${num(invoice.discount)}%)` : "Discount", `−${money(sums.discount)}`]] : []),
      ["Taxable amount (₹)", money(sums.taxable)],
      ...sums.taxes.map((tax) => [tax.label, money(tax.amount)]),
      ["Round off", sums.roundOff ? signed(sums.roundOff) : ""],
      ["Grand Total", money(sums.total)],
    ],
    words: inWords(sums.total),
    closing: [closing(invoice, business), business.bank && `Payment details:\n${business.bank}`].filter(Boolean).join("\n\n"),
  };
}

export const fileName = (invoice) =>
  [invoice.number, invoice.customer.name, showDate(invoice.date), invoice.type].filter(Boolean).join(" ").replace(/[^\p{L}\p{M}\p{N} .&()-]+/gu, "-").slice(0, 120);

// The first two digits of a GSTIN are the state.
const STATES = {
  "01": "Jammu and Kashmir", "02": "Himachal Pradesh", "03": "Punjab", "04": "Chandigarh", "05": "Uttarakhand", "06": "Haryana", "07": "Delhi", "08": "Rajasthan", "09": "Uttar Pradesh",
  10: "Bihar", 11: "Sikkim", 12: "Arunachal Pradesh", 13: "Nagaland", 14: "Manipur", 15: "Mizoram", 16: "Tripura", 17: "Meghalaya", 18: "Assam", 19: "West Bengal", 20: "Jharkhand", 21: "Odisha", 22: "Chhattisgarh", 23: "Madhya Pradesh", 24: "Gujarat", 26: "Dadra and Nagar Haveli and Daman and Diu", 27: "Maharashtra", 29: "Karnataka", 30: "Goa", 31: "Lakshadweep", 32: "Kerala", 33: "Tamil Nadu", 34: "Puducherry", 35: "Andaman and Nicobar Islands", 36: "Telangana", 37: "Andhra Pradesh", 38: "Ladakh",
};
const stateOf = (gstin) => (/^\d{2}\w{13}$/.test(gstin.trim()) ? STATES[gstin.trim().slice(0, 2)] : undefined);

// The customer's state when it isn't ours, which normally means IGST.
export function otherState(invoice, business) {
  const theirs = stateOf(invoice.customer.gstin);
  const ours = stateOf(business.gstin);
  return theirs && ours && theirs !== ours ? theirs : null;
}
