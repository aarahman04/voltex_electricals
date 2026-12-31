// The arithmetic and shape of an invoice. No React and no storage, so it can be
// tested on its own: node --test src/lib/admin/invoice.test.js
// Typed amounts stay strings ("12." while typing) and are only read here.

import { hsnFor, itemCode } from "./codes.js";

const num = (value) => {
  const n = Number(value);
  return Number.isFinite(n) && n > 0 ? n : 0;
};
// toPrecision clears binary noise first: 1.005 * 100 is 100.49999999999999.
const round2 = (n) => Math.round(Number((n * 100).toPrecision(14))) / 100;
const newId = () => `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;

// Text copied from WhatsApp carries invisible direction marks, which no font
// can draw. (The joiners Hindi and Telugu need are kept.)
export const clean = (text) => String(text ?? "").replace(/[\u200b\u200e\u200f\u202a-\u202e\u2060-\u2069\ufeff]/g, "").replace(/\u2011/g, "-");
const tidyCode = (text) => clean(text).replace(/\s/g, "").toUpperCase();

export const money = (n) => n.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

export const today = () => {
  const d = new Date();
  return [d.getFullYear(), d.getMonth() + 1, d.getDate()].map((part) => String(part).padStart(2, "0")).join("-");
};
export const showDate = (iso) => (iso ? iso.split("-").reverse().join("/") : "");

// A null code or HSN is worked out from the name; anything typed over it stays.
export const blankLine = (fields) => ({
  id: newId(), uid: null, options: [], description: "", code: null, hsn: null, unit: "NOS", qty: "1", price: "", direction: "up", percent: "", ...fields,
});

export const lineCode = (line) => line.code ?? itemCode(line.description);
// A website product's type says what it is better than its name does.
export const lineHsn = (line) => line.hsn ?? (hsnFor(line.kind ?? "") || hsnFor(line.description));

export const TYPES = ["Quotation", "Tax Invoice", "Proforma Invoice"];

// Our person on every new bill.
const OUR_PERSON = [["Sales rep.", "Mohammed Nooruddin"], ["Mobile", "+91 63099 33720"]];
const withOurPerson = (references) => references.map(([label, value]) => [label, OUR_PERSON.find(([name]) => name === label)?.[1] ?? value]);

export const blankInvoice = (fields) => ({
  id: newId(),
  // Tells a bill made before our person was filled in from one where they were taken off.
  ourPerson: true,
  type: "Tax Invoice",
  number: "",
  date: today(),
  due: "",
  // The day it was last shared, downloaded or printed.
  sent: "",
  // When it was last edited, to tell which copy is newer when restoring.
  changed: 0,
  customer: { name: "", phone: "", office: "", gstin: "", address: "", person: "", shipTo: "" },
  // [label, value] pairs, so a row can be renamed or added. Empty ones don't print.
  terms: [["Payment", "Immediate"], ["Delivery", ""]],
  references: [...OUR_PERSON, ["Place of supply", "Telangana"], ["Customer PO", ""], ["PO date", ""]],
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
  const references = stored.references ?? blank.references;
  const nobody = OUR_PERSON.every(([name]) => references.some(([label, value]) => label === name && !value));
  return {
    ...blank,
    ...stored,
    ourPerson: true,
    references: !stored.ourPerson && !stored.sent && nobody ? withOurPerson(references) : references,
    type: stored.type === "Invoice" ? "Tax Invoice" : stored.type,
    customer: { ...blank.customer, ...stored.customer },
    closing: stored.closing ?? (notes || null),
  };
}
export const upgradeBusiness = (stored) =>
  "email" in stored ? { ...BUSINESS, ...stored } : { ...BUSINESS, ...Object.fromEntries(Object.entries(stored).filter(([, value]) => value)) };

// A product from the admin catalogue as an invoice row. `price` is the shop
// price, which covers every option; without one each option has the brand's own.
export function productLine(product, price) {
  const brand = product.brand === "No brand" || product.title.toLowerCase().startsWith(product.brand.toLowerCase()) ? "" : `${product.brand} `;
  const title = `${brand}${product.title}`;
  const options = (product.variants ?? []).map((v) => {
    const label = Object.values(v.options ?? {}).filter((value) => value && value !== "Default Title").join(" / ");
    return { label, description: label ? `${title} - ${label}` : title, code: v.sku || null, price: String(price || v.price || product.listPrice || "") };
  });
  return blankLine({
    uid: product.uid,
    options: options.length > 1 ? options : [],
    description: options[0]?.description ?? title,
    code: options[0]?.code ?? null,
    kind: product.subcategory,
    price: options[0]?.price ?? String(price || product.listPrice || ""),
    // Only the brand's price: whatever the shop charged last time is better.
    ...(price ? {} : { brandPrice: true }),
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

// The financial year starts in April, and so does a new series:
// "VE/26-27/045" -> "VE/27-28/001". Null when the year hasn't changed or the
// number doesn't have one.
function newYearNumber(previous, date) {
  const match = /^(.*?)(\d{2})-(\d{2})(\D.*?)(\d+)$/.exec(previous ?? "");
  if (!match || (Number(match[2]) + 1) % 100 !== Number(match[3])) return null;
  const [year, month] = date.split("-").map(Number);
  const start = (month < 4 ? year - 1 : year) % 100;
  const pad = (n, length) => String(n).padStart(length, "0");
  return start > Number(match[2]) ? `${match[1]}${pad(start, 2)}-${pad((start + 1) % 100, 2)}${match[4]}${pad(1, match[5].length)}` : null;
}

// GST wants one running series a financial year, whoever the customer is, in at
// most 16 characters. Quotations and proformas are not tax invoices, so they
// count on their own.
const FIRST = { "Tax Invoice": "VE", Quotation: "VE/QT", "Proforma Invoice": "VE/PI" };
const firstNumber = (type, date) => {
  const [year, month] = date.split("-").map(Number);
  const start = month < 4 ? year - 1 : year;
  return `${FIRST[type]}/${String(start).slice(2)}-${String(start + 1).slice(2)}/001`;
};

// The number after the last one used for this kind of document, skipping any
// already taken (an old invoice saved again is newest in the list).
export function suggestNumber(type, saved, date = today()) {
  const last = saved.find((item) => item.type === type && item.number)?.number;
  let number = last ? newYearNumber(last, date) ?? nextNumber(last) : firstNumber(type, date);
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

export function introduction(invoice) {
  if (invoice.introduction != null) return invoice.introduction;
  const text = invoice.type === "Quotation"
    ? "Dear Sir/Madam,\nAs requested, we are pleased to quote the following rates for the supply of electrical materials."
    : `Details of the electrical materials ${invoice.type === "Proforma Invoice" ? "to be supplied" : "supplied"} are as follows.`;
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
    expires: showDate(invoice.due),
    seller: {
      ...business,
      gstin: tidyCode(business.gstin),
      pan: tidyCode(business.pan),
      contact: [business.phone && `Mobile: ${business.phone}`, business.email && `Email: ${business.email}`, business.website].filter(Boolean).join("\u00a0\u00a0 | \u00a0\u00a0"),
    },
    buyerLabel: invoice.type === "Tax Invoice" ? "Bill to" : "To,",
    buyer: { ...customer, gstin: tidyCode(customer.gstin) },
    terms: [
      ...invoice.terms,
      ...sums.taxes.map((tax) => [tax.name, `${tax.rate}%`]),
    ],
    references: invoice.references,
    introduction: introduction(invoice),
    items: invoice.lines.map((line) => ({
      hsn: lineHsn(line),
      code: lineCode(line),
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

export const fileName = (invoice) => tidyFileName([invoice.number, invoice.customer.name, showDate(invoice.date), invoice.type].filter(Boolean).join(" "));
export const tidyFileName = (name) => clean(name).trim().replace(/[^\p{L}\p{M}\p{N} .&()-]+/gu, "-").slice(0, 120);

// The first two digits of a GSTIN are the state.
const STATES = {
  "01": "Jammu and Kashmir", "02": "Himachal Pradesh", "03": "Punjab", "04": "Chandigarh", "05": "Uttarakhand", "06": "Haryana", "07": "Delhi", "08": "Rajasthan", "09": "Uttar Pradesh",
  10: "Bihar", 11: "Sikkim", 12: "Arunachal Pradesh", 13: "Nagaland", 14: "Manipur", 15: "Mizoram", 16: "Tripura", 17: "Meghalaya", 18: "Assam", 19: "West Bengal", 20: "Jharkhand", 21: "Odisha", 22: "Chhattisgarh", 23: "Madhya Pradesh", 24: "Gujarat", 26: "Dadra and Nagar Haveli and Daman and Diu", 27: "Maharashtra", 29: "Karnataka", 30: "Goa", 31: "Lakshadweep", 32: "Kerala", 33: "Tamil Nadu", 34: "Puducherry", 35: "Andaman and Nicobar Islands", 36: "Telangana", 37: "Andhra Pradesh", 38: "Ladakh",
};
const stateOf = (gstin) => (validGstin(gstin) ? STATES[tidyCode(gstin).slice(0, 2)] : undefined);
export const validGstin = (gstin) => /^\d{2}[A-Z]{5}\d{4}[A-Z][A-Z\d]Z[A-Z\d]$/.test(tidyCode(gstin));

// The tax the customer's GSTIN points to, when it differs from what's chosen:
// IGST for another state, CGST + SGST for ours. Null when there's nothing to say.
export function taxAdvice(invoice, business) {
  const theirs = stateOf(invoice.customer.gstin);
  const ours = stateOf(business.gstin);
  if (!theirs || !ours || invoice.taxMode === "none") return null;
  const taxMode = theirs === ours ? "split" : "igst";
  return taxMode === invoice.taxMode ? null : { taxMode, state: theirs };
}

const isPlace = (label) => /place of supply/i.test(label);
export const withPlace = (references, state) => references.map(([label, value]) => [label, isPlace(label) ? state : value]);

// The rows about our own person on the job, whatever they've been renamed to:
// everything but the place of supply and the customer's PO.
export const isOurPerson = (label) => !isPlace(label) && !/\bPO\b/i.test(label);

// References for the next invoice: back to our usual person, and without the last
// customer's PO or state. With the title changed, the phone is that person's too.
export const nextReferences = (references, business) =>
  withPlace(references.some(([label]) => label === "Sales rep.") ? withOurPerson(references) : references, stateOf(business.gstin) ?? "").map(([label, value]) => [label, /\bPO\b/i.test(label) ? "" : value]);

// Customers are known by name, however it's typed.
export const sameName = (a, b) => a.name.trim().toLowerCase() === b.name.trim().toLowerCase();

// --- Remembering items ------------------------------------------------------

// By name rather than by product, because the name says which size or colour,
// and those don't cost the same.
const itemKey = (line) => line.description.trim().toLowerCase();

// Every item on earlier invoices, newest first, at the price it was sold for.
export function remembered(invoices) {
  const items = new Map();
  for (const line of invoices.flatMap((invoice) => invoice.lines)) {
    const known = items.get(itemKey(line));
    // An unfinished line without a price doesn't hide the last real one.
    if (line.description.trim() && (!known || (!known.price && unitPrice(line)))) items.set(itemKey(line), { ...line, price: unitPrice(line) ? String(unitPrice(line)) : "", percent: "", direction: "up" });
  }
  return items;
}

// Fills in what a new line is missing from the last time it was sold.
export function recall(line, items) {
  const last = items.get(itemKey(line));
  if (!last) return line;
  return { ...line, price: (line.brandPrice && last.price) || line.price || last.price, hsn: line.hsn || last.hsn || null, code: line.code || last.code || null, unit: line.unit === "NOS" ? last.unit : line.unit };
}

// Another size or colour of the same product. A price that was filled in for the
// old one makes way for this one's; a price typed by hand stays.
export function withOption(line, option, items) {
  const last = items.get(itemKey(option));
  const before = line.options.find((o) => o.description === line.description);
  const filledIn = !line.price || line.price === before?.price || line.price === items.get(itemKey(line))?.price;
  return { ...line, description: option.description, code: option.code, price: filledIn ? (line.brandPrice && last?.price) || option.price || last?.price || "" : line.price, hsn: line.hsn || last?.hsn || null };
}

// --- Pasting a list ---------------------------------------------------------

const UNIT_NAMES = [
  [/^(nos?|numbers?|pcs?|pieces?|ea|each)$/, "NOS"], [/^(m|mtrs?|met(re|er)s?)$/, "MTR"], [/^(sets?)$/, "SET"], [/^(box|boxes)$/, "BOX"],
  [/^(pac|packs?|pkts?|packets?)$/, "PAC"], [/^(kgs?)$/, "KG"], [/^(rol|rolls?|coils?|bundles?)$/, "ROL"], [/^(pairs?)$/, "PAIR"],
];
const unitName = (text) => UNIT_NAMES.find(([pattern]) => pattern.test(text.trim().toLowerCase().replace(/\.$/, "")))?.[1];
const UNIT = "(nos?|numbers?|pcs?|pieces?|m|mtrs?|met(?:re|er)s?|sets?|box(?:es)?|pac(?:ks?)?|pkts?|packets?|kgs?|rol(?:ls?)?|coils?|bundles?|pairs?)\\.?";
const NUMBER = "(\\d[\\d,]*(?:\\.\\d+)?)";
const PRICE = new RegExp(`[\\s,-]*(?:@|₹|\\brs\\.?|\\binr\\b|\\brate\\b)[\\s:.]*(?:₹|rs\\.?)?\\s*${NUMBER}\\s*(?:/-)?(?:\\s*(?:each|per\\s+\\w+|/\\s*\\w+))?\\s*$`, "i");
const plain = (text) => text.replace(/,/g, "");
const isNumber = (text) => /^₹?\s*\d[\d,]*(\.\d+)?$/.test(text);

// A row copied from Excel. The description is the longest text; a number of 4
// or more digits before it is the HSN; after it come quantity, rate, amount.
function fromCells(cells) {
  const texts = cells.map((cell, index) => ({ cell, index })).filter(({ cell }) => cell && !isNumber(cell) && !unitName(cell));
  if (!texts.length) return null;
  const description = texts.reduce((longest, item) => (item.cell.length > longest.cell.length ? item : longest));
  const code = texts.find(({ index }) => index < description.index)?.cell ?? "";
  const hsn = cells.slice(0, description.index).find((cell) => /^\d{4,8}$/.test(cell)) ?? "";
  const numbers = cells.slice(description.index + 1).filter(isNumber).map((cell) => plain(cell.replace("₹", "").trim()));
  // Titles have no numbers beside them.
  if (!numbers.length && /description|particulars|item|product|qty|quantity/i.test(cells.join(" "))) return null;
  return { description: description.cell, code, hsn, unit: cells.map(unitName).find(Boolean) ?? "NOS", qty: numbers[0] ?? "1", price: numbers[1] ?? "" };
}

function fromSentence(line) {
  let text = line.replace(/^\s*(?:\d{1,3}\s*[.)]\s+|[-*•–]\s*)/, "").trim();
  const price = PRICE.exec(text);
  if (price) text = text.slice(0, price.index).trim();
  const take = (pattern, name, qty, unit) => {
    const match = pattern.exec(text);
    return match && match[name].trim() && { description: match[name].trim(), qty: plain(match[qty]), unit: (unit && match[unit] && unitName(match[unit])) || "NOS" };
  };
  const found =
    take(new RegExp(`^(.*?\\S)[\\s:=,–-]*(?:\\bqty\\b[\\s:.=-]*)${NUMBER}\\s*${UNIT}?$`, "i"), 1, 2, 3) ||
    take(new RegExp(`^(.*?\\S)[\\s:=,x×*–-]+${NUMBER}\\s*${UNIT}$`, "i"), 1, 2, 3) ||
    take(new RegExp(`^(.*?\\S)\\s*(?:\\s[-–x×*]\\s*|[=:]\\s*)${NUMBER}$`, "i"), 1, 2) ||
    take(new RegExp(`^${NUMBER}\\s*(?:${UNIT}\\s+(?:of\\s+)?|[x×*]\\s*)(.+)$`, "i"), 3, 1, 2) ||
    { description: text, qty: "1", unit: "NOS" };
  return found.description && { ...found, code: "", hsn: "", price: price ? plain(price[1]) : "" };
}

// A list copied from WhatsApp, an email or Excel, as invoice lines.
export const parseList = (text) =>
  clean(text).split(/\r?\n/).filter((line) => line.trim()).map((line) => (line.includes("\t") ? fromCells(line.split("\t").map((cell) => cell.trim())) : fromSentence(line))).filter(Boolean).map((fields) => blankLine({ ...fields, hsn: fields.hsn || null, code: fields.code || null }));

// --- Backup -----------------------------------------------------------------

export const makeBackup = (invoices, business, customers = []) => JSON.stringify({ voltexInvoices: 1, invoices, business, customers });

export function readBackup(text) {
  let data;
  try { data = JSON.parse(text); } catch { /* Reported below. */ }
  if (data?.voltexInvoices !== 1 || !Array.isArray(data.invoices)) throw new Error("That isn’t a Voltex invoice backup file.");
  return { invoices: data.invoices.filter((item) => item?.id && Array.isArray(item.lines) && item.customer).map(upgradeInvoice), business: upgradeBusiness(data.business ?? {}), customers: (data.customers ?? []).filter((item) => item?.name) };
}
