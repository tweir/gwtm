import { configsEqual, getStorageArea, loadConfig, newId, nextColor, onConfigChanged, saveConfig, type StorageAreaName } from '../shared/config';
import { debounce, plural, toast } from '../shared/dom';
import { closeMenu } from '../shared/menu';
import { isManagerUrl, openManager, queryAllTabs } from '../shared/tabs';
import type { Category, Config, TabInfo } from '../shared/types';
import { categoryCard, markPatternValidity, openColorMenu, patternCountFor, tabCountFor } from './category-editor';
import { downloadConfig, readConfigFile, renderImportPreview } from './import-export';
import { renderTester, testPattern } from './pattern-tester';

const $ = <T extends HTMLElement>(id: string): T => document.getElementById(id) as T;

const listEl = $('categories');
const testerBody = $('tester-body');
const protectPinnedEl = $<HTMLInputElement>('protect-pinned');
const storageNote = $('storage-note');
const importFile = $<HTMLInputElement>('import-file');
const importDialog = $<HTMLDialogElement>('import-dialog');

let config: Config;
let tabs: TabInfo[] = [];
/** The pattern input whose result the tester panel is showing. */
let testedInput: HTMLInputElement | undefined;

// --- Rendering -------------------------------------------------------------

interface FocusRequest {
  cat: string;
  selector: string;
}

function render(focus?: FocusRequest): void {
  closeMenu();
  const last = config.categories.length - 1;
  listEl.replaceChildren(...config.categories.map((c, i) => categoryCard(c, { first: i === 0, last: i === last }, tabs)));
  protectPinnedEl.checked = config.settings.protectPinned;
  if (focus) {
    const el = cardFor(focus.cat)?.querySelector<HTMLElement>(focus.selector);
    if (el && !(el as HTMLButtonElement).disabled) el.focus();
    else cardFor(focus.cat)?.querySelector<HTMLElement>('.cat-name')?.focus();
  }
}

/** Updates match counts and validity markers in place, without disturbing focus or typing. */
function refreshCounts(): void {
  for (const card of listEl.querySelectorAll<HTMLElement>('.card')) {
    const category = config.categories.find((c) => c.id === card.dataset.cat);
    if (!category) continue;
    card.querySelector('.cat-count')!.textContent = plural(tabCountFor(category, tabs), 'tab');
    for (const row of card.querySelectorAll<HTMLElement>('.pattern[data-index]')) {
      const pattern = category.patterns[Number(row.dataset.index)];
      if (pattern === undefined) continue;
      row.querySelector('.pattern-count')!.textContent = String(patternCountFor(pattern, tabs));
    }
  }
}

function showStorageArea(area: StorageAreaName): void {
  storageNote.textContent =
    area === 'sync'
      ? 'Categories are saved to your browser profile and sync to other devices where you are signed in.'
      : 'This configuration is too large for browser sync, so it is saved on this device only.';
}

function updateTester(input: HTMLInputElement): void {
  testedInput = input;
  renderTester(testerBody, input.value, testPattern(input.value, tabs));
}

// --- State changes ---------------------------------------------------------

const cardFor = (id: string): HTMLElement | undefined =>
  [...listEl.querySelectorAll<HTMLElement>('.card')].find((c) => c.dataset.cat === id);

/** Applies a new configuration. `rerender: false` is for text edits, where the DOM already shows the new value. */
async function commit(next: Config, options: { rerender?: boolean; focus?: FocusRequest } = {}): Promise<void> {
  config = next;
  if (options.rerender === false) refreshCounts();
  else render(options.focus);
  showStorageArea(await saveConfig(next));
}

/** Returns a copy of the config and the copy's category with the given id. */
function draft(catId: string): { next: Config; cat: Category } | undefined {
  const next = structuredClone(config);
  const cat = next.categories.find((c) => c.id === catId);
  return cat ? { next, cat } : undefined;
}

function undoable(message: string, previous: Config): void {
  toast(message, { actionLabel: 'Undo', onAction: () => commit(previous) });
}

function addPattern(card: HTMLElement): void {
  const input = card.querySelector<HTMLInputElement>('.new-pattern')!;
  const value = input.value.trim();
  const d = draft(card.dataset.cat!);
  if (!value || !d) return;
  if (d.cat.patterns.includes(value)) {
    toast(`${d.cat.name} already has that pattern.`, { duration: 4000 });
    return;
  }
  d.cat.patterns.push(value);
  void commit(d.next, { focus: { cat: d.cat.id, selector: '.new-pattern' } });
}

