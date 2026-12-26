// What a product is, in comparable terms. Each brand's data writes the same
// fact its own way: "9 Watt", "9W", or only in the title ("9W B22 Bulb");
// sweep as "Size", "Sweep Size", inches or millimetres. Search, the filters
// and the card summaries all read products through here.
import { normalizeUnits } from "./units.js";

// Filter key -> the option names brands use for it.
const OPTION_KEYS = {
  Size: ["Size", "Sweep Size"],
  Color: ["Color", "Colour", "Light Color"],
  Wattage: ["Wattage"],
  Capacity: ["Capacity", "Sizes", "Size"],
};

const TONE_ALIASES = {
  WARMWHITE: "WARMWHITE", NATURALWHITE: "NATURALWHITE", COOLWHITE: "COOLWHITE",
  COOLDAYLIGHT: "COOLWHITE", COOLDAYWHITE: "COOLWHITE", DAYLIGHT: "COOLWHITE", NEUTRALWHITE: "NATURALWHITE",
};

// "1200 MM", "1200mm" and "48 inch" are one value; so are "9W" and "9 Watt".
export function normalizeOption(value) {
  const id = normalizeUnits(String(value).toLowerCase()).replace(/\s+/g, "").toUpperCase();
  return TONE_ALIASES[id] ?? id;
}

const FROM_TITLE = {
  Wattage: { category: ["Lighting", "Chandeliers"], pattern: /(?<![\d.x])(\d+(?:\.\d+)?w)\b/g },
  Size: { category: ["Fans"], pattern: /(?<![\d.])(\d{3,4}mm)\b/g },
  Capacity: { category: ["Water Geysers"], pattern: /(?<![\d.])(\d+(?:\.\d+)?l)\b/g },
};

const cache = new WeakMap();

// Set of normalized values a product offers for a filter key.
export function attributeValues(product, key) {
  let known = cache.get(product);
  if (!known) cache.set(product, (known = {}));
  if (known[key]) return known[key];
  const values = new Set();
  for (const variant of product.variants ?? []) {
    for (const name of OPTION_KEYS[key] ?? [key]) {
      const value = variant.options?.[name];
      if (value && value !== "Default Title") values.add(normalizeOption(value));
    }
  }
  const title = FROM_TITLE[key];
  if (!values.size && title?.category.includes(product.category)) {
    for (const [, value] of normalizeUnits(product.title.toLowerCase()).matchAll(title.pattern)) values.add(value.toUpperCase());
  }
  return (known[key] = values);
}
