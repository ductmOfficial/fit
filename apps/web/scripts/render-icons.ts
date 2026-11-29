/**
 * Renders the PWA icons in public/ from the SVG sources in icons/, with Playwright's Chromium:
 *
 *   node scripts/render-icons.ts
 *
 * Each PNG keeps only the chunks needed to draw it (no text, time or EXIF metadata).
 */
import { readFile, writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";

import { chromium } from "@playwright/test";

const root = (path: string) => fileURLToPath(new URL(`../${path}`, import.meta.url));

const ICONS = [
  { source: "icons/app-icon.svg", out: "public/icon-192.png", size: 192 },
  { source: "icons/app-icon.svg", out: "public/icon-512.png", size: 512 },
  { source: "icons/app-icon-full-bleed.svg", out: "public/icon-maskable-512.png", size: 512 },
  { source: "icons/app-icon-full-bleed.svg", out: "public/apple-touch-icon.png", size: 180 },
] as const;

const KEEP = new Set(["IHDR", "PLTE", "tRNS", "IDAT", "IEND", "sRGB", "gAMA"]);

/** Drops every PNG chunk not in KEEP. */
function stripPng(png: Buffer): Buffer {
  const parts = [png.subarray(0, 8)];
  let at = 8;
  while (at < png.length) {
    const length = png.readUInt32BE(at);
    const type = png.toString("latin1", at + 4, at + 8);
    const end = at + 12 + length;
    if (KEEP.has(type)) parts.push(png.subarray(at, end));
    at = end;
  }
  return Buffer.concat(parts);
}

const browser = await chromium.launch(
  process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : {},
);
for (const icon of ICONS) {
  const svg = await readFile(root(icon.source), "utf8");
  // A fresh page at the icon's size: a reused, resized page can keep the old layout.
  const page = await browser.newPage({
    viewport: { width: icon.size, height: icon.size },
    deviceScaleFactor: 1,
  });
  const px = `${String(icon.size)}px`;
  await page.setContent(
    `<style>html,body{margin:0;overflow:hidden;background:transparent}svg{display:block;width:${px};height:${px}}</style>${svg}`,
  );
  const png = await page.screenshot({ omitBackground: true, type: "png" });
  await writeFile(root(icon.out), stripPng(png));
  await page.close();
  console.log(`${icon.out} (${px})`);
}
await browser.close();
