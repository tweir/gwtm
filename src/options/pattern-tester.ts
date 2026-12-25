import { h, plural } from '../shared/dom';
import { compilePattern } from '../shared/matcher';
import type { TabInfo } from '../shared/types';

const MAX_LISTED = 12;

export interface TestResult {
  error?: string;
  matches: TabInfo[];
}

export function testPattern(source: string, tabs: readonly TabInfo[]): TestResult {
  const compiled = compilePattern(source);
  if (!compiled.ok) return { error: compiled.error, matches: [] };
  return { matches: tabs.filter((t) => compiled.regex.test(t.url)) };
}

/** Fills the tester panel with the result for one pattern. */
export function renderTester(body: HTMLElement, source: string, result: TestResult): void {
  if (source.trim() === '') {
    body.replaceChildren(h('p', { class: 'sub', text: 'Type a pattern to see which of your open tabs it matches.' }));
    return;
  }
  const nodes: Node[] = [h('code', { text: source })];
  if (result.error) {
    nodes.push(
      h('p', { class: 'verdict error', text: 'Not a valid regular expression' }),
      h('p', { class: 'sub', text: `${result.error}. The pattern is ignored until it is fixed.` }),
    );
  } else if (result.matches.length === 0) {
    nodes.push(h('p', { class: 'verdict', text: 'Matches no open tabs' }));
  } else {
    nodes.push(
      h('p', { class: 'verdict', text: `Matches ${plural(result.matches.length, 'open tab')}` }),
      h(
        'ul',
        {},
        ...result.matches.slice(0, MAX_LISTED).map((t) =>
          h('li', { title: t.url }, h('div', { class: 't-title', text: t.title }), h('div', { class: 't-url', text: t.url })),
        ),
      ),
    );
    if (result.matches.length > MAX_LISTED) {
      nodes.push(h('p', { class: 'more', text: `…and ${result.matches.length - MAX_LISTED} more` }));
    }
  }
  body.replaceChildren(...nodes);
}
