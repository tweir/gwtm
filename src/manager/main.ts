import { configsEqual, loadCollapsed, loadConfig, onConfigChanged, saveCollapsed, saveConfig } from '../shared/config';
import { debounce, icon, plural, toast } from '../shared/dom';
import { closeMenu } from '../shared/menu';
import { siteKey } from '../shared/site';
import { closeTabs, focusTab, isManagerUrl, queryAllTabs, restoreTabs } from '../shared/tabs';
import { buildTree, countUniqueTabs, partitionForBulkClose } from '../shared/tree';
import type { CategoryNode, Config, TabInfo } from '../shared/types';
import { openAddToCategoryMenu } from './add-to-category';
import { catKey, ensureActions, renderTree, siteNodeKey } from './tree-view';

const $ = <T extends HTMLElement>(id: string): T => document.getElementById(id) as T;

const treeEl = $('tree');
const emptyEl = $('empty');
const summaryEl = $('summary');
const filterEl = $<HTMLInputElement>('filter');

let tabs: TabInfo[] = [];
let config: Config;
/** Collapsed node keys, persisted per device. */
let collapsed = new Set<string>();
/** Collapsed node keys while a filter is active (everything starts expanded, nothing is persisted). */
let filterCollapsed = new Set<string>();
let filter = '';
let tree: CategoryNode[] = [];
/** Row position to focus after the next render (used after a close removes the focused row). */
let pendingFocusIndex: number | undefined;
/** Tabs being closed or just reported as removed; tabs.query can still return them for a moment. */
const closing = new Set<number>();
const CLOSING_GRACE_MS = 2000;
/** From this many tabs a close takes long enough to need a progress message. */
const SLOW_CLOSE_COUNT = 25;

const activeCollapsed = (): Set<string> => (filter ? filterCollapsed : collapsed);
const rows = (): HTMLElement[] => [...treeEl.querySelectorAll<HTMLElement>('.row')];

// --- Rendering -------------------------------------------------------------

function render(): void {
  const started = performance.now();
  tree = buildTree(tabs, config, { filter });

  const focusedKey = (document.activeElement as HTMLElement | null)?.closest<HTMLElement>('.row')?.dataset.key;
  const updated = renderTree(treeEl, tree, { collapsed: activeCollapsed(), protectPinned: config.settings.protectPinned });

  const shown = countUniqueTabs(tree);
  summaryEl.textContent = filter ? `${shown} of ${plural(tabs.length, 'tab')}` : plural(tabs.length, 'tab');
  emptyEl.hidden = tree.length > 0;
  emptyEl.textContent = filter ? `No open tabs match “${filter}”.` : 'No other tabs are open.';

  // Keep keyboard focus on the same row, or after a close on the row that took its place.
  if (pendingFocusIndex !== undefined) {
    const all = rows();
    all[Math.min(pendingFocusIndex, all.length - 1)]?.focus({ preventScroll: true });
    pendingFocusIndex = undefined;
  } else if (focusedKey && !document.activeElement?.closest('.row')) {
    treeEl.querySelector<HTMLElement>(`.row[data-key="${CSS.escape(focusedKey)}"]`)?.focus({ preventScroll: true });
  }

  // Only the latest timing is kept; scripts/stress.mjs reads it.
  performance.clearMeasures('gwtm:render');
  performance.measure('gwtm:render', { start: started, end: performance.now(), detail: { updated, tabs: tabs.length } });
}

async function refreshTabs(): Promise<void> {
  tabs = (await queryAllTabs()).filter((t) => !isManagerUrl(t.url) && !closing.has(t.id));
  render();
}

// Reading every tab is slow with thousands open, so bursts of events are coalesced.
const scheduleRefresh = debounce(() => void refreshTabs(), 100, 1000);

const persistCollapsed = debounce(() => {
  // Drop keys for nodes that no longer exist so the stored set cannot grow forever.
  const valid = new Set<string>(config.categories.map((c) => catKey(c.id)));
  for (const cat of buildTree(tabs, config)) {
    valid.add(catKey(cat.id));
    for (const site of cat.sites) valid.add(siteNodeKey(cat.id, site.key));
  }
  collapsed = new Set([...collapsed].filter((k) => valid.has(k)));
  void saveCollapsed(collapsed);
}, 400);

function setCollapsed(key: string, value: boolean): void {
  const set = activeCollapsed();
  if (value === set.has(key)) return;
  if (value) set.add(key);
  else set.delete(key);
  if (!filter) persistCollapsed();
  render();
}

// --- Lookups from DOM rows back to the model -------------------------------

