import { BRANDS } from "../../data/brands.js";

// Use current API records for admin products: their identity stays the same
// when a brand changes, and edits are visible before the site rebuilds.
// `scraped` is catalogFull, or the lighter storefront catalog when the full
// galleries aren't needed.
export function adminCatalogue(state, scraped) {
  return [
    ...scraped.filter((p) => !p.uid.startsWith("admin--")).map((p) => {
      const photos = state.curation?.photos?.[p.uid];
      return photos && p.images.primary !== photos[0] ? { ...p, images: { ...p.images, primary: photos[0], gallery: [...new Set([...photos, ...(p.images.gallery ?? [p.images.primary])])] } } : p;
    }),
    ...(state.products ?? []).map((p) => ({
      ...p,
      uid: `admin--${p.id}`,
      brand: BRANDS.find((b) => b.slug === p.brand)?.name || "No brand",
      brandSlug: p.brand || "other",
      images: { primary: p.images.find((url) => !state.curation?.removedImages?.[`admin--${p.id}`]?.includes(url)), gallery: p.images },
      variants: [{ sku: p.model, options: { Colour: p.color } }],
    })),
  ];
}

// Hand-added products carry their own price; scraped ones get theirs from curation.
export const shopPrice = (state, product) =>
  product.uid.startsWith("admin--") ? product.price : state.curation?.prices?.[product.uid];

// Where an invoice starts from: the shop's price, else the brand's own.
export const startPrice = (state, product) =>
  shopPrice(state, product) || (product.variants ?? []).find((v) => v.price > 0)?.price || product.listPrice || null;
