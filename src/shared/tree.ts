import { categoriesFor } from './matcher';
import { siteKey } from './site';
import {
  UNCATEGORIZED_COLOR,
  UNCATEGORIZED_ID,
  UNCATEGORIZED_NAME,
  type CategoryNode,
  type Config,
  type SiteNode,
  type TabInfo,
} from './types';

export interface BuildOptions {
  /** Whitespace-separated terms; a tab is kept when every term is in its title or URL. */
  filter?: string;
  /** Keep categories (and Uncategorized) that have no tabs. */
  includeEmpty?: boolean;
}

export function matchesFilter(tab: TabInfo, filter: string): boolean {
  const terms = filter.toLowerCase().split(/\s+/).filter(Boolean);
  if (terms.length === 0) return true;
  const haystack = `${tab.title}\n${tab.url}`.toLowerCase();
  return terms.every((t) => haystack.includes(t));
}

function byBrowserOrder(a: TabInfo, b: TabInfo): number {
  return a.windowId - b.windowId || a.index - b.index;
}

function toSites(tabs: TabInfo[]): SiteNode[] {
  const map = new Map<string, TabInfo[]>();
  for (const tab of tabs) {
    const key = siteKey(tab.url);
    const list = map.get(key);
    if (list) list.push(tab);
    else map.set(key, [tab]);
  }
  return [...map.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([key, list]) => ({ key, tabs: list.sort(byBrowserOrder) }));
}

/**
 * Builds the Category > Site > Tab tree. A tab appears under every category it
 * matches; tabs matching none land in the built-in Uncategorized node, which is
 * always last.
 */
export function buildTree(tabs: readonly TabInfo[], config: Config, options: BuildOptions = {}): CategoryNode[] {
  const { filter = '', includeEmpty = false } = options;
  const buckets = new Map<string, TabInfo[]>(config.categories.map((c) => [c.id, []]));
  const uncategorized: TabInfo[] = [];

  for (const tab of tabs) {
    if (!matchesFilter(tab, filter)) continue;
    const ids = categoriesFor(config.categories, tab.url);
    if (ids.length === 0) uncategorized.push(tab);
    for (const id of ids) buckets.get(id)!.push(tab);
  }

  const nodes: CategoryNode[] = config.categories.map((c) => {
    const list = buckets.get(c.id)!;
    return { id: c.id, name: c.name, color: c.color, builtin: false, sites: toSites(list), tabCount: list.length };
  });
  nodes.push({
    id: UNCATEGORIZED_ID,
    name: UNCATEGORIZED_NAME,
    color: UNCATEGORIZED_COLOR,
    builtin: true,
    sites: toSites(uncategorized),
    tabCount: uncategorized.length,
  });
  return includeEmpty ? nodes : nodes.filter((n) => n.tabCount > 0);
}

/** Number of distinct tabs in the tree (a tab in two categories counts once). */
export function countUniqueTabs(tree: readonly CategoryNode[]): number {
  const ids = new Set<number>();
  for (const cat of tree) for (const site of cat.sites) for (const tab of site.tabs) ids.add(tab.id);
  return ids.size;
}

/** Splits the tabs of a bulk close into those to close and the pinned ones to keep. */
export function partitionForBulkClose(
  tabs: readonly TabInfo[],
  protectPinned: boolean,
): { close: TabInfo[]; kept: TabInfo[] } {
  const seen = new Set<number>();
  const close: TabInfo[] = [];
  const kept: TabInfo[] = [];
  for (const tab of tabs) {
    if (seen.has(tab.id)) continue;
    seen.add(tab.id);
    (protectPinned && tab.pinned ? kept : close).push(tab);
  }
  return { close, kept };
}