function tabsUnderRow(row: HTMLElement): TabInfo[] {
  const cat = tree.find((c) => c.id === row.dataset.cat);
  if (!cat) return [];
  switch (row.dataset.kind) {
    case 'cat':
      return cat.sites.flatMap((s) => s.tabs);
    case 'site':
      return cat.sites.find((s) => s.key === row.dataset.site)?.tabs ?? [];
    default: {
      const id = Number(row.dataset.tab);
      const tab = tabs.find((t) => t.id === id);
      return tab ? [tab] : [];
    }
  }
}

function rowLabel(row: HTMLElement): string {
  if (row.dataset.kind === 'site') return row.dataset.site ?? '';
  return tree.find((c) => c.id === row.dataset.cat)?.name ?? '';
}

// --- Actions ---------------------------------------------------------------

async function closeRow(row: HTMLElement): Promise<void> {
  const scoped = tabsUnderRow(row);
  const bulk = row.dataset.kind !== 'tab';
  const { close, kept } = bulk ? partitionForBulkClose(scoped, config.settings.protectPinned) : { close: scoped, kept: [] };
  if (close.length === 0) {
    if (kept.length > 0) {
      toast(`Nothing closed: ${kept.length === 1 ? 'the tab' : `all ${kept.length} tabs`} in ${rowLabel(row)} ${kept.length === 1 ? 'is' : 'are'} pinned.`, { duration: 5000 });
    }
    return;
  }
  if (row.contains(document.activeElement)) pendingFocusIndex = rows().indexOf(row);

  // The browser needs several seconds to close hundreds of tabs, so the tree
  // drops them at once and a toast says the close is under way.
  for (const t of close) closing.add(t.id);
  tabs = tabs.filter((t) => !closing.has(t.id));
  render();
  if (close.length >= SLOW_CLOSE_COUNT) toast(`Closing ${plural(close.length, 'tab')}…`, { duration: 120_000 });

  const snapshot = await closeTabs(close);
  // Anything that could not be closed shows up again on the next refresh.
  setTimeout(() => {
    for (const t of close) closing.delete(t.id);
    scheduleRefresh();
  }, CLOSING_GRACE_MS);
  if (snapshot.length === 0) {
    if (close.length >= SLOW_CLOSE_COUNT) toast('Those tabs were already closed.', { duration: 4000 });
    return;
  }
  const keptNote = kept.length > 0 ? ` · ${plural(kept.length, 'pinned tab')} kept` : '';
  toast(`Closed ${plural(snapshot.length, 'tab')}${keptNote}`, {
    actionLabel: 'Undo',
    onAction: async () => {
      const restored = await restoreTabs(snapshot);
      toast(restored === snapshot.length ? `Restored ${plural(restored, 'tab')}` : `Restored ${restored} of ${plural(snapshot.length, 'tab')}`, { duration: 4000 });
    },
  });
}

async function activateRow(row: HTMLElement): Promise<void> {
  const [tab] = tabsUnderRow(row);
  if (!tab) return;
  try {
    await focusTab(tab);
  } catch {
    toast('That tab is no longer open.', { duration: 4000 });
    scheduleRefresh();
  }
}

function addRowToCategory(row: HTMLElement, anchor: HTMLElement): void {
  const site = row.dataset.kind === 'site' ? row.dataset.site : siteKey(tabsUnderRow(row)[0]?.url ?? '');
  if (!site) return;
  openAddToCategoryMenu(anchor, site, config, ({ config: next, message }) => {
    const previous = config;
    void applyConfig(next);
    toast(message, { actionLabel: 'Undo', onAction: () => applyConfig(previous) });
  });
}

async function applyConfig(next: Config): Promise<void> {
  config = next;
  render();
  await saveConfig(next);
}

function toggleRow(row: HTMLElement): void {
  const key = row.dataset.key;
  if (key) setCollapsed(key, !activeCollapsed().has(key));
}

// --- Tree events (delegated) -----------------------------------------------

treeEl.addEventListener('click', (e) => {
  const target = e.target as HTMLElement;
  const row = target.closest<HTMLElement>('.row');
  if (!row) return;
  const button = target.closest<HTMLButtonElement>('button[data-action]');
  if (button) {
    if (button.dataset.action === 'close') void closeRow(row);
    else addRowToCategory(row, button);
    return;
  }
  if (row.dataset.kind !== 'tab') toggleRow(row);
});

// Action buttons are created when a row is first pointed at or focused.
const prepareRow = (e: Event): void => {
  const row = (e.target as HTMLElement).closest<HTMLElement>('.row');
  if (row) ensureActions(row, tabsUnderRow(row), config.settings.protectPinned);
};
treeEl.addEventListener('pointerover', prepareRow);
treeEl.addEventListener('focusin', prepareRow);

