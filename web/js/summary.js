import { api } from './live.js';
import { button, count, cover, el, iconButton } from './dom.js';
import { PROFILES } from './store.js';

const monthName = date => date.toLocaleDateString('es', { month: 'long', year: 'numeric' });
const code = date => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`;

export async function summaryView(params, { store, coverById, playById }) {
  const now = new Date();
  const [, year, month] = params.get('mes')?.match(/^(\d{4})-(0[1-9]|1[0-2])$/) ?? [];
  const from = year ? new Date(+year, month - 1, 1) : new Date(now.getFullYear(), now.getMonth(), 1);
  const shift = n => new Date(from.getFullYear(), from.getMonth() + n, 1);
  const { profiles, common, commonTotal } = await api(`stats?from=${+from}&to=${+shift(1)}`);
  const go = date => { location.hash = `#/resumen?mes=${code(date)}`; };

  const song = (track, detail) => el('li', {}, cover(coverById(track.id), 'tiny'),
    el('span', { class: 'track-text' }, el('strong', {}, track.name), el('small', {}, track.artist)),
    el('small', { class: 'plays' }, detail),
    iconButton('play', `Reproducir ${track.name}`, () => playById(track.id)));

  const column = key => {
    const { plays, songs, artists, tracks } = profiles[key];
    return el('section', { class: 'month-person' },
      el('h2', {}, PROFILES[key], key === store.profile && el('em', {}, 'Tú')),
      plays ? [
        el('p', { class: 'lead' }, `${count(plays, 'reproducción', 'reproducciones')} · ${count(songs, 'canción distinta', 'canciones distintas')}`),
        el('h3', {}, 'Artistas'),
        el('ol', { class: 'ranking' }, artists.map(a => el('li', {}, el('strong', {}, a.name), el('small', { class: 'plays' }, count(a.plays, 'vez', 'veces'))))),
        el('h3', {}, 'Canciones'),
        el('ol', { class: 'ranking songs' }, tracks.map(t => song(t, count(t.plays, 'vez', 'veces')))),
      ] : el('p', { class: 'lead' }, 'Sin reproducciones este mes.'));
  };

  const names = Object.keys(PROFILES);
  return [
    el('div', { class: 'heading' }, el('h1', { tabindex: -1 }, `Resumen de ${monthName(from)}`),
      el('div', { class: 'month-nav' }, iconButton('back', `Ver ${monthName(shift(-1))}`, () => go(shift(-1))),
        iconButton('forward', `Ver ${monthName(shift(1))}`, () => go(shift(1)), { disabled: shift(1) > now }))),
    el('div', { class: 'month' }, names.map(column)),
    el('section', {}, el('div', { class: 'section-title' }, el('h2', {}, 'En común'), commonTotal > 0 && el('small', {}, count(commonTotal, 'canción', 'canciones'))),
      common.length ? el('ol', { class: 'ranking songs' }, common.map(t => song(t, names.map(key => `${PROFILES[key]} ${t[key]}`).join(' · '))))
        : el('p', { class: 'lead' }, 'Todavía no han escuchado la misma canción este mes.')),
    el('p', { class: 'lead note' }, 'Una canción cuenta tras 30 segundos, o a la mitad si es más corta.'),
    button('Volver al inicio', () => { location.hash = '#/inicio'; }),
  ];
}
