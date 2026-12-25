import { h, icon, plural } from '../shared/dom';
import { NO_URL_KEY, siteKey } from '../shared/site';
import { partitionForBulkClose } from '../shared/tree';
import type { CategoryNode, SiteNode, TabInfo } from '../shared/types';

export const catKey = (catId: string): string => `c:${catId}`;
export const siteNodeKey = (catId: string, site: string): string => `s:${catId}|${site}`;
export const tabKey = (catId: string, tabId: number): string => `t:${catId}|${tabId}`;

export interface ViewState {
  collapsed: ReadonlySet<string>;
  protectPinned: boolean;
}

// Row heights, mirrored in manager.css. Site blocks use them to tell the
// browser their size while off-screen (see `content-visibility` there).
const ROW_HEIGHT = 34;

/** What each rendered element was built from, so unchanged parts of the tree are kept as they are. */
const signatures = new WeakMap<Element, string>();

function closeTitle(tabs: readonly TabInfo[], scope: string, protectPinned: boolean): string {
  const { close, kept } = partitionForBulkClose(tabs, protectPinned);
  const keptNote = kept.length > 0 ? ` (${plural(kept.length, 'pinned tab')} kept)` : '';
  return `Close ${plural(close.length, 'tab')} in ${scope}${keptNote}`;
}

function favicon(src: string | undefined): HTMLElement {
  // Internal pages report favicons at edge:// URLs, which extension pages cannot load.
  if (src && /^(https?:|data:)/i.test(src)) {
    const img = h('img', {
      class: 'favicon',
      attrs: { src, alt: '', width: '16', height: '16', loading: 'lazy', referrerpolicy: 'no-referrer' },
    });
    img.addEventListener('error', () => img.replaceWith(icon('globe', 'favicon fallback')), { once: true });
    return img;
  }
  return icon('globe', 'favicon fallback');
}

function actionButton(action: 'close' | 'add', title: string): HTMLButtonElement {
  return h(
    'button',
    {
      class: action === 'close' ? 'act danger' : 'act',
      title,
      dataset: { action },
      attrs: { type: 'button', 'aria-label': title, tabindex: '-1' },
    },
    icon(action === 'close' ? 'close' : 'tag'),
  );
}

/**
 * Adds a row's action buttons the first time it is hovered or focused. With
 * thousands of rows, creating every row's buttons up front is most of the DOM.
 * `tabs` are the tabs the row encloses.
 */
export function ensureActions(row: HTMLElement, tabs: readonly TabInfo[], protectPinned: boolean): void {
  const holder = row.querySelector('.actions');
  if (!holder || holder.childElementCount > 0) return;
  const kind = row.dataset.kind;
  const site = kind === 'site' ? row.dataset.site : kind === 'tab' ? siteKey(tabs[0]?.url ?? '') : undefined;
  if (site && site !== NO_URL_KEY) holder.append(actionButton('add', `Add ${site} to a category`));
  const scope = row.querySelector('.name')?.textContent ?? '';
  holder.append(actionButton('close', kind === 'tab' ? 'Close tab' : closeTitle(tabs, scope, protectPinned)));
}

function tabRow(catId: string, tab: TabInfo): HTMLElement {
  return h(
    'div',
    {
      class: `row tab-row${tab.discarded ? ' discarded' : ''}`,
      title: `${tab.title}\n${tab.url}`,
      dataset: { kind: 'tab', key: tabKey(catId, tab.id), cat: catId, tab: String(tab.id) },
      attrs: { role: 'treeitem', tabindex: '0', 'aria-level': '3' },
    },
    favicon(tab.favIconUrl),
    h('span', { class: 'name', text: tab.title }),
    tab.pinned && icon('pin', 'flag', 'Pinned'),
    tab.muted ? icon('muted', 'flag', 'Muted') : tab.audible && icon('audio', 'flag audible', 'Playing audio'),
    tab.discarded && icon('sleep', 'flag', 'Sleeping'),
    h('span', { class: 'actions' }),
  );
}

