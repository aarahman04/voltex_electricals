import { useEffect, useState } from "react";
import { BUSINESS, blankInvoice, blankLine, suggestNumber, upgradeBusiness, upgradeInvoice } from "./invoice.js";

// Invoices hold customer details, and the repository behind /api/admin is
// public, so they stay in this browser and are never sent to that API.
const CURRENT = "voltex-admin:invoice";
const SAVED = "voltex-admin:invoices";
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

export function useInvoice() {
  const [invoice, setInvoice, invoiceFailed] = useStored(CURRENT, blankInvoice(), upgradeInvoice);
  const [saved, setSaved, savedFailed] = useStored(SAVED, [], (list) => list.map(upgradeInvoice));
  const [business, setBusiness, businessFailed] = useStored(SELLER, BUSINESS, upgradeBusiness);

  const patch = (fields) => setInvoice((current) => ({ ...current, ...fields }));
  const setLines = (change) => setInvoice((current) => ({ ...current, lines: change(current.lines) }));
  return {
    invoice, saved, business, setBusiness, patch, setLines,
    failed: invoiceFailed || savedFailed || businessFailed,
    unsaved: invoice.lines.length > 0 && JSON.stringify(saved.find((item) => item.id === invoice.id)) !== JSON.stringify(invoice),
    countOf: (uid) => invoice.lines.filter((line) => line.uid === uid).reduce((sum, line) => sum + (Number(line.qty) || 0), 0),
    // Adding the same product again raises its quantity, like a cart.
    add: (line) => setLines((lines) => {
      const index = line.uid ? lines.findIndex((item) => item.uid === line.uid) : -1;
      return index === -1 ? [...lines, line] : lines.map((item, i) => (i === index ? { ...item, qty: String((Number(item.qty) || 0) + 1) } : item));
    }),
    // One more or one fewer from the product list. None left takes the line off.
    step: (uid, by) => setLines((lines) => lines.flatMap((item, index) => {
      if (index !== lines.findLastIndex((other) => other.uid === uid)) return [item];
      const qty = (Number(item.qty) || 0) + by;
      return qty > 0 ? [{ ...item, qty: String(qty) }] : [];
    })),
    // A number the app filled in follows the type; one typed by hand stays.
    setType: (type) => setInvoice((current) => ({
      ...current, type, number: !current.number || current.number === suggestNumber(current.type, saved) ? suggestNumber(type, saved) : current.number,
    })),
    save: () => setSaved((list) => [invoice, ...list.filter((item) => item.id !== invoice.id)]),
    open: setInvoice,
    remove: (id) => setSaved((list) => list.filter((item) => item.id !== id)),
    // Terms and the sales rep carry over; the customer's PO doesn't.
    start: () => setInvoice(blankInvoice({
      type: invoice.type,
      number: suggestNumber(invoice.type, saved),
      terms: invoice.terms,
      references: invoice.references.map(([label, value]) => [label, /\bPO\b/i.test(label) ? "" : value]),
      cgst: invoice.cgst, sgst: invoice.sgst, igst: invoice.igst, roundOff: invoice.roundOff,
    })),
    copy: (source) => {
      const { id, date, ...fresh } = blankInvoice();
      setInvoice({ ...fresh, ...source, id, date, due: "", number: suggestNumber(source.type, saved), lines: source.lines.map((line) => ({ ...line, id: blankLine().id })) });
    },
  };
}
