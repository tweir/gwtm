import { exportConfig, validateConfig, type ValidationResult } from '../shared/config';
import { h, plural } from '../shared/dom';
import type { Category, Config } from '../shared/types';

/** Downloads the configuration as a JSON file. */
export function downloadConfig(config: Config): void {
  const url = URL.createObjectURL(new Blob([exportConfig(config)], { type: 'application/json' }));
  const link = h('a', { attrs: { href: url, download: `gw-tab-manager-${new Date().toISOString().slice(0, 10)}.json` } });
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export async function readConfigFile(file: File): Promise<ValidationResult> {
  let raw: unknown;
  try {
    raw = JSON.parse(await file.text());
  } catch {
    return { errors: ['The file is not valid JSON.'], warnings: [] };
  }
  return validateConfig(raw);
}

export interface ImportDiff {
  added: string[];
  removed: string[];
  changed: string[];
  unchanged: number;
}

const sameRules = (a: Category, b: Category): boolean =>
  a.color === b.color && a.patterns.length === b.patterns.length && a.patterns.every((p, i) => p === b.patterns[i]);

/** Compares configurations by category name (ids are not stable across exports from other devices). */
export function diffConfigs(current: Config, incoming: Config): ImportDiff {
  const byName = new Map(current.categories.map((c) => [c.name, c]));
  const incomingNames = new Set(incoming.categories.map((c) => c.name));
  const diff: ImportDiff = { added: [], removed: [], changed: [], unchanged: 0 };
  for (const c of incoming.categories) {
    const old = byName.get(c.name);
    if (!old) diff.added.push(c.name);
    else if (sameRules(old, c)) diff.unchanged++;
    else diff.changed.push(c.name);
  }
  for (const c of current.categories) if (!incomingNames.has(c.name)) diff.removed.push(c.name);
  return diff;
}

const patternTotal = (config: Config): number => config.categories.reduce((n, c) => n + c.patterns.length, 0);

const describe = (config: Config): string => {
  const n = config.categories.length;
  return `${n} ${n === 1 ? 'category' : 'categories'} (${plural(patternTotal(config), 'pattern')})`;
};

function list(title: string, names: string[]): HTMLElement[] {
  if (names.length === 0) return [];
  return [h('p', { class: 'warn-title', text: title }), h('ul', {}, ...names.map((n) => h('li', { text: n })))];
}

/** Fills the import dialog; returns whether the import can go ahead. */
export function renderImportPreview(body: HTMLElement, fileName: string, current: Config, result: ValidationResult): boolean {
  if (!result.config) {
    body.replaceChildren(
      h('p', { class: 'problem', text: `${fileName} cannot be imported:` }),
      h('ul', {}, ...result.errors.map((e) => h('li', { class: 'problem', text: e }))),
    );
    return false;
  }
  const diff = diffConfigs(current, result.config);
  body.replaceChildren(
    h('p', { text: `${fileName} will replace your current ${describe(current)} with ${describe(result.config)}.` }),
    ...list('Added', diff.added),
    ...list('Changed', diff.changed),
    ...list('Removed', diff.removed),
    ...(diff.unchanged > 0 ? [h('p', { class: 'sub', text: `${diff.unchanged} unchanged.` })] : []),
    ...list('Warnings', result.warnings),
  );
  return true;
}