function siteBlock(catId: string, site: SiteNode, expanded: boolean): HTMLElement {
  const key = siteNodeKey(catId, site.key);
  const row = h(
    'div',
    {
      class: 'row site-row',
      dataset: { kind: 'site', key, cat: catId, site: site.key },
      attrs: { role: 'treeitem', tabindex: '0', 'aria-level': '2', 'aria-expanded': String(expanded) },
    },
    icon('chevron', 'twisty'),
    favicon(site.tabs.find((t) => t.favIconUrl)?.favIconUrl),
    h('span', { class: 'name', text: site.key }),
    h('span', { class: 'count', text: String(site.tabs.length) }),
    h('span', { class: 'actions' }),
  );
  const block = h('div', { class: 'site', dataset: { block: key }, attrs: { role: 'none' } }, row);
  if (expanded) {
    block.append(h('div', { class: 'children', attrs: { role: 'group' } }, ...site.tabs.map((t) => tabRow(catId, t))));
  }
  block.style.containIntrinsicBlockSize = `auto ${ROW_HEIGHT * (expanded ? site.tabs.length + 1 : 1)}px`;
  return block;
}

function categoryRow(node: CategoryNode, expanded: boolean): HTMLElement {
  return h(
    'div',
    {
      class: 'row cat-row',
      dataset: { kind: 'cat', key: catKey(node.id), cat: node.id },
      attrs: { role: 'treeitem', tabindex: '0', 'aria-level': '1', 'aria-expanded': String(expanded) },
    },
    icon('chevron', 'twisty'),
    h('span', { class: 'name', text: node.name }),
    h('span', { class: 'count', text: String(node.tabCount), title: `${plural(node.tabCount, 'tab')} on ${plural(node.sites.length, 'site')}` }),
    h('span', { class: 'actions' }),
  );
}

/** Makes `parent`'s children exactly `desired`, moving or inserting only what differs. Returns whether anything changed. */
function syncChildren(parent: Element, desired: readonly Element[]): boolean {
  let changed = false;
  let cursor = parent.firstElementChild;
  for (const el of desired) {
    if (el === cursor) {
      cursor = cursor.nextElementSibling;
    } else {
      parent.insertBefore(el, cursor);
      changed = true;
    }
  }
  while (cursor) {
    const next = cursor.nextElementSibling;
    cursor.remove();
    cursor = next;
    changed = true;
  }
  return changed;
}

/** Brings one category block up to date, rebuilding only its header and the site blocks that changed. */
function updateCategory(block: HTMLElement, node: CategoryNode, state: ViewState): boolean {
  let changed = false;
  const expanded = !state.collapsed.has(catKey(node.id));
  const pinned = node.sites.reduce((n, s) => n + s.tabs.filter((t) => t.pinned).length, 0);
  const headSignature = JSON.stringify([node.name, node.color, node.tabCount, node.sites.length, expanded, pinned, state.protectPinned]);

  const head = block.querySelector(':scope > .row');
  if (!head || signatures.get(head) !== headSignature) {
    const row = categoryRow(node, expanded);
    signatures.set(row, headSignature);
    if (head) head.replaceWith(row);
    else block.prepend(row);
    block.style.setProperty('--cat-color', node.color);
    changed = true;
  }

  let group = block.querySelector(':scope > .children');
  if (!expanded) {
    if (group) {
      group.remove();
      changed = true;
    }
    return changed;
  }
  if (!group) {
    group = h('div', { class: 'children', attrs: { role: 'group' } });
    block.append(group);
    changed = true;
  }

  const existing = new Map<string, Element>();
  for (const el of group.children) existing.set((el as HTMLElement).dataset.block ?? '', el);
  const blocks = node.sites.map((site) => {
    const key = siteNodeKey(node.id, site.key);
    const siteExpanded = !state.collapsed.has(key);
    const signature = JSON.stringify([site, siteExpanded, state.protectPinned]);
    const current = existing.get(key);
    if (current && signatures.get(current) === signature) return current;
    const fresh = siteBlock(node.id, site, siteExpanded);
    signatures.set(fresh, signature);
    return fresh;
  });
  return syncChildren(group, blocks) || changed;
}

/**
 * Updates `root` to show `tree`. Category headers and site blocks whose
 * content is unchanged keep their existing elements, so a single tab change or
 * a collapse touches a small part of the DOM. Returns whether anything changed.
 */
export function renderTree(root: HTMLElement, tree: readonly CategoryNode[], state: ViewState): boolean {
  const existing = new Map<string, HTMLElement>();
  for (const el of root.children) existing.set((el as HTMLElement).dataset.cat ?? '', el as HTMLElement);
  let changed = false;
  const blocks = tree.map((node) => {
    const block = existing.get(node.id) ?? h('section', { class: 'cat', dataset: { cat: node.id }, attrs: { role: 'none' } });
    if (updateCategory(block, node, state)) changed = true;
    return block;
  });
  return syncChildren(root, blocks) || changed;
}
