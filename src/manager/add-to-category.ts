import { newId, nextColor } from '../shared/config';
import { h, icon } from '../shared/dom';
import { closeMenu, openMenu } from '../shared/menu';
import { patternForSite } from '../shared/site';
import type { Config } from '../shared/types';

export interface RuleChange {
  /** The configuration after the change. */
  config: Config;
  /** Sentence for the confirmation toast. */
  message: string;
}

/**
 * Opens the category picker for a site. Choosing a category adds a rule for
 * that site to it (or removes the rule if the category already has it);
 * "New category" creates one containing the rule.
 */
export function openAddToCategoryMenu(anchor: HTMLElement, site: string, config: Config, onChange: (change: RuleChange) => void): void {
  const pattern = patternForSite(site);
  if (!pattern) return;

  const pick = (categoryId: string) => {
    closeMenu();
    const next = structuredClone(config);
    const cat = next.categories.find((c) => c.id === categoryId);
    if (!cat) return;
    const had = cat.patterns.includes(pattern);
    cat.patterns = had ? cat.patterns.filter((p) => p !== pattern) : [...cat.patterns, pattern];
    onChange({ config: next, message: had ? `Removed ${site} from ${cat.name}` : `Added ${site} to ${cat.name}` });
  };

  const create = (rawName: string) => {
    const name = rawName.trim();
    if (!name) return;
    closeMenu();
    const next = structuredClone(config);
    next.categories.push({ id: newId(), name, color: nextColor(next.categories), patterns: [pattern] });
    onChange({ config: next, message: `Created ${name} with ${site}` });
  };

  const nameInput = h('input', {
    attrs: { type: 'text', placeholder: 'New category name', 'aria-label': 'New category name', maxlength: '40' },
    on: {
      keydown: (e) => {
        if (e.key === 'Enter') create(nameInput.value);
      },
    },
  });

  openMenu(anchor, [
    h('div', { class: 'menu-title', text: `Add ${site} to…` }),
    ...config.categories.map((c) => {
      const has = c.patterns.includes(pattern);
      return h(
        'button',
        {
          class: 'menu-item',
          title: has ? `Remove the ${site} rule from ${c.name}` : `Add a rule for ${site} to ${c.name}`,
          dataset: { cat: c.id },
          attrs: { type: 'button', role: 'menuitemcheckbox', 'aria-checked': String(has) },
          on: { click: () => pick(c.id) },
        },
        h('span', { class: 'dot', style: { background: c.color } }),
        h('span', { class: 'label', text: c.name }),
        has ? h('span', { class: 'check', text: '✓' }) : null,
      );
    }),
    config.categories.length > 0 ? h('div', { class: 'menu-sep' }) : null,
    h(
      'div',
      { class: 'menu-form' },
      nameInput,
      h('button', { class: 'btn', title: 'Create category', attrs: { type: 'button', 'aria-label': 'Create category' }, on: { click: () => create(nameInput.value) } }, icon('plus')),
    ),
  ]);
}
