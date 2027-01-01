import { identifierOf, parseIdentifier } from './archive.js';
import { cover, el, icon, iconButton, openMenu, time, toast } from './dom.js';
import { Knob } from './knob.js';
import { GENRES } from './genre.js';
import { AVATARS } from './mascot-avatar.js';
import { MascotCompanion } from './mascot-companion.js';
import { Player } from './player.js';
import { api, Live } from './live.js';
import { PROFILES, request as call, Store } from './store.js';
import { palette, VARS } from './theme.js';
import { artistLinks, createViews } from './views.js';

const $ = id => document.getElementById(id);
const store = new Store();
const player = new Player($('audio'), $('audio-next'));
const main = $('main');
const nowBuddy = el('div', { class: 'buddy now-buddy', data: { mood: 'sleep' } });
const mascot = new MascotCompanion($('buddy'), nowBuddy);
const mascotOf = key => { const { mascot: name } = store.settingsOf(key); return Object.hasOwn(AVATARS, name) ? name : 'pinguino'; };

// Colores y crossfade del perfil activo. «draft» muestra un color antes de guardarlo.
function applySettings(draft = {}) {
  const settings = { ...store.settingsOf(), ...draft }, root = document.documentElement;
  const colors = palette({ ...settings, theme: store.prefs.theme });
  root.dataset.theme = colors?.scheme ?? store.prefs.theme;
  for (const name of VARS) { if (colors?.vars[name]) root.style.setProperty(name, colors.vars[name]); else root.style.removeProperty(name); }
  player.crossfade = settings.crossfade === true ? Math.min(12, Math.max(1, Number(settings.fadeSeconds) || 6)) : 0;
}
mascot.setAvatar('pinguino');
const coverOf = track => store.coverOf(track);
player.coverOf = coverOf;
const live = new Live(player, () => store.profile, coverOf);
const { views, presenceCards, inboxSection, newPlaylist, trackMenu, favoriteButton, genreDialog } =
  createViews({ store, player, live, chooseProfile, applySettings, refresh: () => render() });

/* ---------- Navegación ---------- */
const SECTIONS = [['inicio', 'Inicio', 'home'], ['albumes', 'Álbumes', 'album'], ['artistas', 'Artistas', 'artist'], ['canciones', 'Canciones', 'song'], ['playlists', 'Playlists', 'list'], ['explorar', 'Explorar', 'search']];
const PARENT = { resumen: 'inicio', album: 'albumes', artista: 'artistas', playlist: 'playlists', favoritas: 'playlists', archivo: 'explorar' };
const scrolls = new Map();
let shown = '', request = new AbortController();