treeEl.addEventListener('dblclick', (e) => {
  const target = e.target as HTMLElement;
  if (target.closest('button')) return;
  const row = target.closest<HTMLElement>('.row[data-kind="tab"]');
  if (row) void activateRow(row);
});

treeEl.addEventListener('keydown', (e) => {
  const row = e.target as HTMLElement;
  if (!row.classList.contains('row') || e.ctrlKey || e.metaKey || e.altKey) return;
  const isTab = row.dataset.kind === 'tab';
  const expanded = row.getAttribute('aria-expanded') === 'true';
  const all = rows();
  const i = all.indexOf(row);
  const level = Number(row.getAttribute('aria-level'));

  switch (e.key) {
    case 'Enter':
      if (isTab) void activateRow(row);
      else toggleRow(row);
      break;
    case ' ':
      if (!isTab) toggleRow(row);
      break;
    case 'Delete':
      void closeRow(row);
      break;
    case 'c': {
      const add = row.querySelector<HTMLElement>('button[data-action="add"]');
      if (!add) return;
      addRowToCategory(row, add);
      break;
    }
    case 'ArrowDown':
      all[i + 1]?.focus();
      break;
    case 'ArrowUp':
      all[i - 1]?.focus();
      break;
    case 'Home':
      all[0]?.focus();
      break;
    case 'End':
      all.at(-1)?.focus();
      break;
    case 'ArrowRight':
      if (isTab) return;
      if (expanded) all[i + 1]?.focus();
      else toggleRow(row);
      break;
    case 'ArrowLeft':
      if (!isTab && expanded) toggleRow(row);
      else {
        all
          .slice(0, i)
          .reverse()
          .find((r) => Number(r.getAttribute('aria-level')) < level)
          ?.focus();
      }
      break;
    default:
      return;
  }
  e.preventDefault();
});

// --- Toolbar ---------------------------------------------------------------

$('search-icon').append(icon('search'));

filterEl.addEventListener('input', () => {
  filter = filterEl.value.trim();
  filterCollapsed = new Set();
  render();
});

document.addEventListener('keydown', (e) => {
  const typing = e.target instanceof HTMLInputElement;
  if (e.key === '/' && !typing && !e.ctrlKey && !e.metaKey && !e.altKey) {
    e.preventDefault();
    filterEl.focus();
    filterEl.select();
  } else if (e.key === 'Escape' && e.target === filterEl && filterEl.value) {
    e.preventDefault();
    filterEl.value = '';
    filterEl.dispatchEvent(new Event('input'));
  }
});

$('expand-all').addEventListener('click', () => {
  activeCollapsed().clear();
  if (!filter) persistCollapsed();
  render();
});

$('collapse-all').addEventListener('click', () => {
  const set = activeCollapsed();
  for (const cat of tree) set.add(catKey(cat.id));
  if (!filter) persistCollapsed();
  render();
});

$('open-settings').addEventListener('click', () => void chrome.runtime.openOptionsPage());

// --- Reveal a category requested by the popup (#cat=<id>) ------------------

function revealFromHash(): void {
  const id = new URLSearchParams(location.hash.slice(1)).get('cat');
  if (!id) return;
  if (filter) {
    filterEl.value = '';
    filter = '';
  }
  collapsed.delete(catKey(id));
  render();
  const el = [...treeEl.querySelectorAll<HTMLElement>('.cat')].find((c) => c.dataset.cat === id);
  if (!el) return;
  el.scrollIntoView({ block: 'start', behavior: 'smooth' });
  el.classList.remove('flash');
  void el.offsetWidth;
  el.classList.add('flash');
  el.querySelector<HTMLElement>('.row')?.focus({ preventScroll: true });
}

// --- Startup ---------------------------------------------------------------

async function init(): Promise<void> {
  [config, collapsed] = await Promise.all([loadConfig(), loadCollapsed()]);
  await refreshTabs();

  chrome.tabs.onCreated.addListener(scheduleRefresh);
  chrome.tabs.onUpdated.addListener(scheduleRefresh);
  chrome.tabs.onMoved.addListener(scheduleRefresh);
  chrome.tabs.onReplaced.addListener(scheduleRefresh);
  chrome.tabs.onAttached.addListener(scheduleRefresh);
  chrome.tabs.onDetached.addListener(scheduleRefresh);
  chrome.tabs.onRemoved.addListener((tabId) => {
    closing.add(tabId);
    setTimeout(() => closing.delete(tabId), CLOSING_GRACE_MS);
    scheduleRefresh();
  });

  onConfigChanged(
    debounce(async () => {
      const stored = await loadConfig();
      if (configsEqual(stored, config)) return;
      config = stored;
      closeMenu();
      render();
    }, 150),
  );

  window.addEventListener('hashchange', revealFromHash);
  revealFromHash();
}

void init();
