// Service worker: keeps the toolbar badge equal to the number of open tabs.
// It holds no state, so it can be suspended and restarted at any time.

const BADGE_COLOR = '#2563eb';

function badgeText(count: number): string {
  if (count < 1000) return String(count);
  return count < 10000 ? `${(count / 1000).toFixed(1)}k` : '10k+';
}

/** `closingTabId`: a tab reported as removed can still be returned by tabs.query for a moment. */
async function refreshBadge(closingTabId?: number): Promise<void> {
  const tabs = await chrome.tabs.query({});
  const count = tabs.filter((t) => t.id !== closingTabId).length;
  await Promise.all([
    chrome.action.setBadgeText({ text: badgeText(count) }),
    chrome.action.setTitle({ title: `GW Tab Manager - ${count} open tab${count === 1 ? '' : 's'}` }),
  ]);
}

function styleBadge(): void {
  void chrome.action.setBadgeBackgroundColor({ color: BADGE_COLOR });
  void chrome.action.setBadgeTextColor({ color: '#ffffff' });
}

const refresh = () => void refreshBadge().catch(console.error);

chrome.tabs.onCreated.addListener(refresh);
chrome.tabs.onRemoved.addListener((tabId) => {
  void refreshBadge(tabId).catch(console.error);
  // Re-count once the removal has fully settled (covers bulk closes).
  setTimeout(refresh, 300);
});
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
