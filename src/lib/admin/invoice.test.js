// Run with: node --test src/lib/admin/invoice.test.js
import assert from "node:assert/strict";
import { BUSINESS, blankInvoice, blankLine, clean, inWords, lineAmount, lineCode, lineHsn, money, nextNumber, makeBackup, nextReferences, paperData, parseList, productLine, readBackup, recall, remembered, suggestNumber, taxAdvice, totals, unitPrice, upgradeBusiness, upgradeInvoice, withOption } from "./invoice.js";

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
assert.deepEqual([demo.expires, paperData(blankInvoice(), BUSINESS).expires], ["31/12/2026", ""]);
const igst = paperData({ ...blankInvoice(), taxMode: "igst", lines: sample }, BUSINESS);
assert.deepEqual(igst.terms.filter(([label]) => label.includes("GST")), [["IGST", "18%"]]);
assert.deepEqual(igst.totals.map(([label]) => label).filter((label) => label.includes("GST")), ["IGST (18%)"]);
assert.ok(!/quot/i.test(JSON.stringify(igst)), "no quotation wording on an invoice");

// Which tax a GSTIN points to, both ways.
const from = (gstin, taxMode) => taxAdvice({ taxMode, customer: { gstin } }, BUSINESS);
assert.deepEqual(from("27AALCV7125M1ZQ", "split"), { taxMode: "igst", state: "Maharashtra" });
assert.deepEqual(from("36AALCV7125M1ZQ", "igst"), { taxMode: "split", state: "Telangana" });
for (const [gstin, mode] of [["36AALCV7125M1ZQ", "split"], ["27AALCV7125M1ZQ", "igst"], ["27AALCV7125M1ZQ", "none"], ["27", "split"], ["", "split"]]) assert.equal(from(gstin, mode), null);

// The last customer's PO and state never reach the next invoice.
assert.deepEqual(nextReferences([["Sales rep.", "R"], ["Place of supply", "Goa"], ["Customer PO", "77"]], BUSINESS), [["Sales rep.", "Mohammed Nooruddin"], ["Place of supply", "Telangana"], ["Customer PO", ""]]);
// Someone under another title keeps their own phone.
assert.deepEqual(nextReferences([["Manager", "R"], ["Mobile", "1"]], BUSINESS).slice(0, 2), [["Manager", "R"], ["Mobile", "1"]]);
// An unsent bill from before gets our person once; one they were taken off stays that way.
const nobody = [["Sales rep.", ""], ["Mobile", ""]];
const person = (fields) => upgradeInvoice({ ...blankInvoice({ references: nobody }), ...fields }).references[0][1];
assert.deepEqual([person({ ourPerson: undefined }), person({ ourPerson: undefined, sent: "2026-01-01" }), person({})], ["Mohammed Nooruddin", "", ""]);

// Codes come from the name until someone types over them.
const typed = blankLine({ description: "4 sqmm wire, red" });
assert.equal(lineHsn(typed), "85446090");
assert.match(lineCode(typed), /^VE-\d{7}$/);
assert.equal(lineCode(typed), lineCode(blankLine({ description: " 4 SQMM  wire, red " })));
assert.deepEqual([lineCode({ ...typed, code: "A1" }), lineHsn({ ...typed, hsn: "" }), lineCode(blankLine())], ["A1", "", ""]);
for (const [name, hsn] of [["Fan box", "85389000"], ["Orient wall fan", "84145150"], ["Plug-in LED light", "9405"], ["Plastic wall plug", ""], ["MCB 32A", "85362030"], ["6A switch", "85365090"], ["Copper lugs for cable", "85369090"]]) assert.equal(lineHsn(blankLine({ description: name })), hsn, name);