function route() {
  const [path, query] = location.hash.replace(/^#\/?/, '').split('?');
  const [name, ...rest] = path.split('/');
  let id = rest.join('/');
  try { id = decodeURIComponent(id); } catch { /* se usa tal cual */ }
  return { name: Object.hasOwn(views, name) ? name : 'inicio', id, params: new URLSearchParams(query) };
}

async function render() {
  if (!store.loaded) return;
  const { name, id, params } = route();
  const navigated = shown !== location.hash;
  shown = location.hash;
  request.abort();
  const { signal } = request = new AbortController();
  $('search').value = name === 'explorar' ? params.get('q') ?? '' : '';
  renderNav(PARENT[name] ?? name);

  let content = views[name](id, params, signal);
  if (content instanceof Promise) {
    if (navigated) main.replaceChildren(el('p', { class: 'loading', role: 'status' }, 'Cargando desde Archive.org…'));
    try { content = await content; } catch (error) {
      if (signal.aborted) return;
      content = [el('h1', { tabindex: -1 }, 'No se pudo abrir'), el('p', { class: 'lead' }, 'Archive.org no respondió o la publicación no existe.'),
        el('button', { type: 'button', class: 'btn primary', onclick: render }, 'Reintentar')];
    }
    if (signal.aborted) return;
  }
  const scroll = navigated ? scrolls.get(location.hash) ?? 0 : main.scrollTop;
  main.replaceChildren(...content.flat().filter(Boolean));
  main.scrollTop = scroll;
  const title = main.querySelector('h1')?.textContent;
  if (name === 'inicio') markSeen();
  document.title = title ? `${title} · Peysu.fy` : 'Peysu.fy';
  if (navigated && document.activeElement !== $('search')) main.querySelector('h1')?.focus({ preventScroll: true });
  markCurrent();
}

function renderNav(active) {
  const items = list => list.map(([name, label, symbol]) =>
    el('a', { href: `#/${name}`, 'aria-current': name === active ? 'page' : null }, icon(symbol), el('span', {}, label)));
  $('nav').replaceChildren(...items(SECTIONS));
  // En el celular se explora desde el buscador de arriba.
  $('tabbar').replaceChildren(...items(SECTIONS.filter(([name]) => name !== 'explorar')));
  $('side-playlists').replaceChildren(
    ...[['#/favoritas', 'Favoritas'], ...store.playlists.map(p => [`#/playlist/${encodeURIComponent(p.id)}`, p.name])]
      .map(([href, label]) => el('a', { href, 'aria-current': location.hash === href ? 'page' : null }, label)));
  renderPeople();
}

/* ---------- Perfiles y actividad en vivo ---------- */
function chooseProfile(profile) {
  if (profile === store.profile) return;
  live.unfollow();
  live.leave();
  store.setProfile(profile);
  live.announce();
  void live.poll();
  toast(`Ahora escuchas como ${PROFILES[profile]}`);
}

const avatar = key => el('span', { class: `avatar ${live.of(key).status} drawn ${mascotOf(key)}-bg`, 'aria-hidden': 'true' },
  AVATARS[mascotOf(key)].face());

function renderPeople() {
  const box = $('people-side');
  replaceKeepingFocus(box, ...Object.entries(PROFILES).map(([key, name]) => {
    const now = live.of(key), mine = key === store.profile;
    const line = now.status === 'playing' ? now.track.title : now.status === 'paused' ? `En pausa: ${now.track.title}` : live.online ? 'Sin actividad' : 'Sin conexión';
    return el('button', { type: 'button', 'aria-pressed': String(mine), title: mine ? 'Tu perfil' : `Usar el perfil de ${name}`, data: { key }, onclick: () => chooseProfile(key) },
      avatar(key), el('span', { class: 'track-text' }, el('strong', {}, name, mine && el('em', {}, 'Tú')), el('small', {}, line)));
  }));
  $('profile-button').replaceChildren(store.profile ? avatar(store.profile) : icon('settings'));
  const cards = $('people');
  if (cards) replaceKeepingFocus(cards, ...presenceCards());
  renderSession();
}
live.addEventListener('change', renderPeople);
live.addEventListener('session', event => { renderPeople(); if (event.detail) toast(event.detail); });

function renderSession() {
  const guest = Object.keys(PROFILES).find(key => key !== store.profile && live.of(key).following === store.profile);
  const box = $('session');
  // La barra de progreso también lleva al muñequito.
  if (mascot.setAvatar(mascotOf(store.profile), live.following || guest ? mascotOf(live.following || guest) : '')) renderPlayer();
  box.hidden = !live.following && !guest;
  if (box.hidden) return;
  replaceKeepingFocus(box, icon('together'), el('span', {}, live.following ? `Escuchando con ${PROFILES[live.following]}` : `${PROFILES[guest]} escucha contigo`),
    live.following ? el('button', { type: 'button', class: 'btn link', data: { key: 'leave' }, onclick: () => live.unfollow('Saliste de la sesión') }, 'Salir') : '');
}

/* ---------- Canciones recibidas ---------- */
const unseen = () => (live.inboxOf === store.profile ? live.inbox.filter(share => !share.seen).length : 0);
function markSeen() {
  if (!unseen() || document.hidden || !document.hasFocus()) return;
  api('share/seen', { profile: store.profile }).then(() => live.poll(), () => { /* se reintenta al volver a Inicio */ });
}
live.addEventListener('inbox', event => {
  const [share] = event.detail;
  if (share) mascot.deliver(mascotOf(Object.keys(PROFILES).find(key => key !== store.profile)));
  if (share) toast(`Te enviaron «${share.track.title}»`, () => player.play([share.track]), 'Escuchar');
  $('inbox')?.replaceChildren(inboxSection());
  document.body.classList.toggle('has-mail', unseen() > 0);
  if (route().name === 'inicio') setTimeout(markSeen, 3000);
});

// Alimenta el resumen mensual.
player.addEventListener('listened', event => {
  if (!store.profile) return;
  const { id: trackId, title, artist } = event.detail;
  fetch('/api/v12/history', {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ profile: store.profile, id: crypto.randomUUID(), trackId, title, artist }),
  }).catch(() => { /* sin conexión: esta reproducción no se cuenta */ });
});
$('profile-button').addEventListener('click', event => openMenu(event.currentTarget, [
  ...Object.entries(PROFILES).map(([key, name]) => [key === store.profile ? `${name} (tú)` : `Cambiar a ${name}`, () => chooseProfile(key)]),
  ['Ajustes', () => { location.hash = '#/ajustes'; }],
]));

