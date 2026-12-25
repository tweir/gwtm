// Measures how the extension's pages behave with a very large number of tabs.
//
//   npm run build
//   npm run stress            (1200 tabs)
//   npm run stress -- 3000
//
// Tabs are created through the extension's service worker and then discarded
// ("sleeping"), which is what most tabs are in a profile with over a thousand.
import { createServer } from 'node:http';
import { launchWithExtension, setConfig } from './lib/harness.mjs';

const TOTAL = Number(process.argv[2] ?? 1200);
const SITES = 40;
const BATCH = 40;
const BUDGET = { firstRender: 500, interaction: 100 };

const server = createServer((req, res) => {
  if (req.url === '/favicon.ico') return void res.writeHead(204).end();
  res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' });
  res.end(`<!doctype html><title>${req.headers.host?.split('.')[0]} - page ${req.url?.slice(3)} with a reasonably long title</title>`);
});
await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
const port = server.address().port;
const host = (i) => `site${String(i).padStart(2, '0')}.localhost:${port}`;

const browser = await launchWithExtension({ args: ['--host-resolver-rules=MAP *.localhost 127.0.0.1'] });
const { context, worker } = browser;

// Five categories; "Bulk" holds a quarter of all tabs, and overlaps "Even".
await setConfig(worker, [
  { id: 'bulk', name: 'Bulk', color: '#2563eb', patterns: ['site0\\d\\.localhost'] },
  { id: 'even', name: 'Even', color: '#0d9488', patterns: ['site\\d[02468]\\.localhost'] },
  { id: 'teens', name: 'Teens', color: '#ca8a04', patterns: ['site1\\d\\.localhost'] },
  { id: 'twenties', name: 'Twenties', color: '#dc2626', patterns: ['site2\\d\\.localhost'] },
  { id: 'deep', name: 'Deep pages', color: '#9333ea', patterns: ['/p/\\d{3,}$'] },
]);

process.stdout.write(`Creating ${TOTAL} tabs`);
for (let start = 0; start < TOTAL; start += BATCH) {
  const urls = [];
  for (let i = start; i < Math.min(start + BATCH, TOTAL); i++) urls.push(`http://${host(i % SITES)}/p/${i}`);
  await worker.evaluate(async (urls) => {
    const created = await Promise.all(urls.map((url) => chrome.tabs.create({ url, active: false })));
    const ids = new Set(created.map((t) => t.id));
    for (let tries = 0; tries < 200; tries++) {
      const loading = (await chrome.tabs.query({ status: 'loading' })).filter((t) => ids.has(t.id));
      if (loading.length === 0) break;
      await new Promise((r) => setTimeout(r, 50));
    }
    await Promise.all(created.map((t) => chrome.tabs.discard(t.id).catch(() => undefined)));
  }, urls);
  process.stdout.write('.');
}
const counts = await worker.evaluate(async () => {
  const tabs = await chrome.tabs.query({});
  return { total: tabs.length, discarded: tabs.filter((t) => t.discarded).length };
});
console.log(`\n${counts.total} tabs open, ${counts.discarded} sleeping\n`);

const results = [];
const record = (name, ms, budget) => {
  results.push({ name, ms, budget });
  console.log(`  ${String(Math.round(ms)).padStart(6)} ms  ${name}`);
};
const nextFrame = (page) => page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
const lastRender = (page) => page.evaluate(() => performance.getEntriesByName('gwtm:render').at(-1)?.duration ?? -1);

/** Runs `action` in the page and times it to the end of layout, and to the next painted frame. */
const timed = (page, action, arg) =>
  page.evaluate(
    async ({ source, arg }) => {
      const run = new Function(`return (${source})`)();
      const t0 = performance.now();
      run(arg);
      document.body.getBoundingClientRect(); // force style + layout
      const layout = performance.now() - t0;
      await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
      return { layout, frame: performance.now() - t0 };
    },
    { source: action.toString(), arg },
  );

// --- Manager ---------------------------------------------------------------
// Let the browser finish putting the new tabs to sleep before timing anything.
await new Promise((r) => setTimeout(r, Math.max(3000, TOTAL * 2)));

const manager = await context.newPage();
manager.on('pageerror', (e) => console.log('  [page error]', e.message));
manager.on('console', (m) => m.type() === 'error' && console.log('  [console error]', m.text()));
const loads = [];
let t0;
for (let i = 0; i < 3; i++) {
  t0 = Date.now();
  await manager.goto(browser.url('manager.html'));
  await manager.waitForSelector('.tab-row').catch(async (e) => {
    console.log('  [diagnostic]', await manager.evaluate(() => ({ summary: document.getElementById('summary')?.textContent, cats: document.querySelectorAll('.cat').length, rows: document.querySelectorAll('.row').length, empty: document.getElementById('empty')?.textContent, hidden: document.getElementById('empty')?.hidden })));
    console.log('  [diagnostic] tabs seen by worker:', await worker.evaluate(async () => (await chrome.tabs.query({})).length).catch((x) => x.message));
    throw e;
  });
  await nextFrame(manager);
  loads.push(Date.now() - t0);
}
record(`Manager: open page to first painted tree (median of ${loads.join(', ')})`, loads.sort((x, y) => x - y)[1], BUDGET.firstRender);
record('Manager: first render (script only)', await lastRender(manager), BUDGET.firstRender);
console.log(`DOM: ${await manager.evaluate(() => document.querySelectorAll('*').length)} elements, ${await manager.locator('.tab-row').count()} tab rows`);

