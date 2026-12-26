// Run with: node --test src/lib/search.test.js
import assert from "node:assert/strict";
import { attributeValues } from "./attributes.js";
import { filterByQuery, search } from "./search.js";

const item = (id, brand, title, category, subcategory, variants = [], tags = []) => ({ id, brand, title, category, subcategory, variants, tags });
const products = [
  item("bollard", "Wipro", "Fantasy Bollard LED", "Lighting", "Street & Outdoor Lights"),
  item("street", "Wipro", "Dot Streetlight", "Lighting", "Street & Outdoor Lights"),
  item("fan", "Havells", "Elio Ceiling Fan", "Fans", "Ceiling Fans", [{ sku: "FHC-1467", options: { Size: "1200 MM", Color: "White" } }]),
  item("fan48", "Breezalit", "Rolex 48″ BLDC", "Fans", "Ceiling Fans"),
  item("stand", "Orient", "Wind Pro Pedestal Fan", "Fans", "Pedestal Fans"),
  item("bulb", "Crompton", "9W B22 Led Bulb", "Lighting", "LED Bulbs & Lamps"),
  item("bulb90", "Crompton", "90W Led Bulb", "Lighting", "LED Bulbs & Lamps"),
  item("tube", "Philips", "Slimline Tube Light", "Lighting", "Battens"),
  item("geyser", "Crompton", "Arno Neo Water Heater", "Water Geysers", "Storage Water Heaters", [{ sku: "ASWH", options: { Capacity: "15-L" } }]),
  item("crystal", "Voltex Exclusive", "Crystal-style chandelier VX-CH-0051", "Chandeliers", "Crystal-Style Chandeliers", [{ sku: "VX-CH-0051" }]),
  item("kuhl", "Kuhl", "Kühl ARCTIS A1", "Fans", "Ceiling Fans"),
];
const find = (query) => search(products, query).items.map((p) => p.id);

// Whole words, not letters inside other words.
assert.deepEqual(new Set(find("fan")), new Set(["fan", "fan48", "stand", "kuhl"]));
assert.deepEqual(find("9w bulb"), ["bulb"]);
// Spelling, plurals, accents, joined words.
assert.deepEqual(find("havels celing fans"), ["fan"]);
assert.deepEqual(find("kuhl"), ["kuhl"]);
for (const query of ["street light", "streetlight", "street lights"]) assert.equal(find(query)[0], "street", query);
// The same size written any way.
for (const query of ["1200mm fan", "1200 mm fan", "48 inch fan", "1200 fan", '48" fan']) assert.deepEqual(new Set(find(query)), new Set(["fan", "fan48"]), query);
for (const query of ["15 litre geyser", "geyser 15", "15l water heater", "15 ltr geyser"]) assert.deepEqual(find(query), ["geyser"], query);
for (const query of ["9 watt bulb", "9 w bulb", "bulb 9"]) assert.deepEqual(find(query), ["bulb"], query);
// What people call things.
assert.deepEqual(find("jhumar"), ["crystal"]);
assert.deepEqual(find("tubelight"), ["tube"]);
assert.deepEqual(find("stand fan"), ["stand"]);
// Codes, however they're typed.
for (const query of ["VX-CH-0051", "vxch0051", "vx ch 0051"]) assert.deepEqual(find(query), ["crystal"], query);
assert.deepEqual(find("fhc1467"), ["fan"]);
// While still typing, and nonsense.
assert.deepEqual(find("chand"), ["crystal"]);
assert.deepEqual(find("xyzzy"), []);
assert.deepEqual(find("  "), []);

// Nothing has every word: say so, and show the nearest.
const near = search(products, "red havells ceiling fan");
assert.equal(near.closest, true);
assert.equal(near.items[0].id, "fan");
assert.deepEqual(filterByQuery(products, "red havells ceiling fan"), []);
assert.equal(filterByQuery(products, ""), products);

// Filters read a rating from the name when the brand gave no field for it.
assert.ok(attributeValues(products.find((p) => p.id === "bulb"), "Wattage").has("9W"));
assert.ok(attributeValues(products.find((p) => p.id === "fan48"), "Size").has("1200MM"));
