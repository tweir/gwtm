// Service worker: keeps the toolbar badge equal to the number of open tabs.
// It holds no state, so it can be suspended and restarted at any time.

const BADGE_COLOR = '#2563eb';

function badgeText(count: number): string {
  if (count < 1000) return String(count);
  return count < 10000 ? `${(count / 1000).toFixed(1)}k` : '10k+';
}

async function refreshBadge(): Promise<void> {
  const count = (await chrome.tabs.query({})).length;
  await Promise.all([
    chrome.action.setBadgeText({ text: badgeText(count) }),
    chrome.action.setTitle({ title: `GW Tab Manager - ${count} open tab${count === 1 ? '' : 's'}` }),
  ]);
}

function styleBadge(): void {
  void chrome.action.setBadgeBackgroundColor({ color: BADGE_COLOR });
  void chrome.action.setBadgeTextColor({ color: '#ffffff' });
}

// Counting means asking the browser for every tab, which is slow with thousands
// of them, and closing a category fires hundreds of events in a row. So the
// count waits until events pause, but no longer than MAX_WAIT_MS, and never
// overlaps itself. The pause also lets a just-closed tab drop out of tabs.query.
const SETTLE_MS = 150;
const MAX_WAIT_MS = 2000;
let timer: ReturnType<typeof setTimeout> | undefined;
let firstEvent = 0;
let counting = false;
let stale = false;

function refresh(): void {
  const now = Date.now();
  if (!firstEvent) firstEvent = now;
  clearTimeout(timer);
  timer = setTimeout(count, Math.min(SETTLE_MS, Math.max(0, firstEvent + MAX_WAIT_MS - now)));
}

function count(): void {
  if (counting) {
    stale = true;
    return;
  }
  counting = true;
  firstEvent = 0;
  refreshBadge()
    .catch(console.error)
    .finally(() => {
      counting = false;
      if (stale) {
        stale = false;
        refresh();
      }
    });
}

chrome.tabs.onCreated.addListener(refresh);
chrome.tabs.onRemoved.addListener(refresh);
chrome.tabs.onAttached.addListener(refresh);
chrome.tabs.onDetached.addListener(refresh);
chrome.tabs.onReplaced.addListener(refresh);
chrome.windows.onCreated.addListener(refresh);
chrome.windows.onRemoved.addListener(refresh);
chrome.runtime.onStartup.addListener(refresh);
chrome.runtime.onInstalled.addListener(refresh);

// Also runs every time the worker wakes up.
styleBadge();
refresh();