// La primera vez hay que elegir perfil: de él dependen favoritas y actividad.
function askProfile() {
  const dialog = el('dialog', { class: 'dialog who', 'aria-labelledby': 'who-title', oncancel: event => event.preventDefault() },
    el('h2', { id: 'who-title' }, '¿Quién está escuchando?'),
    el('div', {}, Object.entries(PROFILES).map(([key, name]) => el('button', { type: 'button', onclick: () => { dialog.close(); dialog.remove(); store.setProfile(key); } }, avatar(key), name))));
  document.body.append(dialog);
  dialog.showModal();
}

// Tocadiscos: la portada es el disco. El brazo avanza con la canción.
function turntable(src) {
  const box = el('span', { class: 'turntable', 'aria-hidden': 'true' }, el('span', { class: 'disc' }, cover(src)));
  box.insertAdjacentHTML('beforeend', '<svg viewBox="0 0 108 80"><g class="tonearm"><path d="M94 6v44l-5 9"/><path class="head" d="m90.500 56-4.500 8.500"/><path class="weight" d="M94 3v5"/></g><circle cx="94" cy="14" r="5.500"/><circle class="led" cx="100" cy="72.500" r="1.200"/></svg>');
  return box;
}

main.addEventListener('scroll', () => scrolls.set(shown, main.scrollTop), { passive: true });
addEventListener('hashchange', render);
store.addEventListener('unsaved', () => toast('Sin conexión: tus cambios se guardarán al recuperarla. No cierres la página.'));
store.addEventListener('saved', () => toast('Cambios guardados'));
store.addEventListener('rejected', event => toast(event.detail || 'No se pudo guardar.'));
store.addEventListener('auth', () => askKey());
store.addEventListener('durations', () => {
  for (const row of main.querySelectorAll('.track')) {
    const { duration } = store.track(row.dataset.track) ?? {};
    if (duration) row.querySelector('.duration').textContent = time(duration);
  }
});
store.addEventListener('favorite', () => mascot.react('love'));
live.addEventListener('library', event => void store.sync(event.detail));
store.addEventListener('change', event => {
  applySettings();
  renderPeople();
  if (event.detail.structural || route().name === 'favoritas') void render();
  if (event.detail.structural) {
    // Lo que ya está en la cola toma los nombres editados.
    for (const { track } of player.queue.items) {
      const saved = store.track(track.id);
      if (saved) Object.assign(track, { title: saved.title, artist: saved.artist, pinned: saved.pinned });
    }
    renderPlayer();
  }
  for (const node of document.querySelectorAll('[data-fav]')) {
    const on = store.isFavorite(node.dataset.fav);
    node.setAttribute('aria-pressed', String(on));
    node.title = on ? 'Quitar de favoritas' : 'Añadir a favoritas';
    node.setAttribute('aria-label', node.title);
  }
});

