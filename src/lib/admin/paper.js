// Lays an invoice out on A4 pages using print-template.html. Pages are measured,
// not counted: each row goes on the sheet it really fits on.
import { clean } from "./invoice.js";
import source from "./print-template.html?raw";

const template = document.createElement("template");
template.innerHTML = source;

function fill(element, data) {
  for (const node of element.querySelectorAll("[data-field]")) {
    const value = node.dataset.field.split(".").reduce((obj, key) => obj?.[key], data);
    node.textContent = clean(value);
    // An empty table cell stays, or the rest of its row would move left.
    if (!node.textContent.trim() && node.tagName !== "TD") (node.closest("[data-optional]") || node).hidden = true;
  }
}

function clone(id, data) {
  const element = template.content.getElementById(id).content.firstElementChild.cloneNode(true);
  fill(element, data);
  return element;
}

function pairs(container, entries, amounts = false) {
  for (const [label, value] of entries) {
    if (!value) continue;
    const row = document.createElement("div");
    const left = document.createElement("span");
    const right = document.createElement(amounts ? "b" : "span");
    left.textContent = clean(label);
    right.textContent = clean(value);
    if (!amounts) {
      const colon = document.createElement("i");
      colon.textContent = ":";
      left.append(colon);
    }
    row.append(left, right);
    container.append(row);
  }
}

// An element whose shadow root carries the template's styles, so the website's
// CSS can't change the paper and the paper's can't change the website.
export function paperRoot(host) {
  const root = host.shadowRoot ?? host.attachShadow({ mode: "open" });
  root.replaceChildren(template.content.querySelector("style").cloneNode(true));
  return root;
}

// Row heights to try, in px. The text stays the same size; only the space
// around it changes.
const ROW_HEIGHTS = [17, 16, 15];
// The totals never sit on a last page with fewer items than this, if there are
// that many.
const LAST_PAGE_ROWS = 3;

// Returns the page elements. Throws when one item is too tall for a page.
export async function layOut(host, data) {
  await Promise.all([document.fonts.load("12px 'Voltex Print'"), document.fonts.load("bold 12px 'Voltex Print'")]);
  // Fewest pages wins; among those, the roomiest rows.
  let best = ROW_HEIGHTS[0];
  let pages = arrange(host, data, best);
  if (pages.length === 1) return pages;
  let shown = best;
  for (const height of ROW_HEIGHTS.slice(1)) {
    const tighter = arrange(host, data, height);
    shown = height;
    if (tighter.length < pages.length) { best = height; pages = tighter; }
  }
  return shown === best ? pages : arrange(host, data, best);
}

function arrange(host, data, rowHeight) {
  const root = paperRoot(host);
  const pages = [];
  function addPage() {
    const first = !pages.length;
    const page = clone("sheet", data);
    page.style.setProperty("--row", `${rowHeight}px`);
    page.querySelector(first ? ".continued" : ".opening").remove();
    if (first) {
      pairs(page.querySelector(".terms"), data.terms);
      pairs(page.querySelector(".references"), [[data.numberLabel, data.number], ["Date", data.date], ["Expires on", data.expires], ...data.references]);
    }
    root.append(page);
    pages.push(page);
    return page;
  }
  function fits(page) {
    const bottom = page.getBoundingClientRect().bottom - parseFloat(getComputedStyle(page).paddingBottom);
    return page.querySelector("footer").getBoundingClientRect().bottom <= bottom + 0.1;
  }

  const totals = clone("summary", data);
  pairs(totals.querySelector(".amounts"), data.totals, true);
  totals.querySelector(".amounts").lastElementChild.className = "grand";
  let page = addPage();
  for (const [index, item] of data.items.entries()) {
    const row = clone("line", { ...item, serial: index + 1 });
    const last = index === data.items.length - 1;
    const append = () => {
      page.querySelector("tbody").append(row);
      if (last) page.querySelector("footer").before(totals);
    };
    append();
    if (fits(page)) continue;
    row.remove();
    if (last) totals.remove();
    if (!page.querySelector("tbody tr")) throw new Error(pages.length === 1 ? "The customer details, terms or message are too long to leave room for items. Shorten them." : `Item ${index + 1} is too long to fit on a page. Shorten its description.`);
    page = addPage();
    append();
    if (!fits(page)) throw new Error(`Item ${index + 1}${last ? ", the closing message or payment details are" : " is"} too long to fit on a page. Shorten the text.`);
  }

  // Pages are filled to the bottom. Only when that leaves the totals nearly
  // alone do a few rows move over to keep them company.
  if (pages.length > 1) {
    const before = pages.at(-2).querySelector("tbody");
    const tail = page.querySelector("tbody");
    while (tail.rows.length < LAST_PAGE_ROWS && before.rows.length > LAST_PAGE_ROWS) {
      const row = before.lastElementChild;
      tail.prepend(row);
      if (!fits(page)) { before.append(row); break; }
    }
  }
  pages.forEach((sheet, index) => { sheet.querySelector(".counter").textContent = `Page ${index + 1} of ${pages.length}`; });
  return pages;
}
