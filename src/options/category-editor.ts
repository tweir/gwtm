import { PALETTE } from '../shared/config';
import { h, icon, plural } from '../shared/dom';
import { compilePattern, categoryMatches, patternMatches } from '../shared/matcher';
import { closeMenu, openMenu } from '../shared/menu';
import type { Category, TabInfo } from '../shared/types';

export const tabCountFor = (category: Category, tabs: readonly TabInfo[]): number =>
  tabs.filter((t) => categoryMatches(category, t.url)).length;

export const patternCountFor = (pattern: string, tabs: readonly TabInfo[]): number =>
  tabs.filter((t) => patternMatches(pattern, t.url)).length;

function iconButton(action: string, title: string, name: Parameters<typeof icon>[0], danger = false, disabled = false): HTMLButtonElement {
  return h(
    'button',
    { class: danger ? 'act danger' : 'act', title, dataset: { action }, attrs: { type: 'button', 'aria-label': title, disabled } },
    icon(name),
  );
}

/** Shows or clears the inline "not a valid regex" line of a pattern row to suit `pattern`. */
export function markPatternValidity(row: HTMLElement, pattern: string): void {
  const compiled = compilePattern(pattern);
  const invalid = pattern.trim() !== '' && !compiled.ok;
  row.classList.toggle('invalid', invalid);
  row.querySelector('.pattern-error')?.remove();
  if (invalid && !compiled.ok) {
    row.append(h('div', { class: 'pattern-error', text: `Not a valid regex (${compiled.error}) - ignored when matching.` }));
  }
}

function patternRow(pattern: string, index: number, tabs: readonly TabInfo[]): HTMLElement {
  const row = h(
    'li',
    { class: 'pattern', dataset: { index: String(index) } },
    h('input', {
      class: 'pattern-input',
      attrs: { type: 'text', value: pattern, spellcheck: 'false', autocomplete: 'off', 'aria-label': 'Pattern' },
    }),
    h('span', { class: 'count pattern-count', text: String(patternCountFor(pattern, tabs)), title: 'Open tabs matching this pattern' }),
    iconButton('remove-pattern', 'Remove pattern', 'close', true),
  );
  markPatternValidity(row, pattern);
  return row;
}

/**
 * One category card. All interaction is handled by delegated listeners in
 * options/main.ts, keyed off `data-cat`, `data-index` and `data-action`.
 */
export function categoryCard(category: Category, position: { first: boolean; last: boolean }, tabs: readonly TabInfo[]): HTMLElement {
  const card = h(
    'article',
    { class: 'card', dataset: { cat: category.id } },
    h(
      'header',
      { class: 'card-head' },
      h('span', { class: 'grip', title: 'Drag to reorder', attrs: { draggable: 'true' } }, icon('grip')),
      h('button', {
        class: 'swatch',
        title: 'Change colour',
        dataset: { action: 'color' },
        style: { background: category.color },
        attrs: { type: 'button', 'aria-label': `Colour of ${category.name}` },
      }),
      h('input', {
        class: 'cat-name',
        attrs: { type: 'text', value: category.name, maxlength: '40', autocomplete: 'off', 'aria-label': 'Category name' },
      }),
      h('span', { class: 'count cat-count', text: plural(tabCountFor(category, tabs), 'tab'), title: 'Open tabs in this category' }),
      iconButton('up', 'Move up', 'up', false, position.first),
      iconButton('down', 'Move down', 'down', false, position.last),
      iconButton('delete', `Delete ${category.name}`, 'close', true),
    ),
    h(
      'ul',
      { class: 'patterns' },
      category.patterns.length === 0 ? h('li', { class: 'no-patterns', text: 'No patterns yet - this category matches nothing.' }) : null,
      ...category.patterns.map((p, i) => patternRow(p, i, tabs)),
      h(
        'li',
        { class: 'pattern new' },
        h('input', {
          class: 'pattern-input new-pattern',
          attrs: { type: 'text', placeholder: 'Add a pattern, e.g. ^https?://example\\.com/', spellcheck: 'false', autocomplete: 'off', 'aria-label': 'New pattern' },
        }),
        h('button', { class: 'btn', text: 'Add', dataset: { action: 'add-pattern' }, attrs: { type: 'button' } }),
      ),
    ),
  );
  card.style.setProperty('--cat-color', category.color);
  return card;
}

/** Opens the palette popover; `onPick` receives the chosen colour. */
export function openColorMenu(anchor: HTMLElement, current: string, onPick: (color: string) => void): void {
  openMenu(
    anchor,
    [
      h(
        'div',
        { class: 'swatches' },
        ...PALETTE.map((color) =>
          h('button', {
            title: color,
            style: { background: color },
            attrs: { type: 'button', role: 'menuitemradio', 'aria-checked': String(color === current.toLowerCase()), 'aria-label': color },
            on: {
              click: () => {
                closeMenu();
                onPick(color);
              },
            },
          }),
        ),
      ),
    ],
    'colors',
  );
}
