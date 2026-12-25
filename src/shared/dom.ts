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

const ICON_NAMES = ['chevron', 'close', 'plus', 'tag', 'pin', 'audio', 'muted', 'sleep', 'globe', 'gear', 'grip', 'up', 'down', 'search'] as const;

export type IconName = (typeof ICON_NAMES)[number];

/**
 * A 16px icon as a single element. The shapes live in base.css (`.i-<name>`),
 * drawn as a mask filled with the current text colour. Pass `label` for an
 * icon that conveys state on its own (it becomes the tooltip and accessible name).
 */
export function icon(name: IconName, className = '', label?: string): HTMLSpanElement {
  return h('span', {
    class: `icon i-${name} ${className}`.trim(),
    title: label,
    attrs: label ? { role: 'img', 'aria-label': label } : { 'aria-hidden': 'true' },
  });
}

/**
 * Delays `fn` until calls have stopped for `ms`. With `maxWait`, a steady
 * stream of calls still gets through at least that often.
 */
export function debounce<A extends unknown[]>(fn: (...args: A) => void, ms: number, maxWait?: number): (...args: A) => void {
  let timer: ReturnType<typeof setTimeout> | undefined;
  let firstCall = 0;
  return (...args: A) => {
    const now = Date.now();
    if (!firstCall) firstCall = now;
    const wait = maxWait === undefined ? ms : Math.min(ms, Math.max(0, firstCall + maxWait - now));
    clearTimeout(timer);
    timer = setTimeout(() => {
      firstCall = 0;
      fn(...args);
    }, wait);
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
