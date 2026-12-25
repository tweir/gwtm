import { compilePattern } from './matcher';
import type { Category, Config, Settings } from './types';

/** Accent colours offered in the settings page; also used to auto-colour new categories. */
export const PALETTE = [
  '#2563eb',
  '#0d9488',
  '#16a34a',
  '#ca8a04',
  '#ea580c',
  '#dc2626',
  '#db2777',
  '#9333ea',
  '#4f46e5',
  '#64748b',
] as const;

export const DEFAULT_SETTINGS: Settings = { protectPinned: true };

/** Starter categories shown until the user saves a configuration of their own. */
export function defaultConfig(): Config {
  return {
    version: 1,
    categories: [
      {
        id: 'dev',
        name: 'Dev',
        color: PALETTE[0],
        patterns: [
          '^https?://(www\\.)?github\\.com/',
          '^https?://(www\\.)?stackoverflow\\.com/',
          '^https?://dev\\.azure\\.com/',
          '^https?://localhost(:\\d+)?/',
        ],
      },
      {
        id: 'docs',
        name: 'Docs',
        color: PALETTE[1],
        patterns: ['^https?://docs\\.', '^https?://learn\\.microsoft\\.com/', '^https?://developer\\.mozilla\\.org/'],
      },
      {
        id: 'social',
        name: 'Social',
        color: PALETTE[6],
        patterns: ['^https?://([a-z0-9-]+\\.)?(x|twitter|reddit|linkedin|facebook)\\.com/'],
      },
      {
        id: 'media',
        name: 'Media',
        color: PALETTE[5],
        patterns: ['^https?://([a-z0-9-]+\\.)?(youtube|netflix|spotify|twitch)\\.(com|tv)/'],
      },
    ],
    settings: { ...DEFAULT_SETTINGS },
  };
}

export function newId(): string {
  return crypto.randomUUID().replace(/-/g, '').slice(0, 12);
}

/** First palette colour not already used by a category (cycles when all are taken). */
export function nextColor(categories: readonly Category[]): string {
  const used = new Set(categories.map((c) => c.color.toLowerCase()));
  return PALETTE.find((c) => !used.has(c)) ?? PALETTE[categories.length % PALETTE.length]!;
}

export interface ValidationResult {
  /** Present when there are no errors. */
  config?: Config;
  /** Problems that prevent the data being used at all. */
  errors: string[];
  /** Problems that were repaired or tolerated (e.g. an invalid regex, kept but inactive). */
  warnings: string[];
}

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);

/**
 * Checks and normalises untrusted configuration data (an imported JSON file).
 * Missing ids/colours are filled in; structural problems are reported as errors.
 */
export function validateConfig(raw: unknown): ValidationResult {
  const errors: string[] = [];
  const warnings: string[] = [];
  if (!isRecord(raw)) return { errors: ['File does not contain a configuration object.'], warnings };
  if (raw.version !== undefined && raw.version !== 1) {
    return { errors: [`Unsupported configuration version: ${String(raw.version)}.`], warnings };
  }
  if (!Array.isArray(raw.categories)) return { errors: ['"categories" must be a list.'], warnings };

  const categories: Category[] = [];
  const ids = new Set<string>();
  raw.categories.forEach((item: unknown, i: number) => {
    const where = `Category ${i + 1}`;
    if (!isRecord(item)) return void errors.push(`${where} is not an object.`);
    const name = typeof item.name === 'string' ? item.name.trim() : '';
    if (!name) return void errors.push(`${where} has no name.`);
    if (!Array.isArray(item.patterns) || item.patterns.some((p) => typeof p !== 'string')) {
      return void errors.push(`"${name}": "patterns" must be a list of strings.`);
    }
    const patterns = [...new Set(item.patterns as string[])];
    for (const p of patterns) {
      const c = compilePattern(p);
      if (!c.ok) warnings.push(`"${name}": pattern ${JSON.stringify(p)} is not a valid regex (${c.error}).`);
    }
    let id = typeof item.id === 'string' && /^[\w-]{1,40}$/.test(item.id) ? item.id : newId();
    if (ids.has(id)) id = newId();
    ids.add(id);
    const color =
      typeof item.color === 'string' && /^#[0-9a-f]{6}$/i.test(item.color)
        ? item.color.toLowerCase()
        : nextColor(categories);
    categories.push({ id, name, color, patterns });
  });
  if (errors.length > 0) return { errors, warnings };

  const settings: Settings = { ...DEFAULT_SETTINGS };
  if (isRecord(raw.settings) && typeof raw.settings.protectPinned === 'boolean') {
    settings.protectPinned = raw.settings.protectPinned;
  }
  return { config: { version: 1, categories, settings }, errors, warnings };
}

