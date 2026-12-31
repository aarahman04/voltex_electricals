import { useEffect, useMemo, useState } from "react";
import { loadProductDetail } from "../../data/catalog.js";
import { cdnImage } from "../../lib/image.js";

// A photo added minutes ago is in the repository before the site has rebuilt.
const UPLOADED = "https://raw.githubusercontent.com/aarahman04/voltex_electricals/main/public";

// `photo` is a URL or a freshly chosen file. With a `product`, its other photos
// are tried when that one doesn't load: many live on manufacturers' sites,
// which move or delete them.
export default function Photo({ photo, product, alt = "" }) {
  const [blobUrl, setBlobUrl] = useState("");
  useEffect(() => {
    if (!(photo instanceof Blob)) return undefined;
    const url = URL.createObjectURL(photo);
    // This effect owns the browser URL; recreate it after StrictMode cleanup.
    // oxlint-disable-next-line react/set-state-in-effect
    setBlobUrl(url);
    return () => URL.revokeObjectURL(url);
  }, [photo]);
  const isBlob = photo instanceof Blob;
  const source = isBlob ? blobUrl : photo;
  return isBlob && !blobUrl ? null : <PhotoImage key={source} source={source} product={product} alt={alt} />;
}

function PhotoImage({ source, product, alt }) {
  const [others, setOthers] = useState(product?.images.gallery ?? []);
  const [failed, setFailed] = useState(0);
  const [asked, setAsked] = useState(false);
  const sources = useMemo(() => [...new Set([source, ...others].filter(Boolean))].flatMap((url) => (url.startsWith("/products/admin/") ? [url, UPLOADED + url] : [url])), [source, others]);
  const current = sources[failed];
  const missing = !current;
  const uid = product?.uid;
  useEffect(() => {
    if (!missing || asked || !uid || uid.startsWith("admin--")) return;
    // oxlint-disable-next-line react/set-state-in-effect
    setAsked(true);
    loadProductDetail(uid).then((detail) => setOthers(detail?.images.gallery ?? [])).catch(() => {});
  }, [missing, asked, uid]);
  // Some manufacturers refuse photos requested from another website by name.
  return current ? <img key={current} src={cdnImage(current, 240)} alt={alt} loading="lazy" referrerPolicy="no-referrer" onError={() => setFailed(failed + 1)} />
    : <img src="/images/photo-missing.svg" alt="No photo yet" data-no-photo />;
}
