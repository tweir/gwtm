import { describe, expect, it } from 'vitest';
import { buildTree, countUniqueTabs, matchesFilter, partitionForBulkClose } from '../src/shared/tree';
import { UNCATEGORIZED_ID, type Config, type TabInfo } from '../src/shared/types';

let nextId = 1;
const tab = (url: string, extra: Partial<TabInfo> = {}): TabInfo => ({
  id: nextId++,
  windowId: 1,
  index: nextId,
  url,
  title: url,
  pinned: false,
  audible: false,
  muted: false,
  discarded: false,
  ...extra,
});

const config: Config = {
  version: 1,
  categories: [
    { id: 'dev', name: 'Dev', color: '#111111', patterns: ['github\\.com', 'localhost'] },
    { id: 'work', name: 'Work', color: '#222222', patterns: ['github\\.com/contoso', 'sharepoint'] },
    { id: 'empty', name: 'Empty', color: '#333333', patterns: ['never-matches-anything'] },
  ],
  settings: { protectPinned: true },
};

describe('buildTree', () => {
  const tabs = [
    tab('https://github.com/tweir/gwtm', { title: 'gwtm repo' }),
    tab('https://github.com/contoso/app', { title: 'Contoso app' }),
    tab('https://www.github.com/contoso/api'),
    tab('http://localhost:3000/'),
    tab('https://contoso.sharepoint.com/sites/x'),
    tab('https://news.example.com/a', { title: 'Morning news' }),
    tab('edge://settings/'),
  ];
  const tree = buildTree(tabs, config);
  const node = (id: string) => tree.find((n) => n.id === id)!;

  it('orders categories as configured with Uncategorized last, hiding empty ones', () => {
    expect(tree.map((n) => n.id)).toEqual(['dev', 'work', UNCATEGORIZED_ID]);
  });

  it('keeps empty categories when asked', () => {
    const all = buildTree(tabs, config, { includeEmpty: true });
    expect(all.map((n) => n.id)).toEqual(['dev', 'work', 'empty', UNCATEGORIZED_ID]);
    expect(all[2]!.tabCount).toBe(0);
  });

  it('lists a tab under every category it matches', () => {
    expect(node('dev').tabCount).toBe(4);
    expect(node('work').tabCount).toBe(3);
    const devGithub = node('dev').sites.find((s) => s.key === 'github.com')!;
    const workGithub = node('work').sites.find((s) => s.key === 'github.com')!;
    expect(devGithub.tabs).toHaveLength(3);
    expect(workGithub.tabs).toHaveLength(2);
    expect(workGithub.tabs.every((t) => devGithub.tabs.includes(t))).toBe(true);
  });

  it('groups by site, sorted alphabetically', () => {
    expect(node('dev').sites.map((s) => s.key)).toEqual(['github.com', 'localhost:3000']);
    expect(node('work').sites.map((s) => s.key)).toEqual(['contoso.sharepoint.com', 'github.com']);
  });

  it('puts unmatched tabs in Uncategorized', () => {
    const u = node(UNCATEGORIZED_ID);
    expect(u.builtin).toBe(true);
    expect(u.sites.map((s) => s.key)).toEqual(['edge://', 'news.example.com']);
  });

  it('counts each tab once across categories', () => {
    expect(countUniqueTabs(tree)).toBe(tabs.length);
  });

  it('keeps tabs within a site in browser order', () => {
    const a = tab('https://github.com/b', { windowId: 2, index: 0 });
    const b = tab('https://github.com/a', { windowId: 1, index: 5 });
    const c = tab('https://github.com/c', { windowId: 1, index: 2 });
    const site = buildTree([a, b, c], config)[0]!.sites[0]!;
    expect(site.tabs.map((t) => t.id)).toEqual([c.id, b.id, a.id]);
  });

  it('filters by title or URL, requiring every term', () => {
    const filtered = buildTree(tabs, config, { filter: 'contoso app' });
    expect(countUniqueTabs(filtered)).toBe(1);
    expect(filtered.map((n) => n.id)).toEqual(['dev', 'work']);
    expect(buildTree(tabs, config, { filter: 'MORNING' }).map((n) => n.id)).toEqual([UNCATEGORIZED_ID]);
    expect(buildTree(tabs, config, { filter: 'zzz-no-match' })).toEqual([]);
  });
});

describe('matchesFilter', () => {
  it('treats a blank filter as match-all', () => {
    expect(matchesFilter(tab('https://example.com/'), '   ')).toBe(true);
  });
});

describe('partitionForBulkClose', () => {
  const pinned = tab('https://a.example/', { pinned: true });
  const plain = tab('https://b.example/');

  it('keeps pinned tabs when protection is on', () => {
    const { close, kept } = partitionForBulkClose([pinned, plain], true);
    expect(close).toEqual([plain]);
    expect(kept).toEqual([pinned]);
  });

  it('closes everything when protection is off', () => {
    expect(partitionForBulkClose([pinned, plain], false).close).toEqual([pinned, plain]);
  });

  it('de-duplicates tabs listed under several categories', () => {
    expect(partitionForBulkClose([plain, plain, pinned, pinned], true)).toEqual({ close: [plain], kept: [pinned] });
  });
});