/** The JSON written by Export and accepted by Import. */
export function exportConfig(config: Config): string {
  return JSON.stringify({ app: 'gw-tab-manager', ...config }, null, 2);
}

export function configsEqual(a: Config, b: Config): boolean {
  return JSON.stringify(a) === JSON.stringify(b);
}

// --- Storage ---------------------------------------------------------------
//
// Layout (same keys in either area):
//   meta      -> { version, order: string[], settings }
//   cat:<id>  -> Category
// One key per category keeps each item under storage.sync's 8 KB per-item cap.
// If a sync write is rejected (quota), the whole config is written to
// storage.local instead and `storageArea: 'local'` is recorded there.

const META = 'meta';
const CAT = 'cat:';
const AREA_FLAG = 'storageArea';
const COLLAPSED = 'collapsed';

export type StorageAreaName = 'sync' | 'local';

interface Meta {
  version: 1;
  order: string[];
  settings: Settings;
}

async function activeArea(): Promise<StorageAreaName> {
  const flag = await chrome.storage.local.get(AREA_FLAG);
  return flag[AREA_FLAG] === 'local' ? 'local' : 'sync';
}

export async function getStorageArea(): Promise<StorageAreaName> {
  return activeArea();
}

/** Loads the saved configuration, or the starter categories if nothing is saved yet. */
export async function loadConfig(): Promise<Config> {
  const area = await activeArea();
  const items = await chrome.storage[area].get(null);
  const meta = items[META] as Meta | undefined;
  if (!isRecord(meta) || !Array.isArray(meta.order)) return defaultConfig();
  const categories: Category[] = [];
  for (const id of meta.order) {
    const c = items[CAT + id] as Category | undefined;
    if (isRecord(c) && typeof c.name === 'string' && Array.isArray(c.patterns)) {
      categories.push({ id, name: c.name, color: String(c.color ?? PALETTE[0]), patterns: c.patterns.map(String) });
    }
  }
  return { version: 1, categories, settings: { ...DEFAULT_SETTINGS, ...(isRecord(meta.settings) ? meta.settings : {}) } };
}

async function writeTo(areaName: StorageAreaName, config: Config): Promise<void> {
  const area = chrome.storage[areaName];
  const items: Record<string, unknown> = {
    [META]: { version: 1, order: config.categories.map((c) => c.id), settings: config.settings } satisfies Meta,
  };
  for (const c of config.categories) items[CAT + c.id] = c;
  const existing = Object.keys(await area.get(null));
  await area.set(items);
  const stale = existing.filter((k) => k.startsWith(CAT) && !(k in items));
  if (stale.length > 0) await area.remove(stale);
}

/**
 * Saves the configuration, preferring synced storage. Returns the area that
 * was actually used so the UI can say when sync is not in effect.
 */
export async function saveConfig(config: Config): Promise<StorageAreaName> {
  try {
    await writeTo('sync', config);
    await chrome.storage.local.remove(AREA_FLAG);
    return 'sync';
  } catch (e) {
    console.warn('Sync storage rejected the configuration; storing on this device instead.', e);
    await writeTo('local', config);
    await chrome.storage.local.set({ [AREA_FLAG]: 'local' });
    return 'local';
  }
}

/** Calls `listener` whenever the stored configuration changes (from any page or device). */
export function onConfigChanged(listener: () => void): void {
  chrome.storage.onChanged.addListener((changes) => {
    if (Object.keys(changes).some((k) => k === META || k === AREA_FLAG || k.startsWith(CAT))) listener();
  });
}

/** Collapsed tree nodes are per-device UI state, so they live in storage.local. */
export async function loadCollapsed(): Promise<Set<string>> {
  const items = await chrome.storage.local.get(COLLAPSED);
  const list = items[COLLAPSED];
  return new Set(Array.isArray(list) ? (list as unknown[]).map(String) : []);
}

export async function saveCollapsed(collapsed: ReadonlySet<string>): Promise<void> {
  await chrome.storage.local.set({ [COLLAPSED]: [...collapsed] });
}
