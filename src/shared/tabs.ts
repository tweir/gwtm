import type { TabInfo } from './types';

export function toTabInfo(tab: chrome.tabs.Tab): TabInfo | null {
  if (tab.id === undefined || tab.id === chrome.tabs.TAB_ID_NONE) return null;
  const url = tab.pendingUrl || tab.url || '';
  return {
    id: tab.id,
    windowId: tab.windowId,
    index: tab.index,
    url,
    title: tab.title || url || 'New tab',
    favIconUrl: tab.favIconUrl || undefined,
    pinned: tab.pinned,
    audible: tab.audible ?? false,
    muted: tab.mutedInfo?.muted ?? false,
    discarded: tab.discarded,
  };
}

export function managerUrl(): string {
  return chrome.runtime.getURL('manager.html');
}

export function isManagerUrl(url: string): boolean {
  return url.split(/[?#]/)[0] === managerUrl();
}

/** Every open tab in every window. */
export async function queryAllTabs(): Promise<TabInfo[]> {
  const tabs = await chrome.tabs.query({});
  return tabs.map(toTabInfo).filter((t): t is TabInfo => t !== null);
}

/** Brings an existing tab to the front: activates it and focuses its window. Never creates a tab. */
export async function focusTab(tab: Pick<TabInfo, 'id' | 'windowId'>): Promise<void> {
  await chrome.tabs.update(tab.id, { active: true });
  const win = await chrome.windows.get(tab.windowId);
  await chrome.windows.update(tab.windowId, win.state === 'minimized' ? { state: 'normal', focused: true } : { focused: true });
}

/** What is remembered about a closed tab so Undo can re-create it. */
export interface ClosedTab {
  url: string;
  windowId: number;
  index: number;
  pinned: boolean;
}

const openTabIds = async (): Promise<Set<number | undefined>> => new Set((await chrome.tabs.query({})).map((t) => t.id));

/**
 * Closes the given tabs and returns a snapshot of the ones this call closed.
 * The whole batch goes to the browser in one request, which matters when a
 * category holds hundreds of tabs. Tabs that have already gone are left out;
 * if the request still fails part-way, whatever is left is closed one by one.
 */
export async function closeTabs(tabs: readonly TabInfo[]): Promise<ClosedTab[]> {
  if (tabs.length === 0) return [];
  const before = await openTabIds();
  const targets = tabs.filter((t) => before.has(t.id));
  if (targets.length === 0) return [];

  let survivors = new Set<number>();
  try {
    await chrome.tabs.remove(targets.map((t) => t.id));
  } catch {
    const now = await openTabIds();
    const left = targets.filter((t) => now.has(t.id));
    const results = await Promise.allSettled(left.map((t) => chrome.tabs.remove(t.id)));
    survivors = new Set(left.filter((_, i) => results[i]!.status === 'rejected').map((t) => t.id));
  }
  return targets
    .filter((t) => !survivors.has(t.id))
    .map((t) => ({ url: t.url, windowId: t.windowId, index: t.index, pinned: t.pinned }));
}

/**
 * Re-opens closed tabs at their old positions (in the background). Tabs whose
 * window is gone are gathered into one new window per lost window. Returns how
 * many were restored; pages the browser refuses to open are skipped.
 */
export async function restoreTabs(snapshot: readonly ClosedTab[]): Promise<number> {
  const ordered = [...snapshot].sort((a, b) => a.windowId - b.windowId || a.index - b.index);
  const replacement = new Map<number, number>();
  const alive = new Map<number, boolean>();
  let restored = 0;

  for (const t of ordered) {
    try {
      const url = t.url || undefined;
      let windowId = replacement.get(t.windowId) ?? t.windowId;
      if (!replacement.has(t.windowId) && !alive.has(t.windowId)) {
        alive.set(t.windowId, await chrome.windows.get(t.windowId).then(() => true, () => false));
      }
      if (!replacement.has(t.windowId) && !alive.get(t.windowId)) {
        const win = await chrome.windows.create({ url, focused: false });
        if (win?.id === undefined) continue;
        replacement.set(t.windowId, win.id);
        windowId = win.id;
        const first = win.tabs?.[0];
        if (t.pinned && first?.id !== undefined) await chrome.tabs.update(first.id, { pinned: true });
      } else {
        const inOriginal = !replacement.has(t.windowId);
        await chrome.tabs.create({ windowId, url, pinned: t.pinned, active: false, ...(inOriginal ? { index: t.index } : {}) });
      }
      restored++;
    } catch (e) {
      console.warn('Could not restore tab', t.url, e);
    }
  }
  return restored;
}

/**
 * Shows the full-page manager, reusing an already open manager tab if there is
 * one. `categoryId` asks the page to reveal that category.
 */
export async function openManager(categoryId?: string): Promise<void> {
  // A changing token makes the hash differ every time, so the page always gets a hashchange.
  const hash = categoryId ? `#cat=${encodeURIComponent(categoryId)}&t=${Date.now()}` : '';
  const existing = (await chrome.tabs.query({})).find((t) => t.id !== undefined && isManagerUrl(t.url ?? ''));
  if (existing?.id !== undefined) {
    await chrome.tabs.update(existing.id, hash ? { active: true, url: managerUrl() + hash } : { active: true });
    await chrome.windows.update(existing.windowId, { focused: true });
  } else {
    await chrome.tabs.create({ url: managerUrl() + hash });
  }
}
