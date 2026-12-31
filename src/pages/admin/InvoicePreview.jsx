import { useCallback, useEffect, useState } from "react";
import { fileName } from "../../lib/admin/invoice.js";
import PaperView from "./PaperView.jsx";
import Sheet from "./Sheet.jsx";

// The last look, and the ways to send it.
export default function InvoicePreview({ invoice, business, onPick, onSent, onClose }) {
  const [pages, setPages] = useState(null);
  const [made, setMade] = useState({});
  const [message, setMessage] = useState("");
  const name = fileName(invoice);
  const onPages = useCallback((next) => { setPages(next); setMade({}); }, []);

  // Made ahead of the tap: phones only allow sharing straight after one.
  useEffect(() => {
    if (!pages) return undefined;
    let stale = false;
    (async () => {
      const { canDraw, toPdf } = await import("../../lib/admin/pdf.js");
      const next = canDraw(pages) ? { file: new File([await toPdf(pages)], `${name}.pdf`, { type: "application/pdf" }) } : { printOnly: true };
      if (!stale) setMade(next);
    })().catch((error) => { if (!stale) setMade({ error: error.message }); });
    return () => { stale = true; };
  }, [pages, name]);

  const { file, printOnly, error } = made;
  async function share() {
    try { await navigator.share({ files: [file], title: name }); onSent(); setMessage("Shared."); }
    catch (err) { if (err.name !== "AbortError") setMessage("Sharing didn’t work. Download the PDF instead."); }
  }
  function download() {
    const url = URL.createObjectURL(file);
    const link = document.createElement("a");
    link.href = url;
    link.download = file.name;
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 60000);
    onSent();
    setMessage("PDF downloaded.");
  }
  function print() {
    // Browsers offer the page title as the file name.
    const title = document.title;
    document.title = name;
    window.addEventListener("afterprint", () => { document.title = title; }, { once: true });
    window.print();
    onSent();
  }
  const canShare = file && navigator.canShare?.({ files: [file] });

  return <Sheet wide title="Check and send" onClose={onClose} footer={<>
    {canShare && <button className="switch-btn invoice-share" onClick={share}>Share on WhatsApp, email…</button>}
    <button className={canShare || printOnly ? "admin-button" : "switch-btn"} disabled={!file} onClick={download}>{!pages || file || error || printOnly ? "Download PDF" : "Making PDF…"}</button>
    <button className={printOnly ? "switch-btn" : "admin-button"} disabled={!pages} onClick={print}>Print</button>
  </>}>
    {error && <p role="alert" className="admin-banner admin-error">{error}</p>}
    {printOnly && <p className="admin-banner">This has letters the PDF maker can’t draw. Tap Print and choose “Save as PDF” instead.</p>}
    {message && <p role="status" className="admin-banner admin-success">{message}</p>}
    <PaperView invoice={invoice} business={business} onPick={onPick} onPages={onPages} />
  </Sheet>;
}