function move(catId: string, delta: number, focusSelector?: string): void {
  const next = structuredClone(config);
  const from = next.categories.findIndex((c) => c.id === catId);
  const to = from + delta;
  if (from < 0 || to < 0 || to >= next.categories.length) return;
  const [item] = next.categories.splice(from, 1);
  next.categories.splice(to, 0, item!);
  void commit(next, { focus: focusSelector ? { cat: catId, selector: focusSelector } : undefined });
}

// --- Category list events (delegated) --------------------------------------

listEl.addEventListener('click', (e) => {
  const button = (e.target as HTMLElement).closest<HTMLButtonElement>('button[data-action]');
  const card = button?.closest<HTMLElement>('.card');
  if (!button || !card) return;
  const catId = card.dataset.cat!;

  switch (button.dataset.action) {
    case 'add-pattern':
      addPattern(card);
      break;
    case 'remove-pattern': {
      const d = draft(catId);
      const index = Number(button.closest<HTMLElement>('.pattern')?.dataset.index);
      if (!d || Number.isNaN(index)) return;
      const previous = config;
      d.cat.patterns.splice(index, 1);
      void commit(d.next);
      undoable(`Removed a pattern from ${d.cat.name}`, previous);
      break;
    }
    case 'up':
      move(catId, -1, '[data-action="up"]');
      break;
    case 'down':
      move(catId, 1, '[data-action="down"]');
      break;
    case 'delete': {
      const previous = config;
      const removed = config.categories.find((c) => c.id === catId);
      void commit({ ...config, categories: config.categories.filter((c) => c.id !== catId) });
      undoable(`Deleted ${removed?.name ?? 'category'}`, previous);
      break;
    }
    case 'color': {
      const current = config.categories.find((c) => c.id === catId)?.color ?? '';
      openColorMenu(button, current, (color) => {
        const d = draft(catId);
        if (!d) return;
        d.cat.color = color;
        void commit(d.next, { focus: { cat: catId, selector: '[data-action="color"]' } });
      });
      break;
    }
  }
});

// `change` fires when an edited field loses focus or Enter is pressed.
listEl.addEventListener('change', (e) => {
  const input = e.target as HTMLInputElement;
  const card = input.closest<HTMLElement>('.card');
  const d = card && draft(card.dataset.cat!);
  if (!card || !d) return;

  if (input.classList.contains('cat-name')) {
    const name = input.value.trim();
    if (!name) {
      input.value = d.cat.name;
      return;
    }
    d.cat.name = name;
    input.value = name;
    void commit(d.next, { rerender: false });
  } else if (input.classList.contains('pattern-input') && !input.classList.contains('new-pattern')) {
    const row = input.closest<HTMLElement>('.pattern')!;
    const index = Number(row.dataset.index);
    const value = input.value.trim();
    if (value === d.cat.patterns[index]) return;
    if (!value) {
      // Clearing a pattern removes it.
      const previous = config;
      d.cat.patterns.splice(index, 1);
      void commit(d.next);
      undoable(`Removed a pattern from ${d.cat.name}`, previous);
      return;
    }
    d.cat.patterns[index] = value;
    input.value = value;
    markPatternValidity(row, value);
    void commit(d.next, { rerender: false });
  }
});

listEl.addEventListener('input', (e) => {
  const input = e.target as HTMLInputElement;
  if (!input.classList.contains('pattern-input')) return;
  updateTester(input);
  const row = input.closest<HTMLElement>('.pattern[data-index]');
  if (row) {
    row.querySelector('.pattern-count')!.textContent = String(patternCountFor(input.value, tabs));
    markPatternValidity(row, input.value);
  }
});

listEl.addEventListener('focusin', (e) => {
  const input = e.target as HTMLInputElement;
  if (input.classList?.contains('pattern-input')) updateTester(input);
});

listEl.addEventListener('keydown', (e) => {
  const input = e.target as HTMLInputElement;
  if (e.key !== 'Enter' || !(input instanceof HTMLInputElement)) return;
  if (input.classList.contains('new-pattern')) {
    e.preventDefault();
    addPattern(input.closest<HTMLElement>('.card')!);
  } else {
    input.blur(); // commits through `change`
  }
});

// --- Drag to reorder -------------------------------------------------------

let draggedId: string | undefined;

function clearDropMarks(): void {
  for (const c of listEl.querySelectorAll('.drop-before, .drop-after')) c.classList.remove('drop-before', 'drop-after');
}

