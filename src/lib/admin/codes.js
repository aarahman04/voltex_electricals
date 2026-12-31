// Codes nobody should have to type: an item code made from the name, and the
// HSN code for what the name says it is.

// The same name gives the same number on every device, with nothing to store.
export function itemCode(name) {
  const text = name.toLowerCase().trim().replace(/\s+/g, " ");
  if (!text) return "";
  let hash = 0x811c9dc5;
  for (const char of text) hash = Math.imul(hash ^ char.codePointAt(0), 0x01000193) >>> 0;
  return `VE-${String(hash % 1e7).padStart(7, "0")}`;
}

// First match wins, so "wall fan" is found before "fan" and "surface box"
// before "light". Wires, lugs, glands, plates, pipes and tape use the codes on
// the shop's own bills; the rest are from the customs tariff.
export const HSN = [
  ["85389000", "Cable glands, surface boxes", /\bglands?\b|\b(surface|modular|switch|fan|metal) box(es)?\b/],
  ["85369090", "Lugs, connectors", /\blugs?\b|\bconnectors?\b|\bthimbles?\b/],
  ["85469090", "Insulation tape", /\btapes?\b/],
  ["39174000", "PVC pipes, bends, junction boxes", /\bconduits?\b|\bpvc\b.*\b(pipe|bend|box|elbow|tee|coupler)\b|\bpipes?\b|\bjunction box(es)?\b/],
  ["85362040", "RCCB, earth leakage breakers", /\b(rccb|elcb|rcbo)s?\b/],
  ["85362030", "MCB", /\bmcbs?\b/],
  ["85381090", "Switch plates", /\bplates?\b/],
  ["85366910", "Sockets, plugs", /\bsockets?\b|(?<!\bwall )\bplugs?\b(?![ -]?in\b)/],
  ["85365090", "Switches", /\bswitch(es)?\b/],
  ["85446090", "Wires, cables", /\bwires?\b|\bcables?\b/],
  ["84145120", "Ceiling fans", /\bceiling fans?\b/],
  ["84145110", "Table fans", /\btable fans?\b/],
  ["84145130", "Pedestal fans", /\b(pedestal|farrata) fans?\b/],
  ["84145150", "Wall fans", /\bwall fans?\b/],
  ["841451", "Other fans", /\bfans?\b(?! (regulator|hook|rod|capacitor))|\bair circulators?\b/],
  ["85161000", "Geysers, water heaters", /\bgeysers?\b|\bwater heaters?\b/],
  ["85395200", "LED bulbs", /\bbulbs?\b/],
  ["9405", "Lights, chandeliers", /\blights?\b|\blighting\b|\bchandeliers?\b|\b(down|spot|flood|street|back)lights?\b|\bdownlighters?\b|\bbattens?\b|\bpanel led\b|\bled\b|\blamps?\b|\blanterns?\b/],
];
export const hsnFor = (text) => HSN.find(([, , pattern]) => pattern.test(text.toLowerCase()))?.[0] ?? "";

export const UNITS = [["NOS", "Numbers"], ["MTR", "Metres"], ["ROL", "Rolls"], ["BOX", "Boxes"], ["PAC", "Packets"], ["SET", "Sets"], ["PAIR", "Pairs"], ["KG", "Kilograms"], ["FT", "Feet"], ["DOZ", "Dozens"]];