const setFilter = (value) => {
  const input = document.getElementById('filter');
  input.value = value;
  input.dispatchEvent(new Event('input'));
};
let r = await timed(manager, setFilter, 'site07');
record('Manager: filter keystroke, narrowing', r.frame, BUDGET.interaction);
r = await timed(manager, setFilter, '');
record('Manager: filter cleared, full tree again', r.frame, BUDGET.interaction);

r = await timed(manager, () => document.querySelector('.site-row').click());
record('Manager: collapse a site', r.frame, BUDGET.interaction);
r = await timed(manager, () => document.querySelector('.site-row').click());
record('Manager: expand a site', r.frame, BUDGET.interaction);
r = await timed(manager, () => document.getElementById('collapse-all').click());
record('Manager: collapse all', r.frame, BUDGET.interaction);
r = await timed(manager, () => document.getElementById('expand-all').click());
record('Manager: expand all', r.frame, BUDGET.interaction);

// One tab changes elsewhere (pinning the first tab): debounce + re-render.
await manager.evaluate(() => performance.clearMeasures('gwtm:render'));
await worker.evaluate(async () => {
  const [tab] = await chrome.tabs.query({ url: '*://site05.localhost/*' });
  await chrome.tabs.update(tab.id, { pinned: true });
});
await manager.waitForFunction(() => performance.getEntriesByName('gwtm:render').some((e) => e.detail.updated));
record('Manager: re-render after one tab changes (script only)', await lastRender(manager), BUDGET.interaction);

// A tab event that changes nothing visible must be cheap: this is the common case.
await manager.evaluate(() => performance.clearMeasures('gwtm:render'));
const scratch = await context.newPage();
await scratch.close();
await manager.waitForFunction(() => performance.getEntriesByName('gwtm:render').length > 0);
await manager.waitForTimeout(400);
record('Manager: tab event with no visible change (script only)', await lastRender(manager), BUDGET.interaction);

// Close the biggest category. The tree must respond at once; the browser then
// takes a while to actually close the tabs, which is reported but not budgeted.
const bulk = manager.locator('.cat[data-cat="bulk"]');
const bulkSize = Number(await bulk.locator('.cat-row .count').textContent());
await bulk.locator('.cat-row').hover();
const closeTiming = await manager.evaluate(async () => {
  const t0 = performance.now();
  document.querySelector('.cat[data-cat="bulk"] .cat-row button[data-action="close"]').click();
  await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
  const left = document.querySelectorAll('.cat[data-cat="bulk"] .tab-row').length;
  const toast = document.getElementById('toast')?.textContent ?? '';
  return { frame: performance.now() - t0, left, toast };
});
record(`Manager: close ${bulkSize - 1} tabs, click to updated tree`, closeTiming.frame, BUDGET.interaction);
t0 = Date.now();
await manager.waitForFunction(() => document.getElementById('toast')?.textContent?.startsWith('Closed'), undefined, { timeout: 180_000 });
console.log(`  (tree showed ${closeTiming.left} tab left and "${closeTiming.toast}" at once; the browser finished closing ${Math.round((Date.now() - t0) / 100) / 10} s later)`);
await manager.close();

// --- Settings --------------------------------------------------------------
const options = await context.newPage();
t0 = Date.now();
await options.goto(browser.url('options.html'));
await options.waitForSelector('.card');
await nextFrame(options);
record('Settings: open page to first paint', Date.now() - t0, BUDGET.firstRender);
r = await timed(options, () => {
  const input = document.querySelector('.new-pattern');
  input.focus();
  input.value = 'site[12]\\d\\.localhost';
  input.dispatchEvent(new Event('input', { bubbles: true }));
});
record('Settings: pattern tester keystroke', r.frame, BUDGET.interaction);
await options.close();

// --- Popup -----------------------------------------------------------------
const popup = await context.newPage();
t0 = Date.now();
await popup.goto(browser.url('popup.html'));
await popup.waitForSelector('.cat-link');
await nextFrame(popup);
record('Popup: open to first paint', Date.now() - t0, BUDGET.firstRender);

await browser.close();
server.close();

console.log('');
let failed = 0;
for (const { name, ms, budget } of results) {
  const ok = ms <= budget;
  if (!ok) failed++;
  console.log(`${ok ? 'ok  ' : 'SLOW'} ${String(Math.round(ms)).padStart(6)} ms  (budget ${budget})  ${name}`);
}
console.log(failed ? `\n${failed} measurement(s) over budget` : '\nAll within budget');
process.exitCode = failed ? 1 : 0;
