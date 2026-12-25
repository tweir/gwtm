import { h } from './dom';

let closeCurrent: (() => void) | undefined;

/** Closes whichever popover menu is open, if any. */
export function closeMenu(): void {
  closeCurrent?.();
}

/**
 * Shows `content` as a popover anchored under `anchor` (flipped/shifted to stay
 * on screen). It closes on outside click, Escape, scroll or resize. Only one
 * menu is open at a time.
 */
export function openMenu(anchor: HTMLElement, content: (Node | null)[], className = ''): HTMLElement {
  closeMenu();
  const menu = h('div', { class: `menu ${className}`.trim(), attrs: { role: 'menu' } }, ...content);
  document.body.append(menu);

  const a = anchor.getBoundingClientRect();
  const m = menu.getBoundingClientRect();
  // Align to whichever edge of the anchor keeps the menu nearer the middle of the page.
  const preferred = a.left + a.width / 2 < window.innerWidth / 2 ? a.left : a.right - m.width;
  const left = Math.max(8, Math.min(preferred, window.innerWidth - m.width - 8));
  const below = a.bottom + 4;
  const top = below + m.height > window.innerHeight - 8 ? Math.max(8, a.top - m.height - 4) : below;
  menu.style.left = `${left}px`;
  menu.style.top = `${top}px`;

  const controller = new AbortController();
  const { signal } = controller;
  closeCurrent = () => {
    controller.abort();
    menu.remove();
    closeCurrent = undefined;
  };
  const close = closeCurrent;
  document.addEventListener(
    'mousedown',
    (e) => {
      if (!menu.contains(e.target as Node)) close();
    },
    { signal, capture: true },
  );
  document.addEventListener(
    'keydown',
    (e) => {
      if (e.key !== 'Escape') return;
      e.stopPropagation();
      close();
      if (anchor.isConnected) anchor.focus();
    },
    { signal, capture: true },
  );
  window.addEventListener('resize', close, { signal });
  window.addEventListener(
    'scroll',
    (e) => {
      if (!menu.contains(e.target as Node)) close();
    },
    { signal, capture: true },
  );

  menu.querySelector<HTMLElement>('button, input')?.focus();
  return menu;
}
