import { Suspense, lazy, useEffect, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { adminApi } from "../../lib/admin/api.js";
import { isCommand } from "../../lib/admin/keys.js";
import Login from "./Login.jsx";
import { useInvoice } from "../../lib/admin/useInvoice.js";
import "../../admin.css";

// Each section loads when opened: Products needs every photo of every product,
// which the invoice shouldn't make a phone download.
const AddProducts = lazy(() => import("./AddProducts.jsx"));
const Products = lazy(() => import("./Products.jsx"));
const Invoice = lazy(() => import("./Invoice.jsx"));

const TABS = [["invoice", "Invoices"], ["products", "Products"], ["add", "Add products"]];
// Bookmarks from when these were sections of their own.
const MOVED = { manage: "products", remove: "products" };
const REFRESH_AFTER = 60_000;

// Scrolling over a number box that's being edited would change the number.
const releaseNumber = () => { if (document.activeElement?.type === "number") document.activeElement.blur(); };

export default function AdminApp() {
  const [state, setState] = useState(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const bill = useInvoice();
  const [params, setParams] = useSearchParams();
  const asked = MOVED[params.get("tab")] ?? params.get("tab");
  const tab = TABS.some(([id]) => id === asked) ? asked : "invoice";
  async function load() {
    setError("");
    try { setState(await adminApi()); } catch (err) { setError(err.message); }
  }
  useEffect(() => { adminApi().then(setState).catch((err) => setError(err.message)); }, []);
  // Coming back to this window picks up products added on another device.
  const signedIn = state?.authenticated;
  useEffect(() => {
    if (!signedIn || busy) return undefined;
    let last = Date.now();
    let stale = false;
    const refresh = () => {
      if (Date.now() - last < REFRESH_AFTER || document.querySelector("dialog[open]")) return;
      last = Date.now();
      adminApi().then((next) => { if (!stale && next.authenticated) setState(next); }).catch(() => {});
    };
    window.addEventListener("focus", refresh);
    return () => { stale = true; window.removeEventListener("focus", refresh); };
  }, [signedIn, busy, state]);
  // Ctrl K or ⌘K, or a plain "/", goes to the search box of the section.
  useEffect(() => {
    const find = (event) => {
      const typing = event.target.closest?.('input:not([type="number"]), textarea, select');
      if (!isCommand(event, "k") && (event.key !== "/" || typing)) return;
      const box = !document.querySelector("dialog[open]") && document.querySelector("[data-quick-search]");
      if (!box) return;
      event.preventDefault();
      box.focus();
      box.select();
    };
    window.addEventListener("keydown", find);
    return () => window.removeEventListener("keydown", find);
  }, []);
  async function save(action) {
    const result = await adminApi(action);
    setState(result);
    return result;
  }
  return <div className="admin-shell" onWheel={releaseNumber}><meta name="robots" content="noindex" /><title>Admin — Voltex Electricals</title>
    <header className="admin-topbar"><a href="/" className="admin-wordmark nameplate">VOLTEX<span className="spec">Admin</span></a>{state?.authenticated && <><nav aria-label="Admin sections">{TABS.map(([t, label]) => <button key={t} disabled={busy} aria-current={t === tab ? "page" : undefined} onClick={() => { setError(""); setParams({ tab: t }); }}>{t === "add" ? <><span className="nav-long">{label}</span><span className="nav-short">Add</span></> : label}{t === "invoice" && bill.invoice.lines.length > 0 && <span className="admin-nav-count">{bill.invoice.lines.length}</span>}</button>)}</nav><button className="admin-button" disabled={busy} onClick={async () => { setBusy(true); setError(""); try { await adminApi({ type: "logout" }); setState({ authenticated: false }); } catch (err) { setError(err.message); } finally { setBusy(false); } }}>Sign out</button></>}</header>
    {error && <div className="admin-width"><p role="alert" className="admin-banner admin-error">{error}</p>{!state && <button className="admin-button" onClick={load}>Try again</button>}</div>}
    {!state ? <main className="admin-width"><p role="status">{error ? "Could not load admin." : "Checking sign in…"}</p></main> : !state.authenticated ? <Login onLogin={setState} /> : <main className="admin-width" id="admin-main">
      {state.notice && <p role="status" className="admin-banner">{state.notice} Bills still work as normal.</p>}
      <Suspense fallback={<p role="status">Loading…</p>}>
      {tab === "add" && <AddProducts state={state} save={save} setShellBusy={setBusy} />}
      {tab === "products" && <Products state={state} save={save} setShellBusy={setBusy} bill={bill} />}
      {tab === "invoice" && <Invoice state={state} bill={bill} />}
      </Suspense>
    </main>}
  </div>;
}
