/** Behaviour every page shares: the menu, and the light that follows the pointer along a panel's edge. */

const open = () => document.querySelector<HTMLDetailsElement>('details.menu[open]');
const close = (menu: HTMLDetailsElement, refocus = true) => {
  menu.open = false;
  if (refocus) menu.querySelector('summary')?.focus();
};

// A summary that is toggled does not bubble, so this listens on the way down.
document.addEventListener(
  'toggle',
  (e) => {
    const menu = e.target as HTMLElement;
    if (!(menu instanceof HTMLDetailsElement) || !menu.classList.contains('menu')) return;
    menu.querySelector('summary')!.setAttribute('aria-expanded', String(menu.open));
    document.documentElement.classList.toggle('locked', menu.open && innerWidth < 640);
    if (menu.open) menu.querySelector<HTMLElement>('.menu-panel a, .menu-panel button')?.focus();
  },
  true,
);

document.addEventListener('click', (e) => {
  const menu = open();
  if (!menu) return;
  const inside = menu.contains(e.target as Node);
  const picked = (e.target as Element).closest('.menu-panel :is(a, button)');
  if (!inside || picked) close(menu, !inside);
});

document.addEventListener('keydown', (e) => {
  const menu = open();
  if (!menu) return;
  if (e.key === 'Escape') return close(menu);
  if (e.key !== 'Tab') return;
  const stops = [...menu.querySelectorAll<HTMLElement>('summary, .menu-panel a, .menu-panel button')];
  const first = stops[0]!;
  const last = stops.at(-1)!;
  if (e.shiftKey && document.activeElement === first) last.focus();
  else if (!e.shiftKey && document.activeElement === last) first.focus();
  else return;
  e.preventDefault();
});

if (matchMedia('(hover: hover)').matches)
  document.addEventListener(
    'pointermove',
    (e) => {
      const box = (e.target as Element).closest?.<HTMLElement>('.panel, .card');
      if (!box) return;
      const r = box.getBoundingClientRect();
      box.style.setProperty('--mx', `${e.clientX - r.left}px`);
      box.style.setProperty('--my', `${e.clientY - r.top}px`);
    },
    { passive: true },
  );

/** Pages of text carry one Back link. It returns to the page before, when that page was part of Gateside. */
try {
  const key = 'gateside.before';
  const before = sessionStorage.getItem(key);
  addEventListener('pagehide', () => sessionStorage.setItem(key, location.pathname));
  const back = document.querySelector<HTMLAnchorElement>('[data-back]');
  if (back && before && before !== location.pathname && history.length > 1) {
    back.querySelector('span')!.textContent = 'Back';
    back.addEventListener('click', (e) => {
      e.preventDefault();
      history.back();
    });
  }
} catch {
  // Without storage the link still goes to the start.
}

export {};
