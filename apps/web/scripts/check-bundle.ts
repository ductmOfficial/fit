/**
 * Fails the build when the JavaScript grows past its budget, measured gzipped:
 *
 *   node scripts/check-bundle.ts
 *
 * "First load" is what index.html loads before the first page can render: the entry script and
 * every module it preloads. "Largest chunk" is any single JavaScript file. The PGlite WebAssembly
 * and data files are not counted: they are a fixed cost of the database, not of our code.
 */
import { readdir, readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { gzipSync } from "node:zlib";

const BUDGET = { firstLoad: 210_000, largestChunk: 120_000 } as const;

const dist = (path: string) => fileURLToPath(new URL(`../dist/${path}`, import.meta.url));

async function gzipped(path: string): Promise<number> {
  return gzipSync(await readFile(dist(path)), { level: 9 }).length;
}

const kb = (bytes: number) => `${(bytes / 1000).toFixed(1)} kB`;

const html = await readFile(dist("index.html"), "utf8");
const firstLoadFiles = [...html.matchAll(/(?:src|href)="\/(assets\/[^"]+\.js)"/g)].map(
  ([, path]) => path ?? "",
);
const chunks = (await readdir(dist("assets"))).filter((name) => name.endsWith(".js"));

const sizes = new Map<string, number>();
for (const name of chunks) sizes.set(`assets/${name}`, await gzipped(`assets/${name}`));

const firstLoad = firstLoadFiles.reduce((sum, path) => sum + (sizes.get(path) ?? 0), 0);
const [largestName, largest] = [...sizes].reduce((a, b) => (b[1] > a[1] ? b : a));

const failures: string[] = [];
console.log(`First load: ${kb(firstLoad)} gzip (budget ${kb(BUDGET.firstLoad)})`);
if (firstLoad > BUDGET.firstLoad) failures.push("first load");
console.log(
  `Largest chunk: ${largestName} ${kb(largest)} gzip (budget ${kb(BUDGET.largestChunk)})`,
);
if (largest > BUDGET.largestChunk) failures.push("largest chunk");

if (failures.length > 0) {
  console.error(`Over budget: ${failures.join(", ")}.`);
  process.exit(1);
}
