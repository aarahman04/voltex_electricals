import { resolveBrand } from "./brands.js";
import { canonicalSubcategory } from "./taxonomy.js";

// Every Products/normalized/<brand>/<category>.lite.json is discovered at
// build time and bundled eagerly — these are written by `npm run data:build`
// (scripts/normalize.mjs) and hold only the fields list/search/facet pages
// read (id, title, vendor, category, subcategory, tags, variants, primary
// image). Description, specs and the full image gallery — the bulk of the
// data — are fetched one product at a time. See loadProductDetail below.
const liteModules = import.meta.glob("/Products/normalized/*/*.lite.json", {
  eager: true,
  import: "default",
});
function folderOf(path) {
  // "/Products/normalized/orient/fans.lite.json" -> "orient"
  return path.split("/").slice(-2, -1)[0];
}

// uid -> the file with its description, specs and gallery.
const detailPathByUid = new Map();

// One normalisation pass at load. Every downstream helper and page reads this
// shape and only this shape.
export const catalog = Object.entries(liteModules).flatMap(([path, rows]) => {
  const folder = folderOf(path);
  return (rows ?? []).map((raw) => {
    const brand = resolveBrand(raw.vendor, folder);
    // /admin products keep one stable uid even if their brand is assigned or
    // changed later, so enquiry lists and curation entries never go stale.
    const uid = `${folder === "admin" ? "admin" : brand.slug}--${raw.id}`;
    detailPathByUid.set(uid, `/catalogue/${folder}/${encodeURIComponent(raw.id)}.json`);
    return {
      uid,
      id: raw.id,
      title: raw.title,
      brand: brand.name,
      brandSlug: brand.slug,
      vendor: raw.vendor,
      category: raw.category,
      subcategory: canonicalSubcategory(raw.subcategory),
      tags: raw.tags ?? [],
      variants: raw.variants ?? [],
      images: raw.images ?? {},
      // Only set via /admin; scraped prices never reach the lite record.
      price: raw.price ?? null,
      // The brand’s own price, a starting point for invoices. Never shown on the site.
      listPrice: raw.listPrice ?? null,
      // Voltex Exclusive photographs taken in a styled room, not of the product alone.
      styledRoom: raw.styledRoom ?? false,
      // Detail-only fields: safe empty defaults so every existing `??`/`&&`
      // guard in ProductDetail.jsx keeps working before loadProductDetail
      // resolves.
      sourceUrl: undefined,
      description: "",
      specs: [],
    };
  });
});

const detailCache = new Map();

// Fetches the description/specs/full gallery for one product, from the file
// `npm run data:build` writes for it. Cached per uid so revisiting a product
// (or its own re-render) never re-fetches.
export async function loadProductDetail(uid) {
  if (detailCache.has(uid)) return detailCache.get(uid);
  const path = detailPathByUid.get(uid);
  if (!path) return null;
  const response = await fetch(path);
  if (!response.ok) throw new Error(`Could not load product details: ${response.status}`);
  const raw = await response.json();
  const detail = {
    sourceUrl: raw.sourceUrl,
    description: raw.description ?? "",
    specs: raw.specs ?? [],
    images: raw.images ?? {},
  };
  detailCache.set(uid, detail);
  return detail;
}