$('search-form').addEventListener('submit', event => {
  event.preventDefault();
  const value = $('search').value.trim();
  const id = parseIdentifier(value);
  location.hash = id ? `#/archivo/${encodeURIComponent(id)}` : value ? `#/explorar?q=${encodeURIComponent(value)}` : '#/explorar';
});
$('add-playlist').addEventListener('click', () => newPlaylist());

/* ---------- Reproductor: barra inferior y pantalla completa ---------- */
const REPEAT = { off: 'Repetir: no', all: 'Repetir: todo', one: 'Repetir: esta canción' };

function transport() {
  const { queue } = player;
  const label = player.playing ? 'Pausar' : 'Reproducir';
  return el('div', { class: 'transport' },
    iconButton('shuffle', 'Aleatorio', () => player.toggleShuffle(), { class: 'minor', 'aria-pressed': String(queue.shuffled), data: { key: 'shuffle' } }),
    iconButton('prev', 'Anterior', () => player.previous(), { data: { key: 'prev' } }),
    iconButton(player.playing ? 'pause' : 'play', label, () => player.toggle(), { class: `main-play${player.loading ? ' busy' : ''}`, data: { key: 'play' } }),
    iconButton('next', 'Siguiente', () => player.next(), { data: { key: 'next' } }),
    iconButton('repeat', REPEAT[queue.repeat], () => player.cycleRepeat(), { class: `minor${queue.repeat === 'one' ? ' one' : ''}`, 'aria-pressed': String(queue.repeat !== 'off'), data: { key: 'repeat' } }));
}
const seekBar = () => el('div', { class: 'seek' }, el('span', { class: 'elapsed' }, '0:00'),
  el('div', { class: 'line-box' }, mascot.trackNodes(),
    el('input', { type: 'range', min: 0, max: 1000, value: 0, class: 'seek-input', 'aria-label': 'Posición', data: { key: 'seek' }, oninput: event => player.seek(event.target.value / 1000 * player.duration) })),
  el('span', { class: 'total' }, '0:00'));

// Al redibujar, el foco del teclado vuelve al mismo control.
function replaceKeepingFocus(box, ...nodes) {
  const key = box.contains(document.activeElement) ? document.activeElement.dataset.key : null;
  box.replaceChildren(...nodes);
  if (key) box.querySelector(`[data-key="${key}"]`)?.focus();
}

const albumLink = track => el('a', { class: 'go', href: `#/${store.album(track.albumId) ? 'album' : 'archivo'}/${encodeURIComponent(store.album(track.albumId) ? track.albumId : identifierOf(track.url) || track.albumId)}`, title: 'Ir al álbum' }, track.title);

