import { loadConfig } from '../shared/config';
import { h, icon, plural } from '../shared/dom';
import { isManagerUrl, openManager, queryAllTabs } from '../shared/tabs';
import { buildTree } from '../shared/tree';

const $ = <T extends HTMLElement>(id: string): T => document.getElementById(id) as T;

/** Opens (or focuses) the manager and dismisses the popup. */
async function showManager(categoryId?: string): Promise<void> {
  await openManager(categoryId);
  window.close();
}

async function init(): Promise<void> {
  $('open-settings').append(icon('gear'));
  $('open-settings').addEventListener('click', () => void chrome.runtime.openOptionsPage());
  $('open-manager').addEventListener('click', () => void showManager());

  const [config, tabs] = await Promise.all([loadConfig(), queryAllTabs()]);
  // Same number as the toolbar badge: every open tab.
  $('total').textContent = `${plural(tabs.length, 'tab')} open`;

  const tree = buildTree(
    tabs.filter((t) => !isManagerUrl(t.url)),
    config,
    { includeEmpty: true },
  );
  $('categories').replaceChildren(
    ...tree
      .filter((node) => !node.builtin || node.tabCount > 0)
      .map((node) =>
        h(
          'li',
          {},
          h(
            'button',
            {
              class: node.tabCount === 0 ? 'cat-link none' : 'cat-link',
              title: `Show ${node.name} in the tab manager`,
              dataset: { cat: node.id },
              attrs: { type: 'button' },
              on: { click: () => void showManager(node.id) },
            },
            h('span', { class: 'dot', style: { background: node.color } }),
            h('span', { class: 'label', text: node.name }),
            h('span', { class: 'count', text: String(node.tabCount) }),
          ),
        ),
      ),
  );
}

void init();
