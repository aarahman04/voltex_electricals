import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { BrowserRouter } from "react-router-dom";
import "./index.css";
import "./design-refresh.css";
import "./shoppable-hero.css";
import "./voltex-system.css";
import App from "./App.jsx";
import { catalog } from "./data/catalog.js";

// Most product photos load from manufacturers' servers and some disappear.
// Swap any that fail for a neutral placeholder. Image errors don't bubble, so
// this listens in the capture phase.
const PHOTO_MISSING = "/images/photo-missing.svg";
window.addEventListener("error", ({ target }) => {
  if (!(target instanceof HTMLImageElement) || target.getAttribute("src") === PHOTO_MISSING) return;
  target.removeAttribute("srcset");
  target.src = PHOTO_MISSING;
}, true);

// Products removed in /admin since the last deploy. Waiting for this list left
// the page blank until the server answered, so draw first with the list from
// the last visit, and redraw only if it turns out something on show has gone.
const REMOVED = "voltex:removed";
const everything = [...catalog];
function hideRemoved(removed) {
  const hidden = new Set(removed);
  const shown = everything.filter((product) => !hidden.has(product.uid));
  const changed = shown.length !== catalog.length || shown.some((product, index) => product !== catalog[index]);
  if (changed) catalog.splice(0, catalog.length, ...shown);
  return changed;
}

try { hideRemoved(JSON.parse(localStorage.getItem(REMOVED)) ?? []); } catch { /* No stored list, or storage is off. */ }

const root = createRoot(document.getElementById("root"));
const render = (version) => root.render(
  <StrictMode>
    <BrowserRouter key={version}>
      <App />
    </BrowserRouter>
  </StrictMode>,
);
render(0);

async function refreshRemoved() {
  const response = await fetch(import.meta.env.DEV ? "/__admin?ids" : "/api/admin?ids", { cache: "no-store" });
  if (!response.ok) throw new Error(`Curation request failed: ${response.status}`);
  const { removed } = await response.json();
  const published = new Set(everything.map((product) => product.uid));
  const pending = (removed ?? []).map((item) => item.uid).filter((uid) => published.has(uid));
  if (hideRemoved(pending) && !location.pathname.startsWith("/admin")) render(1);
  try { localStorage.setItem(REMOVED, JSON.stringify(pending)); } catch { /* Storage is off; ask again next visit. */ }
}

refreshRemoved().catch((error) => console.error("Could not load live curation", error));
