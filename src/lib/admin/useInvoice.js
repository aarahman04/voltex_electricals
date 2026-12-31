import { useEffect, useMemo, useRef, useState } from "react";
import { BUSINESS, blankInvoice, blankLine, nextReferences, recall, remembered, sameName, suggestNumber, today, upgradeBusiness, upgradeInvoice } from "./invoice.js";

// Invoices hold customer details, and the repository behind /api/admin is
// public, so they stay in this browser and are never sent to that API.
const CURRENT = "voltex-admin:invoice";
const OTHERS = "voltex-admin:invoices";
const SELLER = "voltex-admin:invoice-business";
// Numbers of bills that were sent and then deleted: the customer still has them.
const USED = "voltex-admin:invoice-numbers-used";
const CUSTOMERS = "voltex-admin:customers";

function read(key, fallback) {
  try { return JSON.parse(localStorage.getItem(key)) ?? fallback; }
  catch { return fallback; }
}

function useStored(key, fallback, upgrade) {
  const [value, setValue] = useState(() => upgrade(read(key, fallback)));
  const [failed, setFailed] = useState(false);
  // The same invoice may be open in another tab. Follow its changes, or this
  // tab's older copy would overwrite them. What came from there isn't written
  // back, as the other tab may already have moved on.
  const received = useRef(null);
  useEffect(() => {
    const follow = (event) => {
      if (event.key !== key || !event.newValue) return;
      received.current = upgrade(JSON.parse(event.newValue));
      setValue(received.current);
    };
    window.addEventListener("storage", follow);
    return () => window.removeEventListener("storage", follow);
  }, [key, upgrade]);
  useEffect(() => {
    if (value === received.current) return;
    try { localStorage.setItem(key, JSON.stringify(value)); }
    // Losing an invoice silently is worse than one extra render.
    // oxlint-disable-next-line react/set-state-in-effect
    catch { setFailed(true); }
  }, [key, value]);
  return [value, setValue, failed];
}

const hasContent = (invoice) => invoice.lines.length > 0 || invoice.customer.name.trim() !== "";

const upgradeList = (list) => list.map(upgradeInvoice);
const keep = (value) => value;
// A blank one left open since last week is for today. One that never got a
// number gets the next.
function upgradeOpen(stored) {
  const invoice = upgradeInvoice(stored);
  const number = invoice.number || (invoice.sent ? "" : suggestNumber(invoice.type, [...read(OTHERS, []).filter((item) => item.id !== invoice.id), ...read(USED, [])]));
  return hasContent(invoice) ? { ...invoice, number } : { ...invoice, number, date: today() };
}

