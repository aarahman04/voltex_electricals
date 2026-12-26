import { Suspense, lazy, useEffect, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { adminApi } from "../../lib/admin/api.js";
import Login from "./Login.jsx";
import { useInvoice } from "../../lib/admin/useInvoice.js";
import "../../admin.css";

// Each section loads when opened: Manage and Remove need every photo of every
// product, which the invoice shouldn't make a phone download.
const AddProducts = lazy(() => import("./AddProducts.jsx"));
const ManageProducts = lazy(() => import("./ManageProducts.jsx"));
const RemoveProducts = lazy(() => import("./RemoveProducts.jsx"));
const Invoice = lazy(() => import("./Invoice.jsx"));

// Scrolling over a number box that's being edited would change the number.
const releaseNumber = () => { if (document.activeElement?.type === "number") document.activeElement.blur(); };

export default function AdminApp() {
  const [state, setState] = useState(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const bill = useInvoice();
  const [params, setParams] = useSearchParams();
  const tab = ["add", "remove", "manage", "invoice"].includes(params.get("tab")) ? params.get("tab") : "add";
  async function load() {
    setError("");
    try { setState(await adminApi()); } catch (err) { setError(err.message); }
  }
  useEffect(() => { adminApi().then(setState).catch((err) => setError(err.message)); }, []);
  async function save(action) {
    const result = await adminApi(action);
    setState(result);
    return result;
  }
  return <div className="admin-shell" onWheel={releaseNumber}><meta name="robots" content="noindex" /><title>Admin — Voltex Electricals</title>
    <header className="admin-topbar"><a href="/" className="admin-wordmark nameplate">VOLTEX<span className="spec">Admin</span></a>{state?.authenticated && <><nav aria-label="Admin sections">{["add", "remove", "manage", "invoice"].map((t) => <button key={t} disabled={busy} aria-current={t === tab ? "page" : undefined} onClick={() => { setError(""); setParams({ tab: t }); }}>{t[0].toUpperCase() + t.slice(1)}{t === "invoice" && bill.invoice.lines.length > 0 && <span className="admin-nav-count">{bill.invoice.lines.length}</span>}</button>)}</nav><button className="admin-button" disabled={busy} onClick={async () => { setBusy(true); setError(""); try { await adminApi({ type: "logout" }); setState({ authenticated: false }); } catch (err) { setError(err.message); } finally { setBusy(false); } }}>Sign out</button></>}</header>
    {error && <div className="admin-width"><p role="alert" className="admin-banner admin-error">{error}</p>{!state && <button className="admin-button" onClick={load}>Try again</button>}</div>}
    {!state ? <main className="admin-width"><p role="status">{error ? "Could not load admin." : "Checking sign in…"}</p></main> : !state.authenticated ? <Login onLogin={setState} /> : <main className="admin-width" id="admin-main">
      <Suspense fallback={<p role="status">Loading…</p>}>
      {tab === "add" && <AddProducts state={state} save={save} setShellBusy={setBusy} />}
      {tab === "manage" && <ManageProducts state={state} save={save} setShellBusy={setBusy} bill={bill} />}
      {tab === "invoice" && <Invoice state={state} bill={bill} />}
      {tab === "remove" && <RemoveProducts state={state} save={save} setShellBusy={setBusy} />}
      </Suspense>
    </main>}
  </div>;
}