// What an item sold for last time, percent included, comes back with it.
const memory = remembered([{ lines: [blankLine({ description: "Copper Lug", price: "100", percent: "5", hsn: "8536", unit: "PAC" })] }, { lines: [blankLine({ description: "copper lug", price: "50" })] }]);
const again = recall(blankLine({ description: "copper lug " }), memory);
assert.deepEqual([again.price, again.hsn, again.unit, again.percent], ["105", "8536", "PAC", ""]);
assert.equal(recall(blankLine({ description: "copper lug", price: "90" }), memory).price, "90");

// Pasted lists.
const pasted = (text) => parseList(text).map((l) => [l.description, l.qty, l.unit, l.price]);
assert.deepEqual(pasted(`1. Polycab 4 sqmm 3 core cable - 90 mtr
2) Copper lug 16 sqmm x 20

- Anchor 6A switch 1M: 77 nos @ 34
Havells 9W bulb 10 pcs rs. 120/-
5 boxes of PVC tape
Finolex wire 1.5 sqmm qty 4 rolls @ ₹1,650.50
Earthing plate
18W panel light`), [
  ["Polycab 4 sqmm 3 core cable", "90", "MTR", ""], ["Copper lug 16 sqmm", "20", "NOS", ""], ["Anchor 6A switch 1M", "77", "NOS", "34"], ["Havells 9W bulb", "10", "NOS", "120"],
  ["PVC tape", "5", "BOX", ""], ["Finolex wire 1.5 sqmm", "4", "ROL", "1650.50"], ["Earthing plate", "1", "NOS", ""], ["18W panel light", "1", "NOS", ""],
]);
const excel = parseList("S.No.\tHSN Code\tItem Code\tDescription\tUnit\tQty\tRate\tAmount\n1\t85446090\tPCAA25X4C\tPOLYCAB ALUMINIUM CABLE 25 SQMM\tMTR\t30.00\t1,216.00\t36,480.00");
assert.equal(excel.length, 1);
assert.deepEqual([excel[0].hsn, excel[0].code, excel[0].description, excel[0].unit, excel[0].qty, excel[0].price], ["85446090", "PCAA25X4C", "POLYCAB ALUMINIUM CABLE 25 SQMM", "MTR", "30.00", "1216.00"]);

// A backup comes back whole; anything else is refused.
const backup = readBackup(makeBackup([invoice], { ...BUSINESS, name: "Shop" }));
assert.deepEqual(backup.invoices, [invoice]);
assert.equal(backup.business.name, "Shop");
assert.deepEqual(backup.customers, []);
assert.deepEqual(readBackup(makeBackup([invoice], BUSINESS, [{ name: "Asha" }])).customers, [{ name: "Asha" }]);
for (const bad of ["", "{}", "[]", '{"voltexInvoices":1}']) assert.throws(() => readBackup(bad), /backup file/);

// Each kind of document has its own series, and a used number is never offered.
const used = [{ type: "Tax Invoice", number: "A/008" }, { type: "Quotation", number: "Q/3" }, { type: "Tax Invoice", number: "A/009" }];
assert.equal(suggestNumber("Tax Invoice", used), "A/010");
assert.equal(suggestNumber("Quotation", used), "Q/4");
assert.equal(suggestNumber("Proforma Invoice", used, "2026-12-31"), "VE/PI/26-27/001");
assert.equal(suggestNumber("Tax Invoice", [], "2027-03-31"), "VE/26-27/001");
assert.equal(suggestNumber("Quotation", [], "2027-04-01"), "VE/QT/27-28/001");
// Typed once as 14, it carries on from there for every customer.
assert.equal(suggestNumber("Tax Invoice", [{ type: "Tax Invoice", number: "14" }]), "15");
assert.equal(suggestNumber("Tax Invoice", [{ type: "Tax Invoice", number: "13" }, { type: "Tax Invoice", number: "14" }]), "15");