// There is no Save button: the open invoice is stored on every change, and is
// part of the list as soon as it has a customer or an item.
export function useInvoice() {
  const [invoice, setInvoice, invoiceFailed] = useStored(CURRENT, blankInvoice(), upgradeOpen);
  const [stored, setStored, storedFailed] = useStored(OTHERS, [], upgradeList);
  const [business, setBusiness, businessFailed] = useStored(SELLER, BUSINESS, upgradeBusiness);
  const [used, setUsed] = useStored(USED, [], keep);
  const [customers, setCustomers, customersFailed] = useStored(CUSTOMERS, [], keep);
  const others = useMemo(() => stored.filter((item) => item.id !== invoice.id), [stored, invoice.id]);
  const items = useMemo(() => remembered(others), [others]);
  const saved = hasContent(invoice) ? [invoice, ...others] : others;

  const nextFor = (type, bills) => suggestNumber(type, [...bills, ...used]);
  const patch = (fields) => setInvoice((current) => ({ ...current, ...fields, changed: Date.now() }));
  const setLines = (change) => setInvoice((current) => ({ ...current, lines: change(current.lines), changed: Date.now() }));
  // Put the open invoice in the list and show another.
  const show = (next) => {
    setStored(saved.filter((item) => item.id !== next.id));
    setInvoice(next);
  };
  const copyOf = (source, type) => {
    const { id, date, due, sent } = blankInvoice();
    // "Pleased to quote" has no place on an invoice, even in their own words.
    const reword = (text) => (type !== source.type && /quot/i.test(text ?? "") ? null : text);
    return { ...source, id, date, due, sent, type, changed: Date.now(), introduction: reword(source.introduction), closing: reword(source.closing), number: nextFor(type, saved), lines: source.lines.map((line) => ({ ...line, id: blankLine().id })) };
  };
  return {
    invoice, saved, others, items, business, setBusiness, patch, setLines,
    failed: invoiceFailed || storedFailed || businessFailed || customersFailed,
    customers,
    saveCustomer: (customer) => setCustomers([customer, ...customers.filter((item) => !sameName(item, customer))]),
    forgetCustomer: (customer) => setCustomers(customers.filter((item) => item !== customer)),
    countOf: (uid) => invoice.lines.filter((line) => line.uid === uid).reduce((sum, line) => sum + (Number(line.qty) || 0), 0),
    // Adding the same product again raises its quantity, like a cart.
    add: (line) => setLines((lines) => {
      const index = line.uid ? lines.findIndex((item) => item.uid === line.uid) : -1;
      return index === -1 ? [...lines, recall(line, items)] : lines.map((item, i) => (i === index ? { ...item, qty: String((Number(item.qty) || 0) + 1) } : item));
    }),
    addAll: (added) => setLines((lines) => [...lines, ...added.map((line) => recall(line, items))]),
    // A number the app filled in follows the type; one typed by hand stays.
    setType: (type) => setInvoice((current) => ({
      ...current, type, changed: Date.now(), number: !current.number || current.number === nextFor(current.type, others) ? nextFor(type, others) : current.number,
    })),
    markSent: () => {
      patch({ sent: today() });
      // Ask the browser not to clear this site's storage to save space.
      navigator.storage?.persist?.().catch(() => {});
    },
    open: show,
    remove: (id) => {
      const gone = saved.find((item) => item.id === id);
      const spent = gone.sent && gone.number ? [{ type: gone.type, number: gone.number }] : [];
      setUsed([...spent, ...used]);
      setStored(others.filter((item) => item.id !== id));
      if (id === invoice.id) setInvoice(blankInvoice({ type: invoice.type, number: spent.length ? suggestNumber(invoice.type, [...others, ...spent, ...used]) : invoice.number, references: nextReferences(invoice.references, business) }));
    },
    // Terms and the sales rep carry over to the next one.
    start: () => show(blankInvoice({
      type: invoice.type,
      number: nextFor(invoice.type, saved),
      terms: invoice.terms,
      references: nextReferences(invoice.references, business),
      cgst: invoice.cgst, sgst: invoice.sgst, igst: invoice.igst, roundOff: invoice.roundOff,
    })),
    copy: (source) => show(copyOf(source, source.type)),
    // An accepted quotation becomes a tax invoice with everything filled in.
    toInvoice: (source) => show(copyOf(source, "Tax Invoice")),
    restore: (backup) => {
      // New ones, and newer copies of ones already here.
      const mine = new Map(saved.map((item) => [item.id, item]));
      const added = backup.invoices.filter((item) => !mine.has(item.id) || item.changed > mine.get(item.id).changed);
      const ids = new Set(added.map((item) => item.id));
      setStored([...others.filter((item) => !ids.has(item.id)), ...added.filter((item) => item.id !== invoice.id)]);
      if (ids.has(invoice.id)) setInvoice(added.find((item) => item.id === invoice.id));
      // Nothing on the open one yet: number it after the ones just brought in.
      else if (!hasContent(invoice)) setInvoice({ ...invoice, number: nextFor(invoice.type, [...added, ...others]) });
      setCustomers([...customers, ...backup.customers.filter((item) => !customers.some((mine) => sameName(mine, item)))]);
      if (!saved.length) setBusiness(backup.business);
      return added.length;
    },
  };
}
