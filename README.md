# Voltex Electricals

Vite/React product catalogue deployed to Vercel from the `main` branch.

## Local development

```sh
npm install
npm run dev
```

`/admin` works locally through the Vite development server (`/__admin`, no login). Everything it changes is written to files: `Products/curation.json` (removals, photo clean-up, prices on scraped products), `Products/admin/products.json` and `taxonomy.json` (products added by hand) and `public/products/admin/` (their photos); the catalogue is regenerated immediately. Run `npm run build` and `npm run lint` before publishing. The API contract is in `docs/admin-api.md`.

The admin has three sections. **Invoices** is where it opens. **Products** (`?tab=products`; the old `manage` and `remove` links go there) searches, prices, photographs, removes and restores everything on the website. **Add products** publishes new ones. Products added there can go on an invoice at once, before the website rebuilds.

Prices scraped from the brands (about 700 products) fill the price boxes in the admin as a starting point and are never shown on the public site; only a price saved in the admin is. On an invoice the order is: website price, then the last price charged on that device, then the brand's. A product's own photos added under Products come before the brand's (`photos` in `Products/curation.json`), which helps when a photo on a manufacturer's site stops loading.

Photos disappear from the brands' sites now and then. `npm run photos:check` finds them and lists them in `Products/dead-photos.json`; the build then uses the product's next photo, or the "Photo coming soon" picture. Products left without one are under **Products → Needs a photo**.

## Live admin setup

In the Vercel project, set these **Production** environment variables:

| Name | Value |
| --- | --- |
| `ADMIN_USERNAME` (or `CURATE_USERNAME`) | The admin username |
| `ADMIN_PASSWORD` (or `CURATE_PASSWORD`) | The admin password |
| `CURATION_GITHUB_TOKEN` | A GitHub fine-grained personal access token with **Contents: Read and write** permission for `aarahman04/voltex_electricals` |

`ADMIN_*` wins when both are set; the older `CURATE_*` names keep working. Keep the values in Vercel settings, not in Git. Redeploy the `main` branch after setting or changing environment variables.

GitHub keys expire. When this one does, the admin still opens (from the copy of the data deployed with the site) and bills work, but product changes can't be saved until a new key is set; a message at the top says so.

At `https://www.voltexelectricals.co.in/admin`, sign in. Every change is one commit to `main` made through the GitHub API, and the Vercel rebuild that follows publishes it (about 1–2 minutes). Removed products disappear immediately: the storefront reads the removal list on every new page load. Added products, prices, restores and photo clean-up appear after the rebuild.

The API is at `/api/admin`. It runs as a Vercel Function. Only authenticated requests can change anything. The public storefront reads only removed product IDs.

## Invoices

`/admin?tab=invoice` builds quotations, tax invoices and proforma invoices, then shares, downloads or prints them as an A4 landscape PDF.

- `src/lib/admin/invoice.js`: the arithmetic and every line of text on the paper (`node --test src/lib/admin/invoice.test.js`).
- `src/lib/admin/print-template.html`: the paper itself, from the shop's own template. Change the layout here.
- `src/lib/admin/paper.js` fits rows to pages: each page is filled, and rows tighten slightly when that saves a page; `src/lib/admin/pdf.js` turns those pages into a PDF.

Invoices, customer details and business details are kept in the browser's `localStorage` on that device. They must not go through `/api/admin`: it commits to this repository, which is public.

Each kind of document has one running number for all customers, starting again every April (`suggestNumber`), as GST Rule 46(b) asks. Numbers are kept per device too, so make tax invoices on one device. A bill is sent as a PDF or as PNG images, both drawn by `draw` in `pdf.js`.

The open invoice is stored on every change; there is no Save button. "Back up" and "Restore" under All move invoices between devices as a file. That file holds customer details, so never commit it.

## Search

`src/lib/search.js` is the one search used by the site and the admin (`node --test src/lib/search.test.js`). Add everyday names that differ from the catalogue's, such as "jhumar" for chandelier, to `SYNONYMS` there. `src/lib/units.js` makes "9 Watt" and "9W", or "48 inch" and "1200mm", the same thing.
