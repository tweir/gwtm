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

function tabRow(catId: string, tab: TabInfo): HTMLElement {
  const flags = h('span', { class: 'flags' });
  if (tab.pinned) flags.append(h('span', { title: 'Pinned' }, icon('pin')));
  if (tab.muted) flags.append(h('span', { title: 'Muted' }, icon('muted')));
  else if (tab.audible) flags.append(h('span', { class: 'audible', title: 'Playing audio' }, icon('audio')));
  if (tab.discarded) flags.append(h('span', { title: 'Sleeping' }, icon('sleep')));

  const site = siteKey(tab.url);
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
    flags.childElementCount > 0 ? flags : null,
    h('span', { class: 'spacer' }),
    h(
      'span',
      { class: 'actions' },
      site !== NO_URL_KEY ? actionButton('add', `Add ${site} to a category`) : null,
      actionButton('close', 'Close tab'),
    ),
  );
}

function siteBlock(catId: string, site: SiteNode, state: ViewState): HTMLElement {
  const key = siteNodeKey(catId, site.key);
  const expanded = !state.collapsed.has(key);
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
    h('span', { class: 'spacer' }),
    h(
      'span',
      { class: 'actions' },
      site.key !== NO_URL_KEY ? actionButton('add', `Add ${site.key} to a category`) : null,
      actionButton('close', closeTitle(site.tabs, site.key, state.protectPinned)),
    ),
  );
  const block = h('div', { class: 'site', attrs: { role: 'none' } }, row);
  if (expanded) {
    block.append(h('div', { class: 'children', attrs: { role: 'group' } }, ...site.tabs.map((t) => tabRow(catId, t))));
  }
  return block;
}

function categoryBlock(node: CategoryNode, state: ViewState): HTMLElement {
  const key = catKey(node.id);
  const expanded = !state.collapsed.has(key);
  const tabs = node.sites.flatMap((s) => s.tabs);
  const row = h(
    'div',
    {
      class: 'row cat-row',
      dataset: { kind: 'cat', key, cat: node.id },
      attrs: { role: 'treeitem', tabindex: '0', 'aria-level': '1', 'aria-expanded': String(expanded) },
    },
    icon('chevron', 'twisty'),
    h('span', { class: 'name', text: node.name }),
    h('span', { class: 'count', text: String(node.tabCount), title: `${plural(node.tabCount, 'tab')} on ${plural(node.sites.length, 'site')}` }),
    h('span', { class: 'spacer' }),
    h('span', { class: 'actions' }, actionButton('close', closeTitle(tabs, node.name, state.protectPinned))),
  );
  const block = h('section', { class: 'cat', dataset: { cat: node.id }, attrs: { role: 'none' } }, row);
  block.style.setProperty('--cat-color', node.color);
  if (expanded) {
    block.append(h('div', { class: 'children', attrs: { role: 'group' } }, ...node.sites.map((s) => siteBlock(node.id, s, state))));
  }
  return block;
}

/** Replaces the contents of `root` with the rendered tree. */
export function renderTree(root: HTMLElement, tree: readonly CategoryNode[], state: ViewState): void {
  root.replaceChildren(...tree.map((n) => categoryBlock(n, state)));
}
