import { useEffect, useMemo, useState } from "react";
import { BUSINESS, blankInvoice, blankLine, nextReferences, recall, remembered, suggestNumber, today, upgradeBusiness, upgradeInvoice } from "./invoice.js";

// Invoices hold customer details, and the repository behind /api/admin is
// public, so they stay in this browser and are never sent to that API.
const CURRENT = "voltex-admin:invoice";
const OTHERS = "voltex-admin:invoices";
const SELLER = "voltex-admin:invoice-business";

function read(key, fallback) {
  try { return JSON.parse(localStorage.getItem(key)) ?? fallback; }
  catch { return fallback; }
}

function useStored(key, fallback, upgrade) {
  const [value, setValue] = useState(() => upgrade(read(key, fallback)));
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    try { localStorage.setItem(key, JSON.stringify(value)); }
    // Losing an invoice silently is worse than one extra render.
    // oxlint-disable-next-line react/set-state-in-effect
    catch { setFailed(true); }
  }, [key, value]);
  return [value, setValue, failed];
}

const hasContent = (invoice) => invoice.lines.length > 0 || invoice.customer.name.trim() !== "";

// There is no Save button: the open invoice is stored on every change, and is
// part of the list as soon as it has a customer or an item.
export function useInvoice() {
  const [invoice, setInvoice, invoiceFailed] = useStored(CURRENT, blankInvoice(), upgradeInvoice);
  const [stored, setStored, storedFailed] = useStored(OTHERS, [], (list) => list.map(upgradeInvoice));
  const [business, setBusiness, businessFailed] = useStored(SELLER, BUSINESS, upgradeBusiness);
  const others = useMemo(() => stored.filter((item) => item.id !== invoice.id), [stored, invoice.id]);
  const items = useMemo(() => remembered(others), [others]);
  const saved = hasContent(invoice) ? [invoice, ...others] : others;

  const patch = (fields) => setInvoice((current) => ({ ...current, ...fields }));
  const setLines = (change) => setInvoice((current) => ({ ...current, lines: change(current.lines) }));
  // Put the open invoice in the list and show another.
  const show = (next) => {
    setStored(saved.filter((item) => item.id !== next.id));
    setInvoice(next);
  };
  const copyOf = (source, type) => {
    const { id, date, due, sent } = blankInvoice();
    return { ...source, id, date, due, sent, type, number: suggestNumber(type, saved), lines: source.lines.map((line) => ({ ...line, id: blankLine().id })) };
  };
  return {
    invoice, saved, others, items, business, setBusiness, patch, setLines,
    failed: invoiceFailed || storedFailed || businessFailed,
    countOf: (uid) => invoice.lines.filter((line) => line.uid === uid).reduce((sum, line) => sum + (Number(line.qty) || 0), 0),
    // Adding the same product again raises its quantity, like a cart.
    add: (line) => setLines((lines) => {
      const index = line.uid ? lines.findIndex((item) => item.uid === line.uid) : -1;
      return index === -1 ? [...lines, recall(line, items)] : lines.map((item, i) => (i === index ? { ...item, qty: String((Number(item.qty) || 0) + 1) } : item));
    }),
    addAll: (added) => setLines((lines) => [...lines, ...added.map((line) => recall(line, items))]),
    // One more or one fewer from the product list. None left takes the line off.
    step: (uid, by) => setLines((lines) => lines.flatMap((item, index) => {
      if (index !== lines.findLastIndex((other) => other.uid === uid)) return [item];
      const qty = (Number(item.qty) || 0) + by;
      return qty > 0 ? [{ ...item, qty: String(qty) }] : [];
    })),
    // A number the app filled in follows the type; one typed by hand stays.
    setType: (type) => setInvoice((current) => ({
      ...current, type, number: !current.number || current.number === suggestNumber(current.type, others) ? suggestNumber(type, others) : current.number,
    })),
    markSent: () => {
      patch({ sent: today() });
      // Ask the browser not to clear this site's storage to save space.
      navigator.storage?.persist?.().catch(() => {});
    },
    open: show,
    remove: (id) => {
      setStored(others.filter((item) => item.id !== id));
      if (id === invoice.id) setInvoice(blankInvoice({ type: invoice.type, number: invoice.number, references: nextReferences(invoice.references, business) }));
    },
    // Terms and the sales rep carry over to the next one.
    start: () => show(blankInvoice({
      type: invoice.type,
      number: suggestNumber(invoice.type, saved),
      terms: invoice.terms,
      references: nextReferences(invoice.references, business),
      cgst: invoice.cgst, sgst: invoice.sgst, igst: invoice.igst, roundOff: invoice.roundOff,
    })),
    copy: (source) => show(copyOf(source, source.type)),
    // An accepted quotation becomes a tax invoice with everything filled in.
    toInvoice: (source) => show(copyOf(source, "Tax Invoice")),
    restore: (backup) => {
      const known = new Set(saved.map((item) => item.id));
      const added = backup.invoices.filter((item) => !known.has(item.id));
      setStored([...others, ...added]);
      if (!saved.length) setBusiness(backup.business);
      return added.length;
    },
  };
}
