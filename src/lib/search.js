// Product search. Pure, so it is tested without a browser:
// node --test src/lib/search.test.js
//
// A search word matches whole words, not letters inside them ("fan" is not
// "Fantasy"). Only when a word isn't in the catalogue does it stretch, first
// to words that start with it ("chand"), then to near misspellings ("havels").
import { normalizeUnits } from "./units.js";

const STOP = new Set(["with", "for", "the", "a", "an", "of", "and", "in", "to", "on", "price", "rate", "best", "buy"]);

// What people type -> the word the catalogue uses.
const SYNONYMS = {
  jhumar: ["chandelier"], jhoomar: ["chandelier"], jhumer: ["chandelier"], pankha: ["fan"], batti: ["light"],
  tube: ["batten"], stand: ["pedestal"], pedestal: ["stand"], hanging: ["pendant", "suspended"],
  ventilation: ["exhaust"], ventilator: ["exhaust"], colour: ["color"], gray: ["grey"], recessed: ["recess"], concealed: ["recess"],
  boiler: ["geyser"], lamp: ["bulb"], cfl: ["bulb"], voltx: ["voltex"], kuehl: ["kuhl"],
};

function stem(word) {
  if (word.length < 4 || /\d/.test(word)) return word;
  if (/(ch|sh|x|ss)es$/.test(word)) return word.slice(0, -2);
  return /[^siu]s$/.test(word) ? word.slice(0, -1) : word;
}

const tight = (text) => String(text).toLowerCase().replace(/[^a-z0-9]/g, "");

// "Streetlight" and "street light", "downlighter" and "down light" are the same
// two words. Daylight, highlight and moonlight are not kinds of light.
const COMPOUND = /^(?!day|high|moon)([a-z]{3,})light(?:er|ing)?s?$/;

export function words(text) {
  const plain = String(text ?? "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase()
    .replace(/\bwi[\s-]?fi\b/g, "wifi").replace(/\bt[\s-](\d)\b/g, "t$1");
  return normalizeUnits(plain).split(/[^a-z0-9.]+/).flatMap((raw) => {
    const word = raw.replace(/^\.+|\.+$/g, "");
    const compound = COMPOUND.exec(word);
    return compound ? [compound[1], "light"] : word ? [stem(word)] : [];
  });
}

const entries = new WeakMap();

// word -> weight for one product, heaviest field wins.
function entryFor(product) {
  const known = entries.get(product);
  if (known) return known;
  const weights = new Map();
  const add = (text, weight) => {
    for (const word of words(text)) if (!(weights.get(word) >= weight)) weights.set(word, weight);
  };
  const [name, ...marketing] = String(product.title ?? "").split("|");
  add(name, 8);
  add(marketing.join(" "), 3);
  add(product.brand, 9);
  add(product.subcategory, 10);
  add(product.category, 6);
  const codes = new Set();
  for (const variant of product.variants ?? []) {
    add(Object.values(variant.options ?? {}).join(" "), 4);
    if (variant.sku) {
      codes.add(tight(variant.sku));
      weights.set(tight(variant.sku), 9);
    }
  }
  add((product.tags ?? []).join(" "), 1);
  const entry = { weights, codes: [...codes], name: ` ${words(name).join(" ")} ` };
  entries.set(product, entry);
  return entry;
}

const vocabularies = new WeakMap();
function vocabularyOf(products) {
  const known = vocabularies.get(products);
  if (known?.size === products.length) return known.counts;
  const counts = new Map();
  for (const product of products) for (const word of entryFor(product).weights.keys()) counts.set(word, (counts.get(word) ?? 0) + 1);
  vocabularies.set(products, { size: products.length, counts });
  return counts;
}

// Edits between two words (a swapped pair counts once), or Infinity past `max`.
function distance(a, b, max) {
  if (Math.abs(a.length - b.length) > max) return Infinity;
  let before = [];
  let previous = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i += 1) {
    const row = [i];
    for (let j = 1; j <= b.length; j += 1) {
      row[j] = Math.min(previous[j] + 1, row[j - 1] + 1, previous[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) row[j] = Math.min(row[j], before[j - 2] + 1);
    }
    if (Math.min(...row) > max) return Infinity;
    [before, previous] = [previous, row];
  }
  return previous[b.length] <= max ? previous[b.length] : Infinity;
}

// Catalogue words a typed word can stand for -> how good the match is (0–1).
function expand(word, counts) {
  const out = new Map();
  if (counts.has(word)) out.set(word, 1);
  for (const other of SYNONYMS[word] ?? []) if (counts.has(other)) out.set(other, 0.9);
  // A bare number means that size or rating: "geyser 25" is 25 litres.
  if (/^\d+$/.test(word)) for (const other of counts.keys()) if (other.startsWith(word) && /^[a-z]+$/.test(other.slice(word.length))) out.set(other, 0.9);
  if (out.size) return out;
  if (word.length >= 2) for (const other of counts.keys()) if (other.startsWith(word)) out.set(other, 0.6);
  if (out.size || word.length < 4 || /\d/.test(word)) return out;
  // Keep only the nearest spelling, so a typo doesn't open the floodgates.
  let nearest = word.length >= 7 ? 2 : 1;
  for (const other of counts.keys()) {
    if (other[0] !== word[0] || /\d/.test(other)) continue;
    const edits = distance(word, other, nearest);
    if (edits > nearest) continue;
    if (edits < nearest) { nearest = edits; out.clear(); }
    out.set(other, 0.4);
  }
  return out;
}

// { items, closest }: products matching every word, best first. When nothing
// has them all, the products matching the most words, with `closest` set.
export function search(products, query, tieBreak = () => 0) {
  const typed = words(query).filter((word, _, all) => !STOP.has(word) || all.length === 1);
  if (!typed.length) return { items: [], closest: false };
  const counts = vocabularyOf(products);
  const wanted = typed.map((word) => expand(word, counts));
  const phrase = ` ${typed.join(" ")} `;
  const code = tight(query);
  const hits = [];
  products.forEach((product, order) => {
    const entry = entryFor(product);
    const byCode = code.length >= 4 && /\d/.test(code) && entry.codes.some((sku) => sku.startsWith(code));
    let matched = 0;
    let score = byCode ? 40 : 0;
    for (const options of wanted) {
      let best = 0;
      for (const [word, quality] of options) best = Math.max(best, (entry.weights.get(word) ?? 0) * quality);
      if (best) matched += 1;
      score += best;
    }
    if (typed.length > 1 && entry.name.includes(phrase)) score += 5;
    if (byCode) matched = typed.length;
    if (matched) hits.push({ product, matched, score, order });
  });
  const most = hits.reduce((max, hit) => Math.max(max, hit.matched), 0);
  const items = hits.filter((hit) => hit.matched === most)
    .sort((a, b) => b.score - a.score || tieBreak(a.product, b.product) || a.order - b.order)
    .map((hit) => hit.product);
  return { items, closest: most > 0 && most < typed.length };
}

// Strict version for "filter this list" boxes: every word must match.
export function filterByQuery(products, query) {
  if (!words(query).length) return products;
  const { items, closest } = search(products, query);
  return closest ? [] : items;
}