listEl.addEventListener('dragstart', (e) => {
  const card = (e.target as HTMLElement).closest?.<HTMLElement>('.grip')?.closest<HTMLElement>('.card');
  if (!card || !e.dataTransfer) return;
  draggedId = card.dataset.cat;
  e.dataTransfer.effectAllowed = 'move';
  e.dataTransfer.setData('text/plain', card.querySelector<HTMLInputElement>('.cat-name')?.value ?? '');
  e.dataTransfer.setDragImage(card, 16, 20);
  requestAnimationFrame(() => card.classList.add('dragging'));
});

listEl.addEventListener('dragover', (e) => {
  if (!draggedId) return;
  const card = (e.target as HTMLElement).closest<HTMLElement>('.card');
  clearDropMarks();
  if (!card) return;
  e.preventDefault();
  if (card.dataset.cat === draggedId) return;
  const box = card.getBoundingClientRect();
  card.classList.add(e.clientY < box.top + box.height / 2 ? 'drop-before' : 'drop-after');
});

listEl.addEventListener('drop', (e) => {
  const card = (e.target as HTMLElement).closest<HTMLElement>('.card');
  if (!draggedId || !card) return;
  e.preventDefault();
  const before = card.classList.contains('drop-before');
  const targetId = card.dataset.cat;
  if (targetId === draggedId) return;
  const next = structuredClone(config);
  const from = next.categories.findIndex((c) => c.id === draggedId);
  const [item] = next.categories.splice(from, 1);
  const target = next.categories.findIndex((c) => c.id === targetId);
  if (!item || target < 0) return;
  next.categories.splice(before ? target : target + 1, 0, item);
  void commit(next);
});

listEl.addEventListener('dragend', () => {
  draggedId = undefined;
  clearDropMarks();
  for (const c of listEl.querySelectorAll('.dragging')) c.classList.remove('dragging');
});

// --- Other controls --------------------------------------------------------

$<HTMLFormElement>('add-category').addEventListener('submit', (e) => {
  e.preventDefault();
  const input = $<HTMLInputElement>('new-category-name');
  const name = input.value.trim();
  if (!name) return;
  input.value = '';
  const category: Category = { id: newId(), name, color: nextColor(config.categories), patterns: [] };
  void commit({ ...config, categories: [...config.categories, category] }, { focus: { cat: category.id, selector: '.new-pattern' } });
  cardFor(category.id)?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
});

protectPinnedEl.addEventListener('change', () => {
  void commit({ ...config, settings: { ...config.settings, protectPinned: protectPinnedEl.checked } }, { rerender: false });
});

$('open-manager').addEventListener('click', () => void openManager());
$('export').addEventListener('click', () => downloadConfig(config));
$('import').addEventListener('click', () => importFile.click());

importFile.addEventListener('change', async () => {
  const file = importFile.files?.[0];
  importFile.value = '';
  if (!file) return;
  const result = await readConfigFile(file);
  const ok = renderImportPreview($('import-preview'), file.name, config, result);
  $<HTMLButtonElement>('import-confirm').hidden = !ok;
  importDialog.returnValue = 'cancel';
  importDialog.showModal();
  importDialog.addEventListener(
    'close',
    () => {
      if (importDialog.returnValue !== 'confirm' || !result.config) return;
      const previous = config;
      const n = result.config.categories.length;
      void commit(result.config);
      undoable(`Imported ${n} ${n === 1 ? 'category' : 'categories'}`, previous);
    },
    { once: true },
  );
});

// --- Startup ---------------------------------------------------------------

async function refreshTabs(): Promise<void> {
  tabs = (await queryAllTabs()).filter((t) => !isManagerUrl(t.url) && t.url !== location.href);
  refreshCounts();
  if (testedInput?.isConnected) updateTester(testedInput);
}

async function init(): Promise<void> {
  [config, tabs] = await Promise.all([loadConfig(), queryAllTabs()]);
  tabs = tabs.filter((t) => !isManagerUrl(t.url) && t.url !== location.href);
  render();
  showStorageArea(await getStorageArea());

  const scheduleRefresh = debounce(() => void refreshTabs(), 200, 2000);
  chrome.tabs.onCreated.addListener(scheduleRefresh);
  chrome.tabs.onUpdated.addListener(scheduleRefresh);
  chrome.tabs.onRemoved.addListener(scheduleRefresh);
  chrome.tabs.onReplaced.addListener(scheduleRefresh);

  onConfigChanged(
    debounce(async () => {
      const stored = await loadConfig();
      if (configsEqual(stored, config)) return;
      config = stored;
      render();
      showStorageArea(await getStorageArea());
    }, 150),
  );
}

void init();
