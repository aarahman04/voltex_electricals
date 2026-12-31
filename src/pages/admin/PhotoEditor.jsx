import { useState } from "react";
import { resizeImage } from "../../lib/admin/resizeImage.js";
import { uploadPhoto } from "../../lib/admin/api.js";
import Photo from "./Photo.jsx";
import Sheet from "./Sheet.jsx";

// Photos of a product that came with a brand's data: add the shop's own, and
// hide the ones that shouldn't show.
export default function PhotoEditor({ product, curation, run, onClose }) {
  const before = curation.photos?.[product.uid] ?? [];
  const [own, setOwn] = useState(before);
  const [hidden, setHidden] = useState(() => new Set(curation.removedImages?.[product.uid] ?? []));
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const theirs = [...new Set([product.images.primary, ...(product.images.gallery ?? []), ...hidden].filter((url) => url && !url.startsWith("/images/") && !before.includes(url)))];
  const kept = own.length + theirs.filter((url) => !hidden.has(url)).length;

  async function choose(event) {
    const files = [...event.target.files];
    event.target.value = "";
    if (!files.length) return;
    if (own.length + files.length > 12) { setError("Keep up to 12 of your own photos per product."); return; }
    setError(""); setBusy("Preparing photos…");
    try {
      const photos = [];
      for (const file of files) photos.push(await resizeImage(file));
      setOwn([...own, ...photos]);
    } catch (err) { setError(err.message); }
    finally { setBusy(""); }
  }
  async function save() {
    setError("");
    try {
      if (own.length !== before.length || own.some((photo, i) => photo !== before[i])) {
        setBusy("Uploading photos…");
        const images = [];
        for (const photo of own) images.push(await uploadPhoto(photo));
        await run({ type: "photos", uid: product.uid, images });
      }
      const was = curation.removedImages?.[product.uid] ?? [];
      if (was.length !== hidden.size || was.some((url) => !hidden.has(url))) { setBusy("Saving…"); await run({ type: "images", uid: product.uid, urls: [...hidden] }); }
      onClose("Photos saved. The website updates in about 2 minutes.");
    } catch (err) { setError(err.message); setBusy(""); }
  }
  return <Sheet title={product.title} busy={Boolean(busy)} onClose={() => onClose()} footer={<button className="switch-btn" disabled={Boolean(busy) || !kept} onClick={save}>{busy || "Save photos"}</button>}>
    {error && <p role="alert" className="admin-banner admin-error">{error}</p>}
    <label className="admin-photo-picker"><span className="admin-camera" aria-hidden="true">＋</span><strong>Add your own photo</strong><span>Choose a photo, or drop one here. It becomes the main photo.</span><input type="file" accept="image/*" multiple aria-label="Add your own photo" disabled={Boolean(busy)} onChange={choose} /></label>
    {own.length > 0 && <><h3 className="photo-heading">Your photos</h3><div className="admin-cleanup-grid">{own.map((photo, index) => <div className="photo-own" key={index}><div className="admin-photo"><Photo photo={photo} /></div><button type="button" disabled={Boolean(busy)} onClick={() => setOwn(own.filter((_, i) => i !== index))}>Remove</button></div>)}</div></>}
    {theirs.length > 0 && <><h3 className="photo-heading">Photos from the brand</h3><p className="admin-muted">Untick a photo to hide it from the website.</p><div className="admin-cleanup-grid">{theirs.map((url) => <label key={url}><div className="admin-photo"><Photo photo={url} /></div><span><input type="checkbox" disabled={Boolean(busy)} checked={!hidden.has(url)} onChange={() => { const next = new Set(hidden); if (next.has(url)) next.delete(url); else next.add(url); setHidden(next); }} />Show</span></label>)}</div></>}
    {!kept && <p role="alert" className="admin-banner admin-error">Keep at least one photo, or remove the product instead.</p>}
  </Sheet>;
}
