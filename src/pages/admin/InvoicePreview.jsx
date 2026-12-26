import { useEffect, useRef, useState } from "react";
import Portal from "../../components/Portal.jsx";
import { fileName, paperData } from "../../lib/admin/invoice.js";
import { layOut, paperRoot } from "../../lib/admin/paper.js";
import Sheet from "./Sheet.jsx";

// The finished pages, and the ways to send them. The real pages are laid out
// off screen at full size (that copy is measured, printed and turned into the
// PDF); what shows here is a scaled copy.
export default function InvoicePreview({ invoice, business, onSend, onClose }) {
  const paper = useRef(null);
  const frame = useRef(null);
  const copy = useRef(null);
  const [state, setState] = useState({ pages: 0 });
  const [large, setLarge] = useState(false);
  const [message, setMessage] = useState("");
  const name = fileName(invoice);

  useEffect(() => {
    let stale = false;
    (async () => {
      const pages = await layOut(paper.current, paperData(invoice, business));
      if (stale) return;
      paperRoot(copy.current).append(...pages.map((page) => page.cloneNode(true)));
      const size = { width: pages[0].offsetWidth, height: pages[0].offsetHeight * pages.length };
      setState({ pages: pages.length, size });
      // Made ahead of the tap: phones only allow sharing straight after one.
      const { canDraw, toPdf } = await import("../../lib/admin/pdf.js");
      if (!canDraw(pages)) return setState({ pages: pages.length, size, printOnly: true });
      const file = new File([await toPdf(pages)], `${name}.pdf`, { type: "application/pdf" });
      if (!stale) setState({ pages: pages.length, size, file });
    })().catch((error) => { if (!stale) setState((current) => ({ ...current, error: error.message })); });
    return () => { stale = true; };
  }, [invoice, business, name]);

  const { size, file, error, printOnly } = state;
  const [room, setRoom] = useState(0);
  useEffect(() => {
    const observer = new ResizeObserver(([entry]) => setRoom(entry.contentRect.width));
    observer.observe(frame.current);
    return () => observer.disconnect();
  }, []);
  const scale = size ? (large ? 1 : Math.min(1, room / size.width)) : 0;

  async function share() {
    onSend();
    try { await navigator.share({ files: [file], title: name }); }
    catch (err) { if (err.name !== "AbortError") setMessage("Sharing didn’t work. Download the PDF instead."); }
  }
  function download() {
    onSend();
    const url = URL.createObjectURL(file);
    const link = document.createElement("a");
    link.href = url;
    link.download = file.name;
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 60000);
    setMessage("PDF downloaded.");
  }
  function print() {
    onSend();
    // Browsers offer the page title as the file name.
    const title = document.title;
    document.title = name;
    window.addEventListener("afterprint", () => { document.title = title; }, { once: true });
    window.print();
  }
  const canShare = file && navigator.canShare?.({ files: [file] });

  return <>
    <Portal><div className="invoice-print" ref={paper} aria-hidden="true" /></Portal>
    <Sheet wide title="Check and send" onClose={onClose} footer={<>
      {canShare && <button className="switch-btn invoice-share" onClick={share}>Share PDF</button>}
      <button className={canShare || printOnly ? "admin-button" : "switch-btn"} disabled={!file} onClick={download}>{file || error || printOnly ? "Download PDF" : "Making PDF…"}</button>
      <button className={printOnly ? "switch-btn" : "admin-button"} disabled={!state.pages} onClick={print}>Print</button>
    </>}>
      {error && <p role="alert" className="admin-banner admin-error">{error}</p>}
      {printOnly && <p className="admin-banner">This has letters the PDF maker can’t draw. Tap Print and choose “Save as PDF” instead.</p>}
      <p role="status" className="admin-muted invoice-preview-note">{message || (state.pages ? `${state.pages} ${state.pages === 1 ? "page" : "pages"}, A4 landscape` : !error && "Laying out the pages…")}</p>
      <div className="invoice-preview" ref={frame}><div style={size && { width: size.width * scale, height: size.height * scale }}><div ref={copy} style={{ transform: `scale(${scale})` }} /></div></div>
      {size && room < size.width && <button className="admin-button invoice-zoom" onClick={() => setLarge(!large)}>{large ? "Fit to screen" : "Zoom in to read"}</button>}
    </Sheet>
  </>;
}
