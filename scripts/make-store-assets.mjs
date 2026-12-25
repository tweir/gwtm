// Generates the images for the Microsoft Edge Add-ons listing into store/:
//
//   logo-300.png                 extension logo (300 x 300)
//   tile-440x280.png             small promotional tile
//   tile-1400x560.png            large promotional tile
//   screenshot-1..5-*.png        1280 x 800, taken from the real extension
//
//   npm run build
//   npm run store-assets
//
// The screenshots use an invented set of tabs on reserved `.example` domains.
// Every page is answered locally through request interception, so nothing is
// fetched from the network and no real site or brand appears in the images.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { launchWithExtension, setConfig } from './lib/harness.mjs';
import { encodePng, renderIcon } from './lib/icon.mjs';

const OUT = fileURLToPath(new URL('../store/', import.meta.url));
const SHOT = { width: 1280, height: 800 };
const NAME = 'GW Tab Manager';
const TAGLINE = 'Every open tab, organized.';

// --- Demo content ----------------------------------------------------------

const SITES = {
  'tracker.brightworks.example': { color: '#2563eb', letter: 'B' },
  'wiki.brightworks.example': { color: '#0d9488', letter: 'W' },
  'mail.brightworks.example': { color: '#dc2626', letter: 'M' },
  'code.forgehub.example': { color: '#64748b', letter: 'F' },
  'devdocs.example': { color: '#7c3aed', letter: 'D' },
  'news.dailyledger.example': { color: '#b45309', letter: 'L' },
  'longreads.example': { color: '#0f766e', letter: 'R' },
  'shop.pinecone.example': { color: '#16a34a', letter: 'P' },
  'video.streamly.example': { color: '#e11d48', letter: 'S' },
  'weather.example': { color: '#0284c7', letter: 'W' },
  'maps.example': { color: '#65a30d', letter: 'M' },
  'recipes.example': { color: '#ea580c', letter: 'R' },
};

/** [url, title] in the order the tabs are opened. */
const TABS = [
  ['https://tracker.brightworks.example/board/sprint-42', 'Sprint 42 board - Brightworks Tracker'],
  ['https://tracker.brightworks.example/issues/BW-1287', 'BW-1287 Checkout fails on retry - Brightworks Tracker'],
  ['https://tracker.brightworks.example/issues/BW-1301', 'BW-1301 Update onboarding copy - Brightworks Tracker'],
  ['https://wiki.brightworks.example/release-checklist', 'Release checklist - Brightworks Wiki'],
  ['https://wiki.brightworks.example/on-call', 'On-call handbook - Brightworks Wiki'],
  ['https://mail.brightworks.example/inbox', 'Inbox (14) - Brightworks Mail'],
  ['https://code.forgehub.example/tab-tools/pull/482', 'Faster tree rendering - Pull request #482 - ForgeHub'],
  ['https://code.forgehub.example/tab-tools/issues', 'Issues - tab-tools - ForgeHub'],
  ['https://code.forgehub.example/tab-tools/actions', 'Nightly build - tab-tools - ForgeHub'],
  ['https://devdocs.example/javascript/regexp', 'Regular expressions - DevDocs'],
  ['https://devdocs.example/javascript/array/flatmap', 'Array.prototype.flatMap() - DevDocs'],
  ['https://news.dailyledger.example/technology/browser-habits', 'How many tabs is too many? - The Daily Ledger'],
  ['https://news.dailyledger.example/science/night-sky', 'What to see in the night sky this month - The Daily Ledger'],
  ['https://longreads.example/the-quiet-office', 'The Quiet Office - Longreads'],
  ['https://shop.pinecone.example/trail-running-shoes', 'Trail running shoes - Pinecone Outfitters'],
  ['https://shop.pinecone.example/basket', 'Your basket (2) - Pinecone Outfitters'],
  ['https://video.streamly.example/watch/lofi-focus-mix', 'Lo-fi focus mix - Streamly'],
  ['https://weather.example/forecast/10-day', '10-day forecast - Weather'],
  ['https://maps.example/directions/airport', 'Directions to the airport - Maps'],
  ['https://recipes.example/weeknight-ramen', 'Weeknight ramen - Recipes'],
];