// A new financial year starts a new series.
const lastYear = [{ type: "Tax Invoice", number: "VE/26-27/045" }];
assert.equal(suggestNumber("Tax Invoice", lastYear, "2027-03-31"), "VE/26-27/046");
assert.equal(suggestNumber("Tax Invoice", lastYear, "2027-04-01"), "VE/27-28/001");
assert.equal(suggestNumber("Tax Invoice", [{ type: "Tax Invoice", number: "VE/27-28/001" }, ...lastYear], "2027-04-02"), "VE/27-28/002");
assert.equal(suggestNumber("Tax Invoice", [{ type: "Tax Invoice", number: "2026-27/9" }], "2027-05-01"), "2027-28/1");
assert.equal(suggestNumber("Tax Invoice", [{ type: "Tax Invoice", number: "A-10-12-7" }], "2027-05-01"), "A-10-12-8");

// Invisible marks from WhatsApp, and a GSTIN typed in small letters.
const marked = paperData({ ...blankInvoice(), customer: { ...blankInvoice().customer, gstin: "27aalcv 7125m1zq" }, lines: sample }, BUSINESS);
assert.equal(marked.buyer.gstin, "27AALCV7125M1ZQ");
assert.equal(clean("\u202a+91 99999\u202c"), "+91 99999");
assert.equal(parseList("\u200eLug - 5 nos")[0].description, "Lug");

// Each size keeps its own price.
const sizes = remembered([{ lines: [blankLine({ uid: "fan", description: "Fan - 600", price: "" }), blankLine({ uid: "fan", description: "Fan - 1200", price: "2500" })] }, { lines: [blankLine({ uid: "fan", description: "Fan - 600", price: "1500" })] }]);
const small = recall(blankLine({ uid: "fan", description: "Fan - 600" }), sizes);
assert.equal(small.price, "1500");
assert.equal(withOption(small, { description: "Fan - 1200", code: "" }, sizes).price, "2500");
assert.equal(withOption(small, { description: "Fan - 900", code: "" }, sizes).price, "");
assert.equal(withOption({ ...small, price: "999" }, { description: "Fan - 900", code: "" }, sizes).price, "999");

// The brand's own prices fill the box, per option, until the shop sets one.
const priced = { uid: "b--fan", brand: "B", title: "Fan", variants: [{ sku: "1", price: 1500, options: { Size: "600" } }, { sku: "2", price: 2500, options: { Size: "1200" } }] };
const brandLine = productLine(priced, null);
assert.equal(brandLine.price, "1500");
assert.equal(withOption(brandLine, brandLine.options[1], new Map()).price, "2500");
assert.equal(withOption({ ...brandLine, price: "1400" }, brandLine.options[1], new Map()).price, "1400");
// What the shop charged last time beats the brand's price, but not its own set price.
const charged = new Map([["b fan - 600", { ...brandLine, price: "1350" }]]);
assert.equal(recall(brandLine, charged).price, "1350");
assert.equal(recall(productLine(priced, 999), charged).price, "999");
assert.deepEqual(productLine(priced, 999).options.map((o) => o.price), ["999", "999"]);
assert.equal(productLine({ uid: "b--x", brand: "B", title: "X", listPrice: 80, variants: [{ price: 0 }] }, null).price, "80");
assert.equal(productLine({ uid: "b--x", brand: "B", title: "X", variants: [] }, null).price, "");

// Invoices and details stored by the first version still open.
const old = upgradeInvoice({ id: "x", type: "Invoice", date: "2026-12-01", customer: { name: "A", gstin: "" }, lines: [], notes: "Deliver Monday" });
assert.equal(old.type, "Tax Invoice");
assert.equal(old.closing, "Deliver Monday");
assert.equal(old.customer.shipTo, "");
assert.deepEqual(upgradeInvoice(old), old);
assert.equal(upgradeBusiness({ name: "Shop", gstin: "", phone: "1" }).gstin, BUSINESS.gstin);
assert.equal(upgradeBusiness({ ...BUSINESS, gstin: "" }).gstin, "");
