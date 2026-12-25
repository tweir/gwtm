// End-to-end smoke test: loads the built extension (dist/) into Chromium and
// drives the real pages against real tabs served from a local HTTP server.
// Run `npm run build` first.
import { chromium, expect, test, type BrowserContext, type Locator, type Page, type Worker } from '@playwright/test';
import { mkdtempSync, rmSync } from 'node:fs';
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

// The built extension. E2E_EXTENSION_DIR points the suite at another copy, e.g. the unzipped store package.
const DIST = process.env.E2E_EXTENSION_DIR ? resolve(process.env.E2E_EXTENSION_DIR) : fileURLToPath(new URL('../dist', import.meta.url));

let server: Server;
let port: number;
let profileDir: string;
let context: BrowserContext;
let worker: Worker;
let extensionId: string;
let manager: Page;

const site = (name: string) => `${name}.localhost:${port}`;
const ext = (page: string) => `chrome-extension://${extensionId}/${page}`;

const tabCount = () => worker.evaluate(async () => (await chrome.tabs.query({})).length);
const openUrls = () => worker.evaluate(async () => (await chrome.tabs.query({})).map((t) => t.url ?? ''));

const category = (page: Page, name: string): Locator =>
  page.locator('.cat', { has: page.locator('.cat-row .name', { hasText: new RegExp(`^${name}$`) }) });

const categoryNames = (page: Page) => page.locator('.cat-row .name').allTextContents();

test.describe.configure({ mode: 'serial' });

test.beforeAll(async () => {
  server = createServer((req, res) => {
    if (req.url === '/favicon.ico') return void res.writeHead(204).end();
    res.writeHead(200, { 'content-type': 'text/html' });
    res.end(`<!doctype html><title>${req.headers.host?.split('.')[0]} ${req.url}</title><h1>${req.url}</h1>`);
  });
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  port = (server.address() as AddressInfo).port;

  profileDir = mkdtempSync(join(tmpdir(), 'gwtm-e2e-'));
  context = await chromium.launchPersistentContext(profileDir, {
    // Playwright's bundled Chromium by default; E2E_CHANNEL=msedge tries the installed Edge.
    channel: process.env.E2E_CHANNEL ?? 'chromium',
    args: [`--disable-extensions-except=${DIST}`, `--load-extension=${DIST}`, '--host-resolver-rules=MAP *.localhost 127.0.0.1'],
  });
  worker = context.serviceWorkers()[0] ?? (await context.waitForEvent('serviceworker'));
  extensionId = new URL(worker.url()).host;

  for (const url of [`${site('alpha')}/one`, `${site('alpha')}/two`, `${site('beta')}/x`, `${site('gamma')}/y`]) {
    const page = await context.newPage();
    await page.goto(`http://${url}`);
  }
});

test.afterAll(async () => {
  await context?.close();
  server?.close();
  if (profileDir) rmSync(profileDir, { recursive: true, force: true, maxRetries: 5 });
});

test('badge shows the number of open tabs', async () => {
  await expect.poll(() => worker.evaluate(() => chrome.action.getBadgeText({}))).toBe(String(await tabCount()));
  const extra = await context.newPage();
  await expect.poll(() => worker.evaluate(() => chrome.action.getBadgeText({}))).toBe(String(await tabCount()));
  await extra.close();
  await expect.poll(async () => (await worker.evaluate(() => chrome.action.getBadgeText({}))) === String(await tabCount())).toBe(true);
});