const CATEGORIES = [
  { id: 'work', name: 'Work', color: '#2563eb', patterns: ['^https://[a-z]+\\.brightworks\\.example/'] },
  { id: 'dev', name: 'Dev', color: '#9333ea', patterns: ['^https://code\\.forgehub\\.example/', '^https://devdocs\\.example/', '/issues/'] },
  { id: 'reading', name: 'Reading', color: '#ca8a04', patterns: ['^https://news\\.', 'longreads\\.example'] },
  { id: 'shopping', name: 'Shopping', color: '#16a34a', patterns: ['^https://shop\\.'] },
  { id: 'media', name: 'Media', color: '#dc2626', patterns: ['^https://video\\.'] },
];

const titles = new Map(TABS);
const escapeHtml = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;');

function faviconFor(host) {
  const { color, letter } = SITES[host];
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32"><rect width="32" height="32" rx="7" fill="${color}"/><text x="16" y="23" font-family="Segoe UI,Arial,sans-serif" font-size="20" font-weight="700" text-anchor="middle" fill="#fff">${letter}</text></svg>`;
  return `data:image/svg+xml,${encodeURIComponent(svg)}`;
}

function pageFor(url) {
  const { host } = new URL(url);
  const title = titles.get(url) ?? host;
  return `<!doctype html><meta charset="utf-8"><title>${escapeHtml(title)}</title><link rel="icon" href="${faviconFor(host)}"><body style="font:16px system-ui;margin:48px"><h1>${escapeHtml(title)}</h1>`;
}

// --- Helpers ---------------------------------------------------------------

function pngSize(file) {
  const header = readFileSync(file);
  return { width: header.readUInt32BE(16), height: header.readUInt32BE(20) };
}

function expectSize(name, width, height) {
  const actual = pngSize(join(OUT, name));
  if (actual.width !== width || actual.height !== height) {
    throw new Error(`${name} is ${actual.width}x${actual.height}, expected ${width}x${height}`);
  }
  console.log(`wrote store/${name} (${width}x${height})`);
}

const settle = (page, ms = 250) => page.waitForTimeout(ms);
const dataUrl = (file) => `data:image/png;base64,${readFileSync(file).toString('base64')}`;

// --- Logo ------------------------------------------------------------------

mkdirSync(OUT, { recursive: true });
writeFileSync(join(OUT, 'logo-300.png'), encodePng(300, renderIcon(300)));
expectSize('logo-300.png', 300, 300);

// --- Screenshots -----------------------------------------------------------

const browser = await launchWithExtension({ viewport: SHOT, colorScheme: 'light' });
const { context, worker } = browser;
await context.route(/^https:\/\/[^/]+\.example\//, (route) =>
  route.fulfill({ contentType: 'text/html; charset=utf-8', body: pageFor(route.request().url()) }),
);
await setConfig(worker, CATEGORIES);

const blank = context.pages();
for (const [url] of TABS) {
  const page = await context.newPage();
  await page.goto(url);
}
// Drop the empty tab the browser starts with, so only the demo tabs are listed.
for (const page of blank) await page.close();
// A pinned tab, a muted one and a few sleeping ones, to show the indicators.
await worker.evaluate(async () => {
  const tabs = await chrome.tabs.query({});
  const byPath = (part) => tabs.find((t) => t.url.includes(part));
  await chrome.tabs.update(byPath('/board/sprint-42').id, { pinned: true });
  await chrome.tabs.update(byPath('lofi-focus-mix').id, { muted: true });
  for (const part of ['/on-call', '/night-sky', '/the-quiet-office', '/weeknight-ramen']) {
    await chrome.tabs.discard(byPath(part).id).catch(() => undefined);
  }
});

const manager = await context.newPage();
await manager.setViewportSize(SHOT);
await manager.goto(browser.url('manager.html'));
await manager.waitForSelector('.tab-row');
await settle(manager, 500);
const parkPointer = () => manager.mouse.move(40, 420); // in the margin, so no row looks hovered
await parkPointer();

// 1. The tree.
await manager.screenshot({ path: join(OUT, 'screenshot-1-tree.png') });
expectSize('screenshot-1-tree.png', SHOT.width, SHOT.height);

// 2. Adding a site to a category from the tree.
const weather = manager.locator('.site-row[data-site="weather.example"]');
await weather.scrollIntoViewIfNeeded();
await manager.evaluate(() => window.scrollBy(0, 260));
await weather.hover();
await weather.locator('button[data-action="add"]').click();
await settle(manager);
await manager.screenshot({ path: join(OUT, 'screenshot-2-add-to-category.png') });
expectSize('screenshot-2-add-to-category.png', SHOT.width, SHOT.height);
await manager.keyboard.press('Escape');

