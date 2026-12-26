// Run with: node --test src/lib/admin/invoice.test.js
import assert from "node:assert/strict";
import { BUSINESS, blankInvoice, blankLine, inWords, lineAmount, money, nextNumber, otherState, paperData, productLine, suggestNumber, totals, unitPrice, upgradeBusiness, upgradeInvoice } from "./invoice.js";

// The client's own sample invoice, 24/12/2026.
const sample = [[32, 1090], [30, 216], [18, 713], [15, 338], [20, 18.3], [100, 7.8], [10, 7.2], [20, 6], [20, 12], [10, 7], [3, 470], [3, 400], [2, 267], [100, 175], [6, 36], [1, 5100]]
  .map(([qty, price]) => blankLine({ qty: String(qty), price: String(price) }));
const invoice = blankInvoice({ lines: sample });
const t = totals(invoice);
assert.equal(money(t.subtotal), "86,872.00");
assert.deepEqual(t.taxes.map((tax) => [tax.label, tax.amount]), [["CGST (9%)", 7818.48], ["SGST (9%)", 7818.48]]);
assert.equal(t.roundOff, 0.04);
assert.equal(money(t.total), "1,02,509.00");

// Row percentages work from the typed price, so changing one never compounds.
const line = blankLine({ qty: "3", price: "1000" });
assert.equal(unitPrice({ ...line, percent: "5" }), 1050);
assert.equal(unitPrice({ ...line, percent: "2", direction: "down" }), 980);
assert.equal(lineAmount({ ...line, percent: "2", direction: "down" }), 2940);
assert.equal(unitPrice({ ...line, percent: "150", direction: "down" }), 0);
assert.equal(unitPrice({ ...line, price: "1.005" }), 1.01);
for (const qty of ["", "abc", "-4"]) assert.equal(lineAmount({ ...line, qty }), 0);

// Discount comes off before tax and can't exceed the subtotal.
const one = { ...invoice, lines: [{ ...line, qty: "1" }] };
assert.equal(totals({ ...one, discount: "10" }).total, 1062);
assert.equal(totals({ ...one, discount: "100", discountType: "amount" }).total, 1062);
assert.equal(totals({ ...one, discount: "5000", discountType: "amount" }).total, 0);
assert.equal(totals({ ...one, taxMode: "igst" }).total, 1180);
assert.equal(totals({ ...one, taxMode: "none" }).total, 1000);
assert.equal(totals({ ...one, lines: [{ ...line, qty: "1", price: "10.5" }], roundOff: false }).total, 12.4);

assert.equal(nextNumber("VE/26-27/009"), "VE/26-27/010");
assert.equal(nextNumber("99"), "100");
assert.equal(nextNumber(""), "");

const product = productLine({ uid: "x--1", title: "Fan", brand: "Orient", variants: [{ sku: "A1", options: { Colour: "White" } }, { sku: null, options: { Colour: "Brown" } }] }, 2500);
assert.equal(product.description, "Orient Fan - White");
assert.equal(product.code, "A1");
assert.equal(product.price, "2500");
assert.equal(product.options[1].description, "Orient Fan - Brown");
assert.equal(productLine({ uid: "x--2", title: "Orient Fan", brand: "Orient", variants: [] }, null).description, "Orient Fan");

// The paper: figures from the template guide's worked example.
assert.equal(inWords(1153665), "Eleven lakh fifty-three thousand six hundred and sixty-five rupees only.");
assert.equal(inWords(0), "Zero rupees only.");
assert.equal(inWords(1), "One rupee only.");
assert.equal(inWords(20100000.5), "Two crore one lakh rupees and fifty paise only.");
const demo = paperData({ ...blankInvoice(), type: "Quotation", due: "2026-12-31", lines: [blankLine({ qty: "1", price: "977682" })] }, BUSINESS);
assert.deepEqual(demo.totals, [["Taxable amount (₹)", "9,77,682.00"], ["CGST (9%)", "87,991.38"], ["SGST (9%)", "87,991.38"], ["Round off", "+0.24"], ["Grand Total", "11,53,665.00"]]);
assert.deepEqual(demo.terms.at(0), ["Valid until", "31/12/2026"]);
const igst = paperData({ ...blankInvoice(), taxMode: "igst", lines: sample }, BUSINESS);
assert.deepEqual(igst.terms.filter(([label]) => label.includes("GST")), [["IGST", "18%"]]);
assert.deepEqual(igst.totals.map(([label]) => label).filter((label) => label.includes("GST")), ["IGST (18%)"]);
assert.ok(!/quot/i.test(JSON.stringify(igst)), "no quotation wording on an invoice");

assert.equal(otherState({ customer: { gstin: "27AALCV7125M1ZQ" } }, BUSINESS), "Maharashtra");
assert.equal(otherState({ customer: { gstin: "36AALCV7125M1ZQ" } }, BUSINESS), null);
assert.equal(otherState({ customer: { gstin: "27" } }, BUSINESS), null);

// Each kind of document has its own series, and a used number is never offered.
const used = [{ type: "Tax Invoice", number: "A/008" }, { type: "Quotation", number: "Q/3" }, { type: "Tax Invoice", number: "A/009" }];
assert.equal(suggestNumber("Tax Invoice", used), "A/010");
assert.equal(suggestNumber("Quotation", used), "Q/4");
assert.equal(suggestNumber("Proforma Invoice", used), "");

// Invoices and details stored by the first version still open.
const old = upgradeInvoice({ id: "x", type: "Invoice", date: "2026-12-01", customer: { name: "A", gstin: "" }, lines: [], notes: "Deliver Monday" });
assert.equal(old.type, "Tax Invoice");
assert.equal(old.closing, "Deliver Monday");
assert.equal(old.customer.shipTo, "");
assert.deepEqual(upgradeInvoice(old), old);
assert.equal(upgradeBusiness({ name: "Shop", gstin: "", phone: "1" }).gstin, BUSINESS.gstin);
assert.equal(upgradeBusiness({ ...BUSINESS, gstin: "" }).gstin, "");
