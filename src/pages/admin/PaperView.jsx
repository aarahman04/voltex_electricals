import { useEffect, useRef, useState } from "react";
import Portal from "../../components/Portal.jsx";
import { paperData } from "../../lib/admin/invoice.js";
import { layOut, paperRoot } from "../../lib/admin/paper.js";

// Which part of the invoice a spot on the paper belongs to.
const PARTS = [
  ["tbody tr", "item"], [".amounts", "totals"], [".words, .intro", "messages"], [".details > div:nth-child(1)", "customer"],
  [".details > div:nth-child(2), .details > div:nth-child(3)", "terms"], [".opening h2", "number"], ["header", "business"],
];
const HINT = `:is(${PARTS.map(([selector]) => selector).join(",")}) { cursor: pointer }
@media (hover: hover) { :is(${PARTS.map(([selector]) => selector).join(",")}):hover { outline: 2px solid #ae4818; outline-offset: -2px; background: #fdf3ec } }`;

// The finished pages. The real ones are laid out off screen at full size (that
// copy is measured, printed and turned into the PDF); what shows here is a
// scaled copy. Tapping a part of it calls onPick(part, itemIndex).
export default function PaperView({ invoice, business, onPick, onPages }) {
  const paper = useRef(null);
  const frame = useRef(null);
  const copy = useRef(null);
  const [size, setSize] = useState(null);
  const [error, setError] = useState("");
  const [room, setRoom] = useState(0);
  const [large, setLarge] = useState(false);

  useEffect(() => {
    let stale = false;
    // A short pause, so typing doesn't lay the pages out on every letter.
    const timer = setTimeout(async () => {
      try {
        const pages = await layOut(paper.current, paperData(invoice, business));
        if (stale) return;
        const root = paperRoot(copy.current);
        const hint = document.createElement("style");
        hint.textContent = HINT;
        root.append(hint, ...pages.map((page) => page.cloneNode(true)));
        setSize({ width: pages[0].offsetWidth, height: pages[0].offsetHeight, count: pages.length });
        setError("");
        onPages?.(pages);
      } catch (err) { if (!stale) { setError(err.message); onPages?.(null); } }
    }, onPages ? 0 : 200);
    return () => { stale = true; clearTimeout(timer); };
  }, [invoice, business, onPages]);

  useEffect(() => {
    const observer = new ResizeObserver(([entry]) => setRoom(entry.contentRect.width));
    observer.observe(frame.current);
    return () => observer.disconnect();
  }, []);

  function pick(event) {
    const spot = event.nativeEvent.composedPath()[0];
    const part = PARTS.find(([selector]) => spot.closest?.(selector));
    if (part) onPick(part[1], part[1] === "item" ? Number(spot.closest("tr").cells[0].textContent) - 1 : undefined);
  }

  const scale = size ? (large ? 1 : Math.min(1, room / size.width)) : 0;
  return <>
    <Portal><div className="invoice-print" ref={paper} aria-hidden="true" /></Portal>
    {error && <p role="alert" className="admin-banner admin-error">{error}</p>}
    <div className="invoice-paper-bar"><span className="admin-muted" role="status">{size && `${size.count} ${size.count === 1 ? "page" : "pages"} · ${window.matchMedia("(pointer: fine)").matches ? "click" : "tap"} any part to change it`}</span>{size && room < size.width && <button type="button" className="admin-chip" onClick={() => setLarge(!large)}>{large ? "Fit" : "Zoom in"}</button>}</div>
    {/* A shortcut only: everything here has its own button in the form. */}
    <div className="invoice-paper" ref={frame} onClick={pick}><div style={size && { width: size.width * scale, height: size.height * size.count * scale }}><div ref={copy} style={{ transform: `scale(${scale})` }} /></div></div>
  </>;
}