let shownTrack = '', playedId = '';
function renderPlayer() {
  const track = player.current;
  document.body.classList.toggle('has-player', Boolean(track));
  if (!track) return;
  const art = coverOf(track), key = JSON.stringify([track.id, art, store.profile, Boolean(store.album(track.albumId)), store.genreOf(track), track.title, track.artist]);
  if (shownTrack !== key) {
    shownTrack = key;
    $('deck-open').replaceChildren(turntable(art));
    $('deck-open').setAttribute('aria-label', `Abrir reproductor: ${track.title}, de ${track.artist}`);
    $('deck-info').replaceChildren(el('span', { class: 'track-text' }, el('strong', {}, albumLink(track)), el('small', {}, artistLinks(track.artist))), favoriteButton(track));
    $('bar-meta').replaceChildren(turntable(art), el('span', { class: 'track-text' }, el('strong', {}, track.title), el('small', {}, track.artist)));
    $('bar-meta').setAttribute('aria-label', `Abrir reproductor: ${track.title}, de ${track.artist}`);
    $('bar-fav').replaceChildren(favoriteButton(track));
    $('now-main').replaceChildren(el('div', { class: 'now-art' }, cover(art, 'large'), nowBuddy),
      el('div', { class: 'now-title' }, el('div', { class: 'track-text' }, el('h2', {}, albumLink(track)), el('p', {}, artistLinks(track.artist))), favoriteButton(track),
        iconButton('more', 'Más opciones', event => openMenu(event.currentTarget, trackMenu(track).slice(2).map(item => item && [item[0], () => { void closeNow(); item[1](); }])))),
      el('button', { type: 'button', class: 'genre', title: 'Cambiar el género', onclick: () => genreDialog(track) }, `Género: ${GENRES[store.genreOf(track)]}`));
  }
  document.body.classList.toggle('spinning', player.playing && !player.loading);
  mascot.update({ isPlaying: player.playing, genre: store.genreOf(track) });
  if (playedId !== track.id) { if (playedId) mascot.react('hop'); playedId = track.id; }
  replaceKeepingFocus($('bar-controls'), transport(), seekBar());
  replaceKeepingFocus($('now-controls'), seekBar(), transport());
  renderQueue();
  updateTime();
  markCurrent();
}

function renderQueue() {
  const { upcoming } = player.queue, box = $('queue');
  // Pausar o quitar una canción no mueve la lista; cambiar de canción la lleva al inicio.
  const scroll = box.dataset.track === player.current?.id ? box.scrollTop : 0;
  box.dataset.track = player.current?.id ?? '';
  box.replaceChildren(el('h3', {}, 'A continuación'), upcoming.length
    ? el('ol', { class: 'queue-list' }, upcoming.slice(0, 200).map(({ key, track }) => el('li', {}, cover(coverOf(track), 'tiny'),
      el('button', { type: 'button', class: 'track-text', onclick: () => player.jump(key) }, el('strong', {}, track.title), el('small', {}, track.artist)),
      iconButton('close', `Quitar ${track.title} de la cola`, () => player.removeFromQueue(key)))))
    : el('p', { class: 'lead' }, 'No hay más canciones en la cola.'));
  box.scrollTop = scroll;
}

function updateTime() {
  const { duration } = player, at = player.audio.currentTime;
  const progress = duration ? at / duration : 0;
  for (const node of document.querySelectorAll('.elapsed')) node.textContent = time(at);
  for (const node of document.querySelectorAll('.total')) node.textContent = time(duration);
  for (const node of document.querySelectorAll('.seek-input')) {
    node.value = progress * 1000;
    node.style.setProperty('--fill', `${progress * 100}%`);
    node.setAttribute('aria-valuetext', `${time(at)} de ${time(duration)}`);
  }
  mascot.update({ progress: progress * 100, isPlaying: player.playing });
  for (const id of ['bar', 'deck']) $(id).style.setProperty('--progress', progress);
}

function markCurrent() {
  for (const row of main.querySelectorAll('.track')) {
    const current = row.dataset.track === player.current?.id;
    row.classList.toggle('current', current);
    row.classList.toggle('playing', current && player.playing);
    if (current) row.setAttribute('aria-current', 'true'); else row.removeAttribute('aria-current');
  }
}

player.addEventListener('change', renderPlayer);
player.addEventListener('time', updateTime);
player.addEventListener('fail', event => toast(`No se pudo reproducir «${event.detail?.title}». Prueba con otra canción.`));

