/**
 * Finds product photos that no longer exist on the brands' own sites:
 * `npm run photos:check`, about two minutes, after `npm run data:build`.
 * The build leaves out everything listed in Products/dead-photos.json.
 */
import { readFileSync, readdirSync, writeFileSync } from "node:fs";

const ROOT = new URL("../Products/", import.meta.url);
const LIST = new URL("dead-photos.json", ROOT);
const known = JSON.parse(readFileSync(LIST, "utf8"));
const urls = new Set(known);
for (const brand of readdirSync(new URL("normalized/", ROOT), { withFileTypes: true }).filter((entry) => entry.isDirectory())) {
  const dir = new URL(`normalized/${brand.name}/`, ROOT);
  for (const file of readdirSync(dir).filter((name) => name.endsWith(".json") && !name.endsWith(".lite.json"))) {
    for (const { images } of JSON.parse(readFileSync(new URL(file, dir), "utf8"))) {
      for (const url of [images.primary, ...(images.gallery ?? [])]) if (url?.startsWith("http")) urls.add(url);
    }
  }
}

const queue = [...urls];
const dead = [];
let unsure = 0;
await Promise.all(Array.from({ length: 16 }, async () => {
  while (queue.length) {
    const url = queue.pop();
    const ask = (method) => fetch(url, { method, signal: AbortSignal.timeout(20000) }).catch(() => null);
    let response = await ask("HEAD");
    // Only "not here" twice counts. Anything else keeps what was known.
    if (response && [404, 410].includes(response.status)) {
      response = await ask("GET");
      await response?.body?.cancel();
    }
    if (response && [404, 410].includes(response.status)) dead.push(url);
    else if (!response?.ok) { unsure += 1; if (known.includes(url)) dead.push(url); }
  }
}));
writeFileSync(LIST, `${JSON.stringify(dead.sort(), null, 1)}\n`);
console.log(`${urls.size} photos checked, ${dead.length} gone, ${unsure} could not be checked`);
