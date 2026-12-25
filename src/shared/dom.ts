type Child = Node | string | null | undefined | false;

interface Props {
  class?: string;
  text?: string;
  title?: string;
  dataset?: Record<string, string>;
  style?: Partial<Record<'color' | 'background' | 'borderColor' | 'left' | 'top', string>>;
  attrs?: Record<string, string | boolean | undefined>;
  on?: { [K in keyof HTMLElementEventMap]?: (ev: HTMLElementEventMap[K]) => void };
}

/** Small element builder. Text is always set via textContent, never parsed as HTML. */
export function h<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  props: Props = {},
  ...children: Child[]
): HTMLElementTagNameMap[K] {
  const el = document.createElement(tag);
  if (props.class) el.className = props.class;
  if (props.text !== undefined) el.textContent = props.text;
  if (props.title) el.title = props.title;
  if (props.dataset) Object.assign(el.dataset, props.dataset);
  if (props.style) Object.assign(el.style, props.style);
  for (const [k, v] of Object.entries(props.attrs ?? {})) {
    if (v === undefined || v === false) continue;
    el.setAttribute(k, v === true ? '' : v);
  }
  for (const [type, fn] of Object.entries(props.on ?? {})) {
    el.addEventListener(type, fn as EventListener);
  }
  for (const c of children) if (c) el.append(c);
  return el;
}

// Static, trusted SVG markup (16x16, stroke = currentColor).
const ICONS = {
  chevron: '<path d="M6 4l4 4-4 4"/>',
  close: '<path d="M4 4l8 8M12 4l-8 8"/>',
  plus: '<path d="M8 3v10M3 8h10"/>',
  tag: '<path d="M2.5 2.5h5l6 6-5 5-6-6z"/><circle cx="5.5" cy="5.5" r=".8" fill="currentColor"/>',
  pin: '<path d="M6 2h4l-.5 4 2 2.5h-7l2-2.5zM8 8.5V14"/>',
  audio: '<path d="M2.5 6.5v3h2.5l3 2.5v-8l-3 2.5zM10.5 6a3 3 0 010 4M12 4.5a5 5 0 010 7"/>',
  muted: '<path d="M2.5 6.5v3h2.5l3 2.5v-8l-3 2.5zM10.5 6.5l3 3M13.5 6.5l-3 3"/>',
  sleep: '<path d="M13 9.5A5.5 5.5 0 016.5 3a5.5 5.5 0 106.5 6.5z"/>',
  globe: '<circle cx="8" cy="8" r="5.5"/><path d="M2.5 8h11M8 2.5c-2 1.8-2 9.200 0 11M8 2.500c2 1.800 2 9.200 0 11"/>',
  gear: '<circle cx="8" cy="8" r="2"/><path d="M8 1.500v2M8 12.500v2M1.500 8h2M12.500 8h2M3.400 3.400l1.400 1.400M11.200 11.200l1.400 1.400M3.400 12.600l1.400-1.400M11.200 4.800l1.400-1.400"/>',
  grip: '<circle cx="6" cy="4" r=".9" fill="currentColor"/><circle cx="10" cy="4" r=".9" fill="currentColor"/><circle cx="6" cy="8" r=".9" fill="currentColor"/><circle cx="10" cy="8" r=".9" fill="currentColor"/><circle cx="6" cy="12" r=".9" fill="currentColor"/><circle cx="10" cy="12" r=".9" fill="currentColor"/>',
  up: '<path d="M4 10l4-4 4 4"/>',
  down: '<path d="M4 6l4 4 4-4"/>',
  search: '<circle cx="7" cy="7" r="4"/><path d="M10 10l3.500 3.500"/>',
} as const;

export type IconName = keyof typeof ICONS;

export function icon(name: IconName, className = ''): HTMLSpanElement {
  const span = h('span', { class: `icon ${className}`.trim(), attrs: { 'aria-hidden': 'true' } });
  span.innerHTML = `<svg viewBox="0 0 16 16" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round">${ICONS[name]}</svg>`;
  return span;
}

export function debounce<A extends unknown[]>(fn: (...args: A) => void, ms: number): (...args: A) => void {
  let timer: ReturnType<typeof setTimeout> | undefined;
  return (...args: A) => {
    clearTimeout(timer);
    timer = setTimeout(() => fn(...args), ms);
  };
}

export const plural = (n: number, word: string): string => `${n} ${word}${n === 1 ? '' : 's'}`;

interface ToastOptions {
  actionLabel?: string;
  onAction?: () => void | Promise<void>;
  /** Milliseconds before the toast dismisses itself. */
  duration?: number;
}

let toastTimer: ReturnType<typeof setTimeout> | undefined;

/** Shows a single transient message at the bottom of the page, replacing any current one. */
export function toast(message: string, options: ToastOptions = {}): void {
  const { actionLabel, onAction, duration = 8000 } = options;
  let host = document.getElementById('toast');
  if (!host) {
    host = h('div', { class: 'toast', attrs: { id: 'toast', role: 'status', 'aria-live': 'polite' } });
    document.body.append(host);
  }
  const el = host;
  const dismiss = () => {
    clearTimeout(toastTimer);
    el.classList.remove('show');
  };
  const action =
    actionLabel && onAction
      ? h('button', {
          class: 'toast-action',
          text: actionLabel,
          attrs: { type: 'button' },
          on: {
            click: () => {
              dismiss();
              void onAction();
            },
          },
        })
      : null;
  el.replaceChildren(h('span', { class: 'toast-msg', text: message }));
  if (action) el.append(action);
  el.append(
    h('button', { class: 'toast-dismiss', title: 'Dismiss', attrs: { type: 'button', 'aria-label': 'Dismiss' }, on: { click: dismiss } }, icon('close')),
  );
  // Restart the entry transition even when a toast is already showing.
  el.classList.remove('show');
  void el.offsetWidth;
  el.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(dismiss, duration);
}
