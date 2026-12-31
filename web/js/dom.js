// Los textos siempre entran como texto, nunca como HTML: los títulos de
// Archive.org los escribe cualquiera.
export function el(tag, props = {}, ...children) {
  const node = document.createElement(tag);
  for (const [key, value] of Object.entries(props)) {
    if (value == null || value === false) continue;
    if (key.startsWith('on')) node.addEventListener(key.slice(2), value);
    else if (key === 'class') node.className = value;
    else if (key === 'data') Object.assign(node.dataset, value);
    else node.setAttribute(key, value === true ? '' : value);
  }
  node.append(...children.flat().filter(child => child != null && child !== false));
  return node;
}

const PATHS = {
  home: 'M4 11 12 4l8 7v9h-5v-6H9v6H4z',
  album: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18zm0 6.5a2.5 2.5 0 1 0 0 5 2.5 2.5 0 0 0 0-5z',
  list: 'M4 6h16M4 12h10M4 18h7M18 12v7m0-7 3 1.5M18 19a2 2 0 1 1-4 0 2 2 0 0 1 4 0z',
  search: 'M10.5 4a6.5 6.5 0 1 0 0 13 6.5 6.5 0 0 0 0-13zM15.5 15.5 20 20',
  settings: 'M4 7h9m4 0h3M4 17h3m4 0h9M13 7a2 2 0 1 0 4 0 2 2 0 0 0-4 0zM7 17a2 2 0 1 0 4 0 2 2 0 0 0-4 0z',
  artist: 'M12 4a4 4 0 1 0 0 8 4 4 0 0 0 0-8zM4.500 20c0-3.800 3.300-6 7.500-6s7.500 2.200 7.500 6',
  song: 'M9 18V6l10-2v12M9 18a2.500 2.500 0 1 1-5 0 2.500 2.500 0 0 1 5 0zM19 16a2.500 2.500 0 1 1-5 0 2.500 2.500 0 0 1 5 0z',
  play: 'M8 5.5v13l10.5-6.5z', pause: 'M7 5.5h3.5v13H7zM13.5 5.5H17v13h-3.5z',
  prev: 'M7 6v12M18 6.5v11L9.5 12z', next: 'M17 6v12M6 6.5v11l8.5-5.5z',
  shuffle: 'M3 7h3.5c5 0 5 10 10 10H20m-3-3 3 3-3 3M3 17h3.5c1.6 0 2.7-1 3.5-2.3M13 9.3C13.900 8 15 7 16.500 7H20m-3-3 3 3-3 3',
  repeat: 'M17 3l3 3-3 3M4 11V9a3 3 0 0 1 3-3h13M7 21l-3-3 3-3M20 13v2a3 3 0 0 1-3 3H4',
  heart: 'M12 20 4.700 12.700a4.700 4.700 0 0 1 6.600-6.600l.7.7.7-.7a4.700 4.700 0 0 1 6.600 6.600z',
  more: 'M5 12h.01M12 12h.01M19 12h.01', plus: 'M12 5v14M5 12h14', check: 'M5 12.500 10 17 19 7.500',
  close: 'M6 6l12 12M18 6 6 18', down: 'M6 9l6 6 6-6', back: 'M15 5l-7 7 7 7', forward: 'M9 5l7 7-7 7', send: 'M20 4 10 14M20 4l-6 16-4-6-6-4z',
  together: 'M4 14v-2a8 8 0 0 1 16 0v2M4 14h3v6H5a1 1 0 0 1-1-1zM20 14h-3v6h2a1 1 0 0 0 1-1z',
  queue: 'M4 6h16M4 11h16M4 16h8M16 14v6l5-3z', volume: 'M4 9.500v5h3.500L12 18.500v-13L7.500 9.500zM15.500 9a4 4 0 0 1 0 6M18 6.500a8 8 0 0 1 0 11',
  grip: 'M9 6h.01M15 6h.01M9 12h.01M15 12h.01M9 18h.01M15 18h.01',
};
const SVG = 'http://www.w3.org/2000/svg';
export function icon(name) {
  const svg = document.createElementNS(SVG, 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('aria-hidden', 'true');
  svg.setAttribute('class', `icon icon-${name}`);
  const path = document.createElementNS(SVG, 'path');
  path.setAttribute('d', PATHS[name]);
  svg.append(path);
  return svg;
}

export const iconButton = (name, label, onclick, props = {}) =>
  el('button', { type: 'button', ...props, class: `icon-btn ${props.class ?? ''}`, 'aria-label': label, title: label, onclick }, icon(name));
export const button = (label, onclick, { icon: name, ...props } = {}) =>
  el('button', { type: 'button', ...props, class: `btn ${props.class ?? ''}`, onclick }, name && icon(name), label);

export function cover(src, cls = '') {
  if (!src) return el('span', { class: `cover ${cls}` }, icon('album'));
  const image = el('img', { src, alt: '', loading: 'lazy', decoding: 'async', referrerpolicy: 'no-referrer' });
  image.addEventListener('error', () => image.remove());
  return el('span', { class: `cover ${cls}` }, icon('album'), image);
}

export function time(seconds) {
  if (!seconds) return '0:00';
  const total = Math.floor(seconds), h = Math.floor(total / 3600), m = Math.floor(total / 60) % 60;
  return `${h ? `${h}:${String(m).padStart(2, '0')}` : m}:${String(total % 60).padStart(2, '0')}`;
}
export const count = (n, one, many) => `${n} ${n === 1 ? one : many}`;
export function summary(tracks) {
  const minutes = Math.round(tracks.reduce((sum, t) => sum + t.duration, 0) / 60);
  const length = minutes >= 60 ? `${Math.floor(minutes / 60)} h ${minutes % 60} min` : `${minutes} min`;
  return `${count(tracks.length, 'canción', 'canciones')}${minutes && tracks.every(t => t.duration) ? ` · ${length}` : ''}`;
}

let toastTimer;
export function toast(message, action, label = 'Deshacer') {
  const box = document.getElementById('toast');
  const hide = () => box.classList.remove('show');
  box.replaceChildren(el('span', {}, message), action ? button(label, () => { action(); hide(); }, { class: 'link' }) : '');
  box.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(hide, action ? 8000 : 4000);
}

// Menú «⋯». El atributo popover ya cierra con Escape o al tocar fuera.
export function openMenu(anchor, items) {
  document.getElementById('menu')?.remove();
  const menu = el('div', { id: 'menu', class: 'menu', popover: 'auto', role: 'menu' },
    items.filter(Boolean).map(([label, action, cls]) =>
      el('button', { type: 'button', role: 'menuitem', class: cls, onclick: () => { menu.hidePopover(); action(); } }, label)));
  document.body.append(menu);
  menu.showPopover();
  const a = anchor.getBoundingClientRect(), m = menu.getBoundingClientRect();
  menu.style.left = `${Math.max(8, Math.min(a.right - m.width, innerWidth - m.width - 8))}px`;
  menu.style.top = `${a.bottom + m.height + 8 > innerHeight ? Math.max(8, a.top - m.height - 4) : a.bottom + 4}px`;
  const options = [...menu.children];
  menu.addEventListener('keydown', event => {
    const step = { ArrowDown: 1, ArrowUp: -1 }[event.key];
    if (!step) return;
    event.preventDefault();
    options[(options.indexOf(document.activeElement) + step + options.length) % options.length].focus();
  });
  menu.addEventListener('toggle', event => {
    if (event.newState !== 'closed') return;
    if (menu.contains(document.activeElement) || document.activeElement === document.body) anchor.focus();
    menu.remove();
  });
  options[0]?.focus();
}

export function openDialog(title, build) {
  const close = () => dialog.close();
  const dialog = el('dialog', { class: 'dialog', 'aria-label': title, onclose: () => dialog.remove() },
    el('header', {}, el('h2', {}, title), iconButton('close', 'Cerrar', close)));
  dialog.append(...[build(close)].flat());
  dialog.addEventListener('click', event => { if (event.target === dialog) close(); });
  document.body.append(dialog);
  dialog.showModal();
}
