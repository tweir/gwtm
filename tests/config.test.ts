import { describe, expect, it } from 'vitest';
import { PALETTE, configsEqual, defaultConfig, exportConfig, nextColor, validateConfig } from '../src/shared/config';
import { compilePattern } from '../src/shared/matcher';

describe('defaultConfig', () => {
  it('contains only valid patterns and unique ids', () => {
    const cfg = defaultConfig();
    const ids = cfg.categories.map((c) => c.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const c of cfg.categories) for (const p of c.patterns) expect(compilePattern(p).ok, p).toBe(true);
  });
});

describe('validateConfig', () => {
  it('round-trips an export', () => {
    const cfg = defaultConfig();
    const result = validateConfig(JSON.parse(exportConfig(cfg)));
    expect(result.errors).toEqual([]);
    expect(result.warnings).toEqual([]);
    expect(configsEqual(result.config!, cfg)).toBe(true);
  });

  it('rejects non-configuration data', () => {
    expect(validateConfig(null).errors).toHaveLength(1);
    expect(validateConfig([1, 2]).errors).toHaveLength(1);
    expect(validateConfig({ categories: 'nope' }).errors).toHaveLength(1);
    expect(validateConfig({ version: 2, categories: [] }).errors[0]).toMatch(/version/);
  });

  it('reports structural problems per category', () => {
    const result = validateConfig({
      categories: [{ name: '', patterns: [] }, { name: 'Ok', patterns: ['a'] }, { name: 'Bad', patterns: [1] }, 7],
    });
    expect(result.config).toBeUndefined();
    expect(result.errors).toHaveLength(3);
  });

  it('fills in missing ids, colours and settings', () => {
    const result = validateConfig({ categories: [{ name: ' News ', patterns: ['news'] }, { name: 'Shop', patterns: [] }] });
    const cfg = result.config!;
    expect(cfg.categories[0]!.name).toBe('News');
    expect(cfg.categories[0]!.id).toMatch(/^[\w-]+$/);
    expect(cfg.categories[0]!.id).not.toBe(cfg.categories[1]!.id);
    expect(cfg.categories[0]!.color).toBe(PALETTE[0]);
    expect(cfg.categories[1]!.color).toBe(PALETTE[1]);
    expect(cfg.settings.protectPinned).toBe(true);
  });

  it('replaces duplicate ids and drops duplicate patterns', () => {
    const cfg = validateConfig({
      categories: [
        { id: 'x', name: 'A', patterns: ['a', 'a', 'b'] },
        { id: 'x', name: 'B', patterns: [] },
      ],
    }).config!;
    expect(cfg.categories[0]!.id).toBe('x');
    expect(cfg.categories[1]!.id).not.toBe('x');
    expect(cfg.categories[0]!.patterns).toEqual(['a', 'b']);
  });

  it('keeps invalid regexes but warns about them', () => {
    const result = validateConfig({ categories: [{ name: 'A', patterns: ['(', 'ok'] }] });
    expect(result.errors).toEqual([]);
    expect(result.warnings).toHaveLength(1);
    expect(result.config!.categories[0]!.patterns).toEqual(['(', 'ok']);
  });

  it('honours an explicit protectPinned setting', () => {
    const cfg = validateConfig({ categories: [], settings: { protectPinned: false } }).config!;
    expect(cfg.settings.protectPinned).toBe(false);
  });
});

describe('nextColor', () => {
  it('picks the first unused palette colour', () => {
    const cfg = defaultConfig();
    const color = nextColor(cfg.categories);
    expect(PALETTE).toContain(color);
    expect(cfg.categories.map((c) => c.color)).not.toContain(color);
  });
});