const openNow = () => { if (player.current && !$('now').open) $('now').showModal(); };
// Baja suavemente antes de cerrarse.
async function closeNow() {
  const dialog = $('now');
  if (!dialog.open || dialog.classList.contains('closing')) return;
  dialog.classList.add('closing');
  const finished = Promise.allSettled(dialog.getAnimations().map(animation => animation.finished));
  await Promise.race([finished, new Promise(resolve => setTimeout(resolve, 500))]);
  dialog.classList.remove('closing');
  dialog.close();
}
$('now').addEventListener('cancel', event => { event.preventDefault(); void closeNow(); });
$('bar-meta').addEventListener('click', openNow);
$('deck-open').addEventListener('click', openNow);
$('open-queue').append(icon('queue'));
$('open-queue').addEventListener('click', () => { openNow(); $('queue').scrollIntoView({ block: 'nearest' }); });
$('close-now').append(icon('down'));
$('close-now').addEventListener('click', closeNow);
$('now-main').addEventListener('click', event => { if (event.target.closest('a')) void closeNow(); });
$('add-playlist').append(icon('plus'));
for (const node of document.querySelectorAll('.settings-link')) node.prepend(icon('settings'));
$('search-form').prepend(icon('search'));
new Knob($('volume'), (value, max) => {
  player.setVolume(value / max);
  document.body.classList.toggle('eleven', value === max);
  mascot.update({ volume: value / max * 100 });
});

/* ---------- Atajos: los mismos de la versión actual ---------- */
addEventListener('keydown', event => {
  if (event.ctrlKey || event.metaKey || event.altKey || event.target.closest('input, select, textarea, [popover], .dialog')) return;
  if (event.key === ' ' && event.target.closest('button, a')) return;
  const action = {
    ' ': () => player.toggle(), n: () => player.next(), b: () => player.previous(),
    f: () => player.current && void store.toggleFavorite(player.current),
    q: () => ($('now').open ? closeNow() : openNow()), '/': () => $('search').focus(),
  }[event.key.toLowerCase()];
  if (action) { event.preventDefault(); action(); }
});

applySettings();

// La clave privada abre la sesión de este equipo durante 7 días.
function askKey() {
  if (document.querySelector('.login')) return;
  const error = el('p', { class: 'error', role: 'alert' });
  const dialog = el('dialog', { class: 'dialog login', 'aria-labelledby': 'login-title', oncancel: event => event.preventDefault() },
    el('h2', { id: 'login-title' }, 'Entrar en Peysu.fy'),
    el('form', {
      onsubmit: async event => {
        event.preventDefault();
        const submit = event.target.querySelector('.primary');
        submit.disabled = true;
        error.textContent = '';
        try {
          await call('/api/login', { method: 'POST', body: { key: new FormData(event.target).get('key').trim() } });
          dialog.close();
          dialog.remove();
          void start();
        } catch (problem) { error.textContent = problem.status ? problem.message : 'Sin conexión. Inténtalo de nuevo.'; }
        submit.disabled = false;
      },
    },
    el('label', { for: 'key' }, 'Clave privada'),
    el('input', { id: 'key', name: 'key', type: 'password', required: true, autocomplete: 'current-password', autofocus: true }), error,
    el('footer', {}, el('button', { class: 'btn primary' }, 'Entrar'))));
  document.body.append(dialog);
  dialog.showModal();
}

async function start() {
  try { await store.load(); } catch (error) {
    if (error.status === 401) { main.replaceChildren(); return askKey(); }
    main.replaceChildren(el('div', { class: 'empty' }, el('h1', { tabindex: -1 }, 'No se pudo abrir tu biblioteca'), el('p', {}, error.status ? error.message : 'Revisa tu conexión.'),
      el('button', { type: 'button', class: 'btn primary', onclick: start }, 'Reintentar')));
    return;
  }
  void store.flush();
  void live.poll();
  if (!store.profile) askProfile();
  void store.fillDurations();
}
main.replaceChildren(el('p', { class: 'loading', role: 'status' }, 'Abriendo tu biblioteca…'));
await start();
