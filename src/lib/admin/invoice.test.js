// Run with: node --test src/lib/admin/invoice.test.js
import assert from "node:assert/strict";
import { blankInvoice, blankLine, lineAmount, money, nextNumber, productLine, totals, unitPrice } from "./invoice.js";

// The client's own sample invoice, 24/12/2026.
const sample = [[32, 1090], [30, 216], [18, 713], [15, 338], [20, 18.3], [100, 7.8], [10, 7.2], [20, 6], [20, 12], [10, 7], [3, 470], [3, 400], [2, 267], [100, 175], [6, 36], [1, 5100]]
  .map(([qty, price]) => blankLine({ qty: String(qty), price: String(price) }));
const invoice = blankInvoice({ lines: sample });
const t = totals(invoice);
assert.equal(money(t.subtotal), "86,872.00");
assert.deepEqual(t.taxes, [{ label: "CGST (9%)", amount: 7818.48 }, { label: "SGST (9%)", amount: 7818.48 }]);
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