test('settings: add categories and patterns, with a live pattern tester', async () => {
  const options = await context.newPage();
  await options.goto(ext('options.html'));
  await expect(options.locator('.card')).toHaveCount(4); // starter categories

  // New category "Alpha" matching the alpha site.
  await options.fill('#new-category-name', 'Alpha');
  await options.keyboard.press('Enter');
  const alpha = options.locator('.card').last();
  await expect(alpha.locator('.cat-name')).toHaveValue('Alpha');
  await expect(alpha.locator('.new-pattern')).toBeFocused();

  // Typing a broken regex is reported, a good one lists matching tabs.
  await alpha.locator('.new-pattern').fill('alpha\\.(localhost');
  await expect(options.locator('#tester-body .verdict')).toHaveText('Not a valid regular expression');
  await alpha.locator('.new-pattern').fill('alpha\\.localhost');
  await expect(options.locator('#tester-body .verdict')).toHaveText('Matches 2 open tabs');
  await expect(options.locator('#tester-body li')).toHaveCount(2);
  await options.keyboard.press('Enter');
  await expect(alpha.locator('.pattern[data-index]')).toHaveCount(1);
  await expect(alpha.locator('.cat-count')).toHaveText('2 tabs');

  // Second category overlapping the first: /one (alpha) and /x (beta).
  await options.fill('#new-category-name', 'Mixed');
  await options.keyboard.press('Enter');
  const mixed = options.locator('.card').last();
  await mixed.locator('.new-pattern').fill(`localhost:${port}/(one|x)$`);
  await mixed.getByRole('button', { name: 'Add', exact: true }).click();
  await expect(mixed.locator('.cat-count')).toHaveText('2 tabs');

  // Reorder with the keyboard-accessible buttons: Mixed moves above Alpha.
  await mixed.getByRole('button', { name: 'Move up' }).click();
  await expect(options.locator('.card .cat-name').nth(4)).toHaveValue('Mixed');
  await expect(options.locator('.card .cat-name').nth(5)).toHaveValue('Alpha');
  await options.locator('.card').nth(4).getByRole('button', { name: 'Move down' }).click();
  await expect(options.locator('.card .cat-name').nth(5)).toHaveValue('Mixed');

  // Saved to storage (one key per category).
  await expect
    .poll(() => worker.evaluate(async () => Object.keys(await chrome.storage.sync.get(null)).filter((k) => k.startsWith('cat:')).length))
    .toBe(6);
  await options.close();
});

test('manager: Category > Site > Tab tree, tabs under every matching category', async () => {
  manager = await context.newPage();
  await manager.goto(ext('manager.html'));

  // Starter categories have no matching tabs and are hidden; Uncategorized is last.
  await expect.poll(() => categoryNames(manager)).toEqual(['Alpha', 'Mixed', 'Uncategorized']);

  const alpha = category(manager, 'Alpha');
  await expect(alpha.locator('.site-row .name')).toHaveText([site('alpha')]);
  await expect(alpha.locator('.tab-row .name')).toHaveText(['alpha /one', 'alpha /two']);

  const mixed = category(manager, 'Mixed');
  await expect(mixed.locator('.site-row .name')).toHaveText([site('alpha'), site('beta')]);
  await expect(mixed.locator('.tab-row .name')).toHaveText(['alpha /one', 'beta /x']);

  const other = category(manager, 'Uncategorized');
  await expect(other.locator('.site-row .name')).toContainText([site('gamma')]);
  // The manager does not list itself.
  await expect(manager.locator('.tab-row', { hasText: 'Tab Manager' })).toHaveCount(0);
});

test('manager: collapse and expand a node', async () => {
  const alpha = category(manager, 'Alpha');
  await alpha.locator('.site-row').click();
  await expect(alpha.locator('.tab-row')).toHaveCount(0);
  await expect(alpha.locator('.site-row')).toHaveAttribute('aria-expanded', 'false');
  await alpha.locator('.site-row').click();
  await expect(alpha.locator('.tab-row')).toHaveCount(2);
});

test('manager: double-click focuses the existing tab without opening a new one', async () => {
  const before = await tabCount();
  await category(manager, 'Mixed').locator('.tab-row', { hasText: 'beta /x' }).dblclick();
  await expect
    .poll(() => worker.evaluate(async () => (await chrome.tabs.query({ active: true, lastFocusedWindow: true }))[0]?.url))
    .toBe(`http://${site('beta')}/x`);
  expect(await tabCount()).toBe(before);
  await manager.bringToFront();
});

test('manager: closing a site closes its tabs everywhere, and Undo restores them', async () => {
  const before = await tabCount();
  const siteRow = category(manager, 'Alpha').locator('.site-row');
  await siteRow.hover();
  await siteRow.getByRole('button', { name: /^Close 2 tabs in alpha/ }).click();

  await expect(manager.locator('#toast')).toContainText('Closed 2 tabs');
  await expect.poll(tabCount).toBe(before - 2);
  // Alpha is now empty (hidden) and the shared tab is gone from Mixed too.
  await expect.poll(() => categoryNames(manager)).toEqual(['Mixed', 'Uncategorized']);
  await expect(category(manager, 'Mixed').locator('.tab-row .name')).toHaveText(['beta /x']);

  await manager.locator('#toast').getByRole('button', { name: 'Undo' }).click();
  await expect.poll(tabCount).toBe(before);
  await expect(category(manager, 'Alpha').locator('.tab-row')).toHaveCount(2);
  await expect(category(manager, 'Mixed').locator('.tab-row')).toHaveCount(2);
  expect((await openUrls()).filter((u) => u.includes(site('alpha'))).sort()).toEqual([`http://${site('alpha')}/one`, `http://${site('alpha')}/two`]);
});