// 3. Closing a group, with Undo, while filtering.
await manager.evaluate(() => window.scrollTo(0, 0));
const shop = manager.locator('.site-row[data-site="shop.pinecone.example"]');
await shop.hover();
await shop.locator('button[data-action="close"]').click();
await manager.waitForSelector('#toast.show');
await manager.evaluate(() => window.scrollTo(0, 0));
await manager.fill('#filter', 'brightworks');
await parkPointer();
await settle(manager, 400);
await manager.screenshot({ path: join(OUT, 'screenshot-3-filter-and-undo.png') });
expectSize('screenshot-3-filter-and-undo.png', SHOT.width, SHOT.height);
await manager.locator('#toast').getByRole('button', { name: 'Undo' }).click();
await manager.fill('#filter', '');
await manager.locator('.site-row[data-site="shop.pinecone.example"]').waitFor();
// Clear the "Restored" toast and the focus ring before the last screenshot.
await manager.evaluate(() => {
  document.getElementById('toast')?.classList.remove('show');
  if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
});

// 4. Settings with the live pattern tester.
const options = await context.newPage();
await options.setViewportSize(SHOT);
await options.goto(browser.url('options.html'));
await options.waitForSelector('.card');
await options.locator('.card').nth(1).locator('.pattern-input').first().focus();
await settle(options, 400);
await options.screenshot({ path: join(OUT, 'screenshot-4-settings.png') });
expectSize('screenshot-4-settings.png', SHOT.width, SHOT.height);
await options.close();

// 5. Dark theme.
await manager.bringToFront();
await manager.emulateMedia({ colorScheme: 'dark' });
await manager.evaluate(() => window.scrollTo(0, 0));
await parkPointer();
await settle(manager, 400);
await manager.screenshot({ path: join(OUT, 'screenshot-5-dark.png') });
expectSize('screenshot-5-dark.png', SHOT.width, SHOT.height);

// --- Promotional tiles -----------------------------------------------------

const logo = dataUrl(join(OUT, 'logo-300.png'));
const shot = dataUrl(join(OUT, 'screenshot-1-tree.png'));
const tileStyle = `
  * { box-sizing: border-box; }
  body { margin: 0; overflow: hidden; font-family: 'Segoe UI Variable Display', 'Segoe UI', system-ui, sans-serif;
         color: #14181f; background: linear-gradient(135deg, #eef3ff 0%, #f7f8fb 55%, #e6edff 100%); }
  .name { font-weight: 700; letter-spacing: -0.02em; }
  .tagline { color: #4b5768; }`;

const smallTile = `<!doctype html><meta charset="utf-8"><style>${tileStyle}
  body { width: 440px; height: 280px; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 14px; }
  img { width: 92px; height: 92px; }
  .name { font-size: 34px; }
  .tagline { font-size: 17px; margin-top: -6px; }
</style><img src="${logo}" alt=""><div class="name">${NAME}</div><div class="tagline">${TAGLINE}</div>`;

const largeTile = `<!doctype html><meta charset="utf-8"><style>${tileStyle}
  body { width: 1400px; height: 560px; position: relative; }
  .text { position: absolute; left: 84px; top: 0; bottom: 0; width: 520px; display: flex; flex-direction: column; justify-content: center; gap: 18px; }
  .text img { width: 112px; height: 112px; }
  .name { font-size: 60px; line-height: 1.05; }
  .tagline { font-size: 28px; line-height: 1.3; }
  .preview { position: absolute; left: 650px; top: 64px; width: 900px; height: 620px; overflow: hidden; border-radius: 16px;
             border: 1px solid #d5dbe6; box-shadow: 0 30px 80px rgba(23, 43, 99, 0.22); }
  .preview img { width: 1060px; margin-left: -120px; display: block; }
</style><div class="text"><img src="${logo}" alt=""><div class="name">${NAME}</div>
<div class="tagline">${TAGLINE}<br>Group by category and site.<br>Close in bulk, with undo.</div></div>
<div class="preview"><img src="${shot}" alt=""></div>`;

const tile = await context.newPage();
for (const [name, width, height, html] of [
  ['tile-440x280.png', 440, 280, smallTile],
  ['tile-1400x560.png', 1400, 560, largeTile],
]) {
  await tile.setViewportSize({ width, height });
  await tile.setContent(html);
  await settle(tile);
  await tile.screenshot({ path: join(OUT, name) });
  expectSize(name, width, height);
}

await browser.close();
