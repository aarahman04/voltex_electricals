import { useCallback, useEffect, useState } from "react";
import { fileName, tidyFileName } from "../../lib/admin/invoice.js";
import PaperView from "./PaperView.jsx";
import Sheet from "./Sheet.jsx";

// The last look, and the ways to send it.
export default function InvoicePreview({ invoice, business, onPick, onSent, onClose }) {
  const [pages, setPages] = useState(null);
  const [made, setMade] = useState({});
  const [message, setMessage] = useState("");
  const [format, setFormat] = useState("pdf");
  // Null follows the number, customer and date.
  const [ownName, setOwnName] = useState(null);
  const name = tidyFileName(ownName ?? "") || fileName(invoice);
  const onPages = useCallback((next) => { setPages(next); setMade({}); }, []);

  // Made ahead of the tap: phones only allow sharing straight after one.
  useEffect(() => {
    if (!pages) return undefined;
    let stale = false;
    (async () => {
      const { canDraw, toImages, toPdf } = await import("../../lib/admin/pdf.js");
      const next = format === "image" ? { blobs: await toImages(pages) } : canDraw(pages) ? { blobs: [await toPdf(pages)] } : { printOnly: true };
      if (!stale) setMade(next);
    })().catch((error) => { if (!stale) setMade({ error: error.message }); });
    return () => { stale = true; };
  }, [pages, format]);

  const { blobs, printOnly, error } = made;
  const ending = format === "image" ? "png" : "pdf";
  const kind = format === "image" ? (pages?.length > 1 ? "images" : "image") : "PDF";
  const files = blobs?.map((blob, i) => new File([blob], `${name}${blobs.length > 1 ? ` page ${i + 1}` : ""}.${ending}`, { type: blob.type }));
  async function share() {
    try { await navigator.share({ files, title: name }); onSent(); setMessage("Shared."); }
    catch (err) { if (err.name !== "AbortError") setMessage("Sharing didn’t work. Download it instead."); }
  }
  function download() {
    for (const file of files) {
      const url = URL.createObjectURL(file);
      const link = document.createElement("a");
      link.href = url;
      link.download = file.name;
      link.click();
      setTimeout(() => URL.revokeObjectURL(url), 60000);
    }
    onSent();
    setMessage(`Downloaded: ${files.map((file) => file.name).join(", ")}`);
  }
  function print() {
    // Browsers offer the page title as the file name.
    const title = document.title;
    document.title = name;
    window.addEventListener("afterprint", () => { document.title = title; }, { once: true });
    window.print();
    onSent();
  }
  const canShare = files && navigator.canShare?.({ files });

  return <Sheet wide title="Check and send" onClose={onClose} footer={<>
    {canShare && <button className="switch-btn invoice-share" onClick={share}>Share {kind} on WhatsApp, email…</button>}
    <button className={canShare || printOnly ? "admin-button" : "switch-btn"} disabled={!files} onClick={download}>{!pages || files || error || printOnly ? `Download ${kind}` : `Making ${kind}…`}</button>
    <button className={printOnly ? "switch-btn" : "admin-button"} disabled={!pages} onClick={print}>Print</button>
  </>}>
    {error && <p role="alert" className="admin-banner admin-error">{error}</p>}
    {printOnly && <p className="admin-banner">This has letters the PDF maker can’t draw. Send it as an image, or tap Print and choose “Save as PDF”.</p>}
    {message && <p role="status" className="admin-banner admin-success">{message}</p>}
    <div className="send-as">
      <div><span className="invoice-label">Send as</span><div className="choices" role="group" aria-label="Send as">{[["pdf", "PDF"], ["image", "Image"]].map(([id, label]) => <button key={id} type="button" aria-pressed={format === id} onClick={() => { if (id !== format) { setFormat(id); setMade({}); setMessage(""); } }}>{label}</button>)}</div></div>
      <label>File name<span className="file-name"><input value={ownName ?? name} onChange={(e) => setOwnName(e.target.value)} onBlur={() => setOwnName((typed) => (typed?.trim() ? typed : null))} /><span>.{ending}</span></span></label>
    </div>
    <PaperView invoice={invoice} business={business} onPick={onPick} onPages={onPages} />
  </Sheet>;
}