test('manager: closing a single tab', async () => {
  const before = await tabCount();
  const row = category(manager, 'Alpha').locator('.tab-row', { hasText: 'alpha /two' });
  await row.hover();
  await row.getByRole('button', { name: 'Close tab' }).click();
  await expect.poll(tabCount).toBe(before - 1);
  await expect(category(manager, 'Alpha').locator('.tab-row .name')).toHaveText(['alpha /one']);
  await manager.locator('#toast').getByRole('button', { name: 'Undo' }).click();
  await expect(category(manager, 'Alpha').locator('.tab-row')).toHaveCount(2);
});

test('manager: closing a category skips pinned tabs', async () => {
  const before = await tabCount();
  await worker.evaluate(async (url) => {
    const [tab] = await chrome.tabs.query({ url });
    await chrome.tabs.update(tab!.id!, { pinned: true });
  }, `http://${site('alpha')}/one`);
  const mixed = category(manager, 'Mixed');
  await expect(mixed.locator('.tab-row', { hasText: 'alpha /one' }).locator('[title="Pinned"]')).toBeVisible();

  await mixed.locator('.cat-row').hover();
  await mixed.locator('.cat-row').getByRole('button', { name: 'Close 1 tab in Mixed (1 pinned tab kept)' }).click();
  await expect(manager.locator('#toast')).toContainText('Closed 1 tab · 1 pinned tab kept');
  await expect.poll(tabCount).toBe(before - 1);
  await expect(mixed.locator('.tab-row .name')).toHaveText(['alpha /one']);

  await manager.locator('#toast').getByRole('button', { name: 'Undo' }).click();
  await expect(mixed.locator('.tab-row')).toHaveCount(2);
});

test('manager: filter narrows the tree', async () => {
  await manager.keyboard.press('/');
  await expect(manager.locator('#filter')).toBeFocused();
  await manager.keyboard.type('gamma');
  await expect.poll(() => categoryNames(manager)).toEqual(['Uncategorized']);
  await expect(manager.locator('.tab-row .name')).toHaveText(['gamma /y']);
  await expect(manager.locator('#summary')).toContainText(/^1 of \d+ tabs$/);
  await manager.keyboard.press('Escape');
  await expect.poll(() => categoryNames(manager)).toEqual(['Alpha', 'Mixed', 'Uncategorized']);
});

test('manager: add a site to a category from the tree', async () => {
  const siteRow = category(manager, 'Uncategorized').locator(`.site-row[data-site="${site('gamma')}"]`);
  await siteRow.hover();
  await siteRow.getByRole('button', { name: `Add ${site('gamma')} to a category` }).click();
  await manager.locator('.menu').getByRole('menuitemcheckbox', { name: 'Alpha' }).click();

  await expect(manager.locator('#toast')).toContainText(`Added ${site('gamma')} to Alpha`);
  await expect(category(manager, 'Alpha').locator('.site-row .name')).toHaveText([site('alpha'), site('gamma')]);
  await expect(category(manager, 'Uncategorized').locator(`.site-row[data-site="${site('gamma')}"]`)).toHaveCount(0);

  // Undo puts the configuration back.
  await manager.locator('#toast').getByRole('button', { name: 'Undo' }).click();
  await expect(category(manager, 'Alpha').locator('.site-row .name')).toHaveText([site('alpha')]);
});

test('popup: per-category counts and a single manager tab', async () => {
  const popup = await context.newPage();
  await popup.goto(ext('popup.html'));
  await expect(popup.locator('#total')).toHaveText(`${await tabCount()} tabs open`);
  await expect(popup.locator('.cat-link[data-cat="dev"] .count')).toHaveText('0');
  await expect(popup.locator('.cat-link', { hasText: 'Alpha' }).locator('.count')).toHaveText('2');
  await expect(popup.locator('.cat-link', { hasText: 'Mixed' }).locator('.count')).toHaveText('2');

  // Clicking a category reuses the open manager tab instead of creating another.
  await manager.evaluate(() => document.getElementById('collapse-all')!.click());
  await expect(manager.locator('.tab-row')).toHaveCount(0);
  await Promise.all([popup.waitForEvent('close'), popup.locator('.cat-link', { hasText: 'Mixed' }).click()]);
  await expect(category(manager, 'Mixed').locator('.tab-row')).toHaveCount(2);
  expect((await openUrls()).filter((u) => u.startsWith(ext('manager.html')))).toHaveLength(1);
});
