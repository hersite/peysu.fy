import { identifierOf, loadItem, search, thumbUrl } from './archive.js';
import { artistKey, GENRES, mainArtist, splitArtists } from './genre.js';
import { artistsOf } from './library.js';
import { api } from './live.js';
import { AVATARS } from './mascot-avatar.js';
import { summaryView } from './summary.js';
import { button, count, cover, el, icon, iconButton, openDialog, openMenu, summary, time, toast } from './dom.js';
import { PROFILES, request } from './store.js';

const link = (type, id) => `#/${type}/${encodeURIComponent(id)}`;
const plain = value => value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

// Cada artista lleva a su búsqueda: "Ana, Luis feat. Eva" son tres enlaces.
export function artistLinks(artist) {
  if (/^(varios artistas|various artists|artista desconocido)$/i.test(artist)) return [artist];
  return splitArtists(artist).flatMap((name, i) => [
    i > 0 && ', ',
    el('a', { class: 'go', href: `#/explorar?q=${encodeURIComponent(name)}`, title: `Buscar ${name}` }, name),
  ]);
}
const heading = (title, ...extra) => el('div', { class: 'heading' }, el('h1', { tabindex: -1 }, title), ...extra);
const empty = (title, message, action) => el('div', { class: 'empty' }, el('h2', {}, title), el('p', {}, message), action);
const skeleton = n => el('div', { class: 'grid', 'aria-hidden': 'true' }, Array.from({ length: n }, () => el('div', { class: 'card ghost' }, el('span', { class: 'cover' }), el('i'), el('i'))));

export function createViews({ store, player, live, chooseProfile, applySettings, refresh }) {
  const play = (tracks, start, context) => { player.play(tracks, start); store.remember(context); };

  // fields: [nombre, etiqueta, valor, atributos u opciones del selector]
  function formDialog(title, fields, action, note) {
    openDialog(title, close => el('form', {
      onsubmit: event => {
        event.preventDefault();
        const values = Object.fromEntries([...new FormData(event.target)].map(([key, value]) => [key, value.trim()]));
        const blank = [...event.target.elements].find(input => input.required && !input.value.trim());
        if (blank) { blank.value = ''; blank.reportValidity(); return; }
        close();
        action(values);
      },
    },
    fields.map(([name, label, value, extra = {}], i) => el('div', { class: 'field' }, el('label', { for: `field-${name}` }, label),
      Array.isArray(extra) ? el('select', { id: `field-${name}`, name }, extra.map(([key, text]) => el('option', { value: key, selected: key === value }, text)))
        : el('input', { id: `field-${name}`, name, value, maxlength: 200, required: true, autocomplete: 'off', autofocus: i === 0, ...extra, options: null, list: extra.options && `list-${name}` }),
      extra.options && el('datalist', { id: `list-${name}` }, extra.options.map(option => el('option', { value: option }))))),
    note && el('p', { class: 'hint' }, note),
    el('footer', {}, button('Cancelar', close), el('button', { class: 'btn primary' }, 'Guardar'))));
  }
  const nameDialog = (title, value, action) => formDialog(title, [['name', 'Nombre', value, { maxlength: 80 }]], ({ name }) => action(name));

  function editTrackDialog(track) {
    const auto = GENRES[store.genreOf({ ...track, id: '', pinned: '' })];
    formDialog('Editar canción', [['title', 'Nombre', track.title], ['artist', 'Artista', track.artist],
      ['ownGenre', 'Género', track.pinned, [['', `Automático (${auto})`], ...Object.entries(GENRES)]]],
    change => toast('Canción actualizada', store.editTrack(track.id, change)), 'Si son varios artistas, sepáralos con comas. El cambio se ve en los dos perfiles.');
  }
  const editAlbumDialog = ({ id, title, artist, year }) => formDialog('Editar álbum',
    [['name', 'Nombre', title], ['artist', 'Artista', artist], ['year', 'Año (opcional)', year, { required: false, maxlength: 4, inputmode: 'numeric', pattern: '[0-9]{4}', title: 'Cuatro números, por ejemplo 2004' }]],
    change => toast('Álbum actualizado', store.editAlbum(id, change)), 'Las canciones que tenían el mismo artista que el álbum también cambian. Se ve en los dos perfiles.');

  const ownerLabel = owner => (!owner ? 'Para los dos' : owner === store.profile ? `Solo para mí (${PROFILES[owner]})` : `Solo para ${PROFILES[owner]}`);
  const scope = owner => (owner ? `solo para ${PROFILES[owner]}` : 'para los dos');

  function ownerDialog(title, owners, action, current) {
    openDialog(title, close => el('div', { class: 'choices' }, owners.map(owner => el('button', {
      type: 'button', 'aria-pressed': current === undefined ? null : String(owner === current), onclick: () => { close(); action(owner); },
    }, icon(owner ? 'heart' : 'together'), el('span', {}, el('strong', {}, ownerLabel(owner)), owner === current && el('small', {}, 'Ahora está así'))))));
  }
  // Al añadir algo nuevo se elige para quién; lo ya guardado no pregunta.
  const chooseOwner = (tracks, action) => (tracks.every(t => store.isSaved(t)) ? action('')
    : ownerDialog('¿Para quién la guardas?', ['', store.profile], action));
  const changeOwner = (tracks, name) => ownerDialog(`¿Quién tiene «${name}»?`, ['', ...Object.keys(PROFILES)], owner => {
    store.setOwner(tracks.map(t => t.id), owner);
    toast(`«${name}» ahora está ${scope(owner)}`);
  }, tracks.every(t => t.owner === tracks[0].owner) ? tracks[0].owner : null);

  const newPlaylist = (tracks = [], owner = '') => nameDialog('Nueva playlist', '', name => {
    const playlist = store.createPlaylist(name, tracks, owner);
    if (tracks.length) toast(`Añadido a «${name}»`); else location.hash = link('playlist', playlist.id);
  });

  const addDialog = tracks => chooseOwner(tracks, owner => {
    openDialog('Añadir a playlist', close => [
      button('Nueva playlist', () => { close(); newPlaylist(tracks, owner); }, { icon: 'plus', class: 'wide' }),
      el('div', { class: 'choices' }, store.playlists.map(p => el('button', {
        type: 'button',
        onclick: () => {
          close();
          const added = store.addToPlaylist(p.id, tracks, owner);
          toast(added ? `Añadido a «${p.name}»` : `Ya estaba en «${p.name}»`);
        },
      }, mosaic(p.tracks, '', store.customCover(p.id)), el('span', {}, el('strong', {}, p.name), el('small', {}, summary(p.tracks)))))),
    ]);
  });

  const otherProfile = () => Object.keys(PROFILES).find(key => key !== store.profile);

  function sendDialog(track) {
    const name = PROFILES[otherProfile()];
    const error = el('p', { class: 'error', role: 'alert' });
    openDialog(`Enviar a ${name}`, close => el('form', {
      onsubmit: async event => {
        event.preventDefault();
        const submit = event.target.querySelector('.primary');
        submit.disabled = true;
        try {
          await api('share', { profile: store.profile, track: { ...track, cover: store.coverOf(track) }, note: new FormData(event.target).get('note') });
          close();
          toast(`Enviada a ${name}`);
        } catch { submit.disabled = false; error.textContent = 'No se pudo enviar. Inténtalo de nuevo.'; }
      },
    },
    el('div', { class: 'preview-row' }, cover(store.coverOf(track), 'small'), el('div', { class: 'track-text' }, el('strong', {}, track.title), el('small', {}, track.artist))),
    el('label', { for: 'note' }, 'Mensaje (opcional)'),
    el('input', { id: 'note', name: 'note', maxlength: 140, autocomplete: 'off', autofocus: true }),
    error,
    el('footer', {}, button('Cancelar', close), el('button', { class: 'btn primary' }, 'Enviar'))));
  }

  // Asignar artista a un álbum: uno de la biblioteca o uno nuevo.
  function albumArtistDialog({ id, artist, tracks }) {
    const same = tracks.filter(t => t.artist === artist).length;
    formDialog('Artista del álbum', [['artist', 'Artista', /^artista desconocido$/i.test(artist) ? '' : artist, { options: artistsOf(store.tracks).map(a => a.name), placeholder: 'Elige uno o escribe otro' }],
      ['scope', 'Cambiar también en', same ? 'same' : 'all', [['same', `Las canciones de ${artist || 'ese artista'} (${same})`], ['all', `Todas las canciones del álbum (${tracks.length})`]]]],
    change => toast(`Álbum asignado a ${change.artist}`, store.editAlbum(id, { artist: change.artist, all: change.scope === 'all' })),
    'Si son varios artistas, sepáralos con comas. Se ve en los dos perfiles.');
  }

  // Portada personalizada: solo un enlace https a una imagen que cargue.
  const coverDialog = (id, title) => imageDialog(title, store.customCover(id), url => store.setCover(id, url));
  const artistCoverDialog = name => imageDialog(name, store.artistCover(name), url => store.setArtistCover(name, url));
  function imageDialog(title, current, save) {
    openDialog('Cambiar portada', close => {
      const message = el('p', { class: 'error', role: 'alert' });
      const preview = el('div', { class: 'cover-preview' });
      const input = el('input', { id: 'cover-url', type: 'url', value: current, maxlength: 2048, placeholder: 'https://…/portada.jpg', autocomplete: 'off', autofocus: true });
      const submit = el('button', { class: 'btn primary', disabled: true }, 'Guardar');
      let turn = 0;
      const test = () => {
        const url = input.value.trim(), now = ++turn;
        submit.disabled = true;
        message.textContent = '';
        preview.replaceChildren();
        if (!url) return;
        if (!/^https:\/\//i.test(url) || !URL.canParse(url)) { message.textContent = 'El enlace debe empezar por https://'; return; }
        const image = el('img', { alt: 'Vista previa de la portada', referrerpolicy: 'no-referrer' });
        image.onload = () => { if (now === turn) { preview.replaceChildren(image); submit.disabled = false; } };
        image.onerror = () => { if (now === turn) message.textContent = 'Ese enlace no abre una imagen. Copia la dirección de la imagen, no la de la página.'; };
        image.src = url;
      };
      input.addEventListener('input', test);
      test();
      return el('form', { onsubmit: event => { event.preventDefault(); if (submit.disabled) return; save(input.value.trim()); close(); toast('Portada cambiada'); } },
        el('label', { for: 'cover-url' }, `Enlace de la imagen para «${title}»`), input, message, preview,
        el('footer', {}, current && button('Usar la original', () => { save(''); close(); toast('Portada original restaurada'); }),
          button('Cancelar', close), submit));
    });
  }

  function favoriteButton(track) {
    const on = store.isFavorite(track.id);
    return iconButton('heart', on ? 'Quitar de favoritas' : 'Añadir a favoritas', () => void store.toggleFavorite(track),
      { class: 'fav', 'aria-pressed': String(on), data: { fav: track.id } });
  }

  const trackMenu = (track, extra = []) => [
    ['Reproducir a continuación', () => { player.enqueue([track], true); toast('Sonará a continuación'); }],
    ['Añadir a la cola', () => { player.enqueue([track]); toast('Añadida a la cola'); }],
    ['Añadir a playlist…', () => addDialog([track])],
    store.profile && [`Enviar a ${PROFILES[otherProfile()]}…`, () => sendDialog(track)],
    store.album(track.albumId) && ['Ir al álbum', () => { location.hash = link('album', track.albumId); }],
    ...extra,
    !store.isSaved(track) && ['Guardar canción…', () => chooseOwner([track], owner => { store.saveTracks([track], owner); toast(`Guardada ${scope(owner)}`); })],
    store.track(track.id) && ['Editar canción…', () => editTrackDialog(store.track(track.id))],
    ['Género del artista…', () => genreDialog(track)],
    store.track(track.id) && ['Quién la tiene…', () => changeOwner([store.track(track.id)], track.title)],
    store.track(track.id) && [track.loose ? 'Pasar a un álbum…' : 'Cambiar de álbum…', () => assignDialog(store.track(track.id))],
    store.track(track.id) && ['Quitar de la biblioteca', () => toast(`«${track.title}» quitada`, store.removeTrack(track.id)), 'danger'],
  ];

  // Se corrige por artista: vale para todas sus canciones y para los dos perfiles.
  function genreDialog(track) {
    const artist = mainArtist(track), current = store.genreOf(track);
    openDialog(`Género de ${artist || 'esta canción'}`, close => [el('p', { class: 'lead' }, 'Cambia el baile de los muñequitos en todas las canciones de este artista.'),
      el('div', { class: 'choices' }, Object.entries(GENRES).map(([key, name]) => el('button', {
        type: 'button', 'aria-pressed': String(key === current), onclick: () => { close(); if (store.track(track.id)?.pinned) store.editTrack(track.id, { ownGenre: '' }); store.setGenre(artistKey(artist), key); toast(`${artist}: ${name}`); },
      }, el('span', {}, el('strong', {}, name)))))]);
  }

  function assignDialog(track) {
    openDialog('Elegir álbum', close => {
      const choose = album => { close(); store.assign([track.id], album); toast(`Ahora está en «${album.name ?? album.title}»`); };
      return [
        button('Nuevo álbum', () => { close(); nameDialog('Nuevo álbum', '', name => choose({ id: crypto.randomUUID(), name, artist: track.artist, year: '', cover: track.cover })); }, { icon: 'plus', class: 'wide' }),
        el('div', { class: 'choices' }, store.albums.filter(a => a.id !== track.albumId).map(a => el('button', { type: 'button', onclick: () => choose(a) },
          cover(a.cover), el('span', {}, el('strong', {}, a.title), el('small', {}, a.artist))))),
      ];
    });
  }

  // options: showCover, context, playlistId (permite reordenar y quitar)
  function trackList(tracks, { showCover = false, context, playlistId } = {}) {
    const list = el('ol', { class: `tracks${showCover ? ' with-cover' : ''}` });
    const move = (from, to) => {
      store.moveTrack(playlistId, from, to);
      document.querySelectorAll('.tracks .more')[to]?.focus();
    };
    tracks.forEach((track, i) => {
      const row = el('li', { class: 'track', data: { track: track.id } },
        el('span', { class: 'position' }, el('span', {}, i + 1), icon('play'), el('i', { class: 'bars' }, el('b'), el('b'), el('b'))),
        showCover && cover(store.coverOf(track), 'tiny'),
        el('div', { class: 'track-text' },
          el('button', {
            type: 'button', class: 'track-play', 'aria-label': `Reproducir ${track.title}, de ${track.artist}`,
            onclick: () => (player.current?.id === track.id ? player.toggle() : play(tracks, i, context)),
          }, track.title),
          el('small', {}, artistLinks(track.artist))),
        favoriteButton(track),
        el('span', { class: 'duration' }, track.duration ? time(track.duration) : '–'),
        iconButton('more', `Más opciones para ${track.title}`, event => openMenu(event.currentTarget, trackMenu(track, playlistId ? [
          i > 0 && ['Subir', () => move(i, i - 1)],
          i < tracks.length - 1 && ['Bajar', () => move(i, i + 1)],
          ['Quitar de la playlist', () => toast('Canción quitada', store.removeFromPlaylist(playlistId, i)), 'danger'],
        ] : [])), { class: 'more' }));
      if (playlistId) {
        row.draggable = true;
        row.addEventListener('dragstart', event => { event.dataTransfer.setData('text/x-position', i); event.dataTransfer.effectAllowed = 'move'; row.classList.add('dragging'); });
        row.addEventListener('dragend', () => row.classList.remove('dragging'));
        row.addEventListener('dragover', event => { event.preventDefault(); row.classList.add('drop'); });
        row.addEventListener('dragleave', () => row.classList.remove('drop'));
        row.addEventListener('drop', event => {
          event.preventDefault();
          row.classList.remove('drop');
          const from = event.dataTransfer.getData('text/x-position');
          if (from !== '') store.moveTrack(playlistId, Number(from), i);
        });
      }
      list.append(row);
    });
    return list;
  }

  function mosaic(tracks, cls = '', custom = '') {
    if (custom) return cover(custom, cls);
    const covers = [...new Set(tracks.map(t => store.coverOf(t)).filter(Boolean))].slice(0, 4);
    if (covers.length < 4) return cover(covers[0], cls);
    return el('span', { class: `cover mosaic ${cls}` }, covers.map(src => cover(src)));
  }

  function card({ href, art, title, subtitle, onplay }) {
    return el('article', { class: 'card' }, art,
      el('a', { href, class: 'card-title' }, title), el('small', {}, subtitle),
      onplay && iconButton('play', `Reproducir ${title}`, onplay, { class: 'card-play' }));
  }
  const albumCard = album => card({
    href: link('album', album.id), art: cover(store.coverOf(album)), title: album.title,
    subtitle: [album.artist, album.year].filter(Boolean).join(' · '),
    onplay: () => play(album.tracks, null, { type: 'album', id: album.id }),
  });
  const playlistCard = p => card({
    href: link('playlist', p.id), art: mosaic(p.tracks, '', store.customCover(p.id)), title: p.name, subtitle: summary(p.tracks),
    onplay: p.tracks.length ? () => play(p.tracks, null, { type: 'playlist', id: p.id }) : null,
  });
  const grid = (items, cls = '') => el('div', { class: `grid ${cls}` }, items);
  const section = (title, href, content) => el('section', {},
    el('div', { class: 'section-title' }, el('h2', {}, title), href && el('a', { href }, 'Ver todo')), content);

  function hero({ kind, title, artist, meta, art, tint, tracks, context, actions }) {
    return el('header', { class: 'hero' },
      tint && el('div', { class: 'hero-tint', 'aria-hidden': 'true' }, cover(tint)),
      art,
      el('div', { class: 'hero-text' }, el('span', { class: 'kind' }, kind), el('h1', { tabindex: -1 }, title), el('p', {}, artist && artistLinks(artist), artist && meta && ' · ', meta),
        el('div', { class: 'actions' },
          button('Reproducir', () => play(tracks, null, context), { icon: 'play', class: 'primary', disabled: !tracks.length }),
          ...actions)));
  }

  // Fuera de la biblioteca, el id «publicación/archivo» basta para hallar portada y audio.
  const albumIdOf = trackId => trackId.split('/')[0];
  const coverById = trackId => {
    const track = store.known(trackId);
    return track ? track.cover : trackId.includes('/') ? thumbUrl(albumIdOf(trackId)) : '';
  };
  async function playById(trackId) {
    const id = albumIdOf(trackId);
    try {
      const track = store.known(trackId) ?? (await loadItem(id)).tracks.find(t => t.id === trackId);
      if (!track) throw Error();
      play([track]);
    } catch { toast('No se pudo abrir esa canción.'); }
  }

  function presenceCards() {
    return Object.entries(PROFILES).map(([key, name]) => {
      const mine = key === store.profile;
      const now = live.of(key);
      const active = now.status !== 'offline';
      const state = now.following ? `escuchando ${now.following === store.profile ? 'contigo' : `con ${PROFILES[now.following]}`}`
        : { playing: 'escuchando ahora', paused: 'en pausa', offline: live.online ? 'sin actividad' : 'sin conexión' }[now.status];
      return el('article', { class: `person ${now.status}` },
        cover(active ? now.track.cover || store.coverOf(now.track) : '', 'small'),
        el('div', { class: 'track-text' },
          el('small', {}, el('i', { class: 'dot' }), `${name}${mine ? ' (tú)' : ''} · ${state}`),
          active ? el('strong', {}, now.track.title) : el('span', {}, 'Nada sonando'),
          active && el('small', {}, now.track.artist)),
        active && !mine && !now.following && (live.following === key
          ? button('Salir', () => live.unfollow('Saliste de la sesión'), { data: { key: 'join' } })
          : button('Escuchar juntos', () => live.join(key), { icon: 'together', class: 'primary', data: { key: 'join' } })));
    });
  }

  function inboxSection() {
    if (!live.inbox.length || live.inboxOf !== store.profile) return '';
    const from = PROFILES[otherProfile()];
    return el('section', {}, el('div', { class: 'section-title' }, el('h2', {}, `${from} te envió`)),
      el('ul', { class: 'inbox' }, live.inbox.slice(0, 6).map(({ id, track, note, created_at: at }) => el('li', {},
        cover(store.customCover(track.albumId) || track.cover, 'small'),
        el('div', { class: 'track-text' }, el('strong', {}, track.title), el('small', {}, `${track.artist} · ${new Date(at).toLocaleDateString('es', { day: 'numeric', month: 'short' })}`), note && el('span', { class: 'note' }, `«${note}»`)),
        iconButton('play', `Reproducir ${track.title}`, () => play([track])),
        iconButton('more', `Más opciones para ${track.title}`, event => openMenu(event.currentTarget, trackMenu(track, [
          ['Quitar de recibidas', () => api('share/remove', { profile: store.profile, id }).then(() => live.poll(), () => toast('No se pudo quitar. Inténtalo de nuevo.')), 'danger'],
        ])))))));
  }

  function sorting(params, base) {
    const sort = params.get('orden') ?? 'recientes', field = { titulo: 'title', artista: 'artist' }[sort];
    return {
      order: list => (field ? [...list].sort((a, b) => a[field].localeCompare(b[field], 'es', { numeric: true })) : list),
      select: el('select', { 'aria-label': 'Ordenar', onchange: event => { location.hash = `${base}orden=${event.target.value}`; } },
        [['recientes', 'Recientes'], ['titulo', 'Título'], ['artista', 'Artista']].map(([value, label]) => el('option', { value, selected: value === sort }, label))),
    };
  }
  const artistArt = ({ name, tracks }, url = false) => {
    const src = store.artistCover(name) || ([...tracks].sort((a, b) => a.loose - b.loose).map(t => store.coverOf(t)).find(Boolean) ?? '');
    return url ? src : cover(src, 'round-cover');
  };

  /* ---------- Ajustes ---------- */
  const row = (title, detail, ...controls) => el('div', {}, el('span', {}, el('strong', {}, title), el('small', {}, detail)), ...controls);
  const BACKGROUNDS = [['Predeterminado', ''], ['Azul noche', '#0d1424'], ['Ciruela', '#1c1024'], ['Bosque', '#0e1a14'], ['Vino', '#210d14'], ['Crema', '#f6ecd9'], ['Lavanda', '#e9e4f8']];
  const ACCENTS = [['Predeterminado', ''], ['Rosa', '#ff7eb6'], ['Coral', '#ff7a5c'], ['Verde', '#5fd38a'], ['Celeste', '#5cc8f2'], ['Lila', '#b79cff'], ['Rojo', '#e5484d']];

  function colorRow(key, title, detail, presets, fallback) {
    const box = el('div', { class: 'swatches', role: 'group', 'aria-label': title });
    const save = value => { store.setSetting(key, value); draw(); };
    function draw() {
      const now = store.settingsOf()[key], custom = Boolean(now) && !presets.some(([, value]) => value === now);
      const input = el('input', { type: 'color', value: now || fallback, 'aria-label': `${title}: elegir otro`, title: 'Elegir otro color', class: custom ? 'chosen' : null,
        oninput: event => applySettings({ [key]: event.target.value }), onchange: event => save(event.target.value) });
      box.replaceChildren(...presets.map(([name, value]) => {
        const swatch = el('button', { type: 'button', class: 'swatch', 'aria-label': name, title: name, 'aria-pressed': String(now === value), onclick: () => save(value) });
        swatch.style.background = value || fallback;
        return swatch;
      }), input);
    }
    draw();
    return row(title, detail, box);
  }

  function mascotPicker() {
    const box = el('div', { class: 'mascots', role: 'group', 'aria-label': 'Muñequito' });
    const draw = () => box.replaceChildren(...Object.entries(AVATARS).map(([key, { name, face }]) => el('button', {
      type: 'button', 'aria-pressed': String(store.settingsOf().mascot === key), onclick: () => { store.setSetting('mascot', key); draw(); },
    }, el('span', { class: `avatar ${key}-bg` }, face()), name)));
    draw();
    return box;
  }

  function fadeRows() {
    const { crossfade, fadeSeconds } = store.settingsOf(), label = n => `${count(n, 'segundo', 'segundos')}`;
    const text = el('small', {}, label(fadeSeconds));
    const range = el('input', { type: 'range', min: 1, max: 12, value: fadeSeconds, 'aria-label': 'Duración del crossfade', disabled: !crossfade,
      oninput: event => { text.textContent = label(Number(event.target.value)); fill(); }, onchange: event => store.setSetting('fadeSeconds', Number(event.target.value)) });
    const fill = () => range.style.setProperty('--fill', `${(range.value - 1) / 11 * 100}%`);
    fill();
    return [row('Crossfade', player.canFade ? 'Mezcla el final de una canción con el inicio de la siguiente.' : 'Este navegador no permite mezclar canciones.',
      el('input', { type: 'checkbox', role: 'switch', class: 'switch', 'aria-label': 'Crossfade', checked: crossfade, disabled: !player.canFade, onchange: event => { range.disabled = !event.target.checked; store.setSetting('crossfade', event.target.checked); } })),
    el('div', {}, el('span', {}, el('strong', {}, 'Duración'), text), range)];
  }

  const views = {
    inicio() {
      const recent = store.recent.map(({ type, id }) => {
        const item = type === 'album' ? store.album(id) : store.playlist(id);
        return item && (type === 'album' ? albumCard(item) : playlistCard(item));
      }).filter(Boolean);
      return [heading(store.profile ? `Hola, ${PROFILES[store.profile]}` : 'Hola', el('a', { class: 'btn', href: '#/resumen' }, 'Resumen del mes')),
        el('div', { class: 'people', id: 'people' }, presenceCards()),
        el('div', { id: 'inbox' }, inboxSection()),
        recent.length > 0 && section('Seguir escuchando', null, grid(recent, 'preview')),
        section('Añadidos recientes', '#/albumes', grid(store.albums.slice(0, 6).map(albumCard), 'preview')),
        store.playlists.length > 0 && section('Playlists', '#/playlists', grid(store.playlists.slice(0, 6).map(playlistCard)))];
    },

    resumen: (_, params) => summaryView(params, { store, coverById, playById }),

    albumes(_, params) {
      const { select, order } = sorting(params, '#/albumes?');
      return [heading('Álbumes', select),
        store.albums.length ? grid(order(store.albums).map(albumCard))
          : empty('Todavía no hay álbumes', 'Busca uno en Archive.org y guárdalo aquí.', el('a', { class: 'btn primary', href: '#/explorar' }, 'Explorar'))];
    },

    canciones(_, params) {
      const loose = params.get('ver') === 'sueltas', { select, order } = sorting(params, `#/canciones?${loose ? 'ver=sueltas&' : ''}`);
      const songs = order(loose ? store.loose : store.tracks);
      return [heading('Canciones', select), el('nav', { class: 'tabs', 'aria-label': 'Filtrar canciones' },
        el('a', { href: '#/canciones', 'aria-current': loose ? null : 'page' }, `Todas (${store.tracks.length})`),
        el('a', { href: '#/canciones?ver=sueltas', 'aria-current': loose ? 'page' : null }, `Sin álbum (${store.loose.length})`)),
      songs.length ? trackList(songs, { showCover: true }) : empty(loose ? 'Todas tus canciones tienen álbum' : 'Todavía no hay canciones', loose ? 'Aquí aparecerán las que guardes sueltas.' : 'Busca música en Archive.org y guárdala aquí.')];
    },

    artistas(_, params) {
      const most = params.get('orden') === 'canciones', artists = artistsOf(store.tracks);
      if (most) artists.sort((a, b) => b.tracks.length - a.tracks.length);
      return [heading('Artistas', el('select', { 'aria-label': 'Ordenar', onchange: event => { location.hash = `#/artistas?orden=${event.target.value}`; } },
        [['nombre', 'Nombre'], ['canciones', 'Más canciones']].map(([value, label]) => el('option', { value, selected: (value === 'canciones') === most }, label)))),
      artists.length ? grid(artists.map(artist => card({ href: link('artista', artist.name), art: artistArt(artist), title: artist.name, subtitle: count(artist.tracks.length, 'canción', 'canciones'), onplay: () => play(artist.tracks) })), 'round')
        : empty('Todavía no hay artistas', 'Aparecerán cuando guardes música.')];
    },

    artista(id) {
      const artist = artistsOf(store.tracks).find(a => a.key === artistKey(id));
      const explore = el('a', { class: 'btn', href: `#/explorar?q=${encodeURIComponent(id)}` }, icon('search'), 'Buscar más');
      if (!artist) return [heading('Artista no encontrado'), explore];
      const { name, tracks } = artist, inside = new Set(tracks.map(t => t.albumId)), albums = store.albums.filter(a => inside.has(a.id) || splitArtists(a.artist ?? '').some(x => artistKey(x) === artist.key));
      const about = { artist: name, genre: tracks[0].genre }, genre = GENRES[store.genreOf(about)];
      return [hero({ kind: 'Artista', title: name, meta: [genre, albums.length && count(albums.length, 'álbum', 'álbumes'), summary(tracks)].filter(Boolean).join(' · '), art: artistArt(artist), tint: artistArt(artist, true), tracks, actions: [explore, iconButton('more', 'Más opciones del artista', event => openMenu(event.currentTarget, [
        ['Cambiar portada…', () => artistCoverDialog(name)],
        ['Cambiar género…', () => genreDialog(about)],
      ]))] }),
        albums.length > 0 && section('Álbumes', null, grid(albums.map(albumCard))),
        section('Canciones', null, trackList(tracks, { showCover: true }))];
    },

    album(id) {
      const album = store.album(id);
      if (!album) return [heading('Álbum no encontrado'), el('a', { class: 'btn', href: '#/albumes' }, 'Ver álbumes')];
      return albumPage(album, true);
    },

    playlists: () => [heading('Playlists', button('Nueva', () => newPlaylist(), { icon: 'plus' })),
      grid([card({ href: '#/favoritas', art: el('span', { class: 'cover favorites' }, icon('heart')), title: 'Favoritas', subtitle: summary(store.favorites), onplay: store.favorites.length ? () => play(store.favorites, null) : null }),
        ...store.playlists.map(playlistCard)])],

    favoritas: () => [
      hero({ kind: `Favoritas de ${PROFILES[store.profile]}`, title: 'Favoritas', meta: summary(store.favorites), art: el('span', { class: 'cover favorites' }, icon('heart')), tracks: store.favorites, actions: [] }),
      store.favorites.length ? trackList(store.favorites, { showCover: true }) : empty('Sin favoritas todavía', 'Toca el corazón de cualquier canción para guardarla aquí.')],

    playlist(id) {
      const playlist = store.playlist(id);
      if (!playlist) return [heading('Playlist no encontrada'), el('a', { class: 'btn', href: '#/playlists' }, 'Ver playlists')];
      const { tracks, name } = playlist;
      return [hero({
        kind: 'Playlist', title: name, meta: summary(tracks), art: mosaic(tracks, '', store.customCover(id)), tint: store.customCover(id) || (tracks[0] && store.coverOf(tracks[0])), tracks, context: { type: 'playlist', id },
        actions: [iconButton('more', 'Más opciones de la playlist', event => openMenu(event.currentTarget, [
          tracks.length && ['Añadir a la cola', () => { player.enqueue(tracks); toast('Playlist añadida a la cola'); }],
          ['Cambiar portada…', () => coverDialog(id, name)],
          ['Cambiar nombre', () => nameDialog('Cambiar nombre', name, value => store.renamePlaylist(id, value))],
          ['Eliminar playlist', () => { const undo = store.removePlaylist(id); location.hash = '#/playlists'; toast(`«${name}» eliminada`, undo); }, 'danger'],
        ]))],
      }),
      tracks.length ? trackList(tracks, { showCover: true, context: { type: 'playlist', id }, playlistId: id })
        : empty('Esta playlist está vacía', 'Añade canciones desde el menú «⋯» de cualquier álbum.', el('a', { class: 'btn primary', href: '#/albumes' }, 'Ver álbumes'))];
    },

    explorar(_, params, signal) {
      const term = params.get('q')?.trim() ?? '';
      if (!term) {
        return [heading('Explorar'), el('p', { class: 'lead' }, 'Busca un artista, un disco o un concierto en Archive.org, o pega su enlace en el buscador.'),
          el('div', { class: 'chips' }, ['Jazz', 'Netlabel', 'Bossa nova', 'Ambient', 'Blues', 'Música clásica'].map(name => el('a', { href: `#/explorar?q=${encodeURIComponent(name)}&en=todo` }, name)))];
      }
      const wide = params.get('en') === 'todo', here = `#/explorar?q=${encodeURIComponent(term)}`;
      const words = plain(term).split(/\s+/);
      const has = item => words.every(word => plain(`${item.title} ${item.artist}`).includes(word));
      const albums = store.albums.filter(has).slice(0, 6);
      const songs = store.tracks.filter(has).slice(0, 5);
      const results = el('div', { 'aria-live': 'polite' }, skeleton(6));
      const items = grid([]);
      const more = button('Ver más', () => fetchPage(), {});
      let page = 0;
      async function fetchPage() {
        more.disabled = true;
        try {
          const found = await search(term, { page: page + 1, wide, signal });
          page++;
          items.append(...found.items.map(item => card({ href: link('archivo', item.id), art: cover(item.cover), title: item.title, subtitle: [item.artist, item.year].filter(Boolean).join(' · ') })));
          if (page === 1) results.replaceChildren(...(found.items.length ? [items, more] : [empty('Sin resultados en Archive.org', wide ? 'Prueba con otro nombre o con menos palabras.' : 'Ningún título o artista coincide. Prueba con menos palabras o busca en «Todo Archive.org».')]));
          more.hidden = !found.more;
        } catch (error) {
          if (signal.aborted) return;
          if (page) toast('No se pudieron cargar más resultados. Inténtalo de nuevo.');
          else results.replaceChildren(empty('No se pudo buscar', 'Archive.org no respondió. Revisa tu conexión.', button('Reintentar', refresh, { class: 'primary' })));
        }
        more.disabled = false;
      }
      void fetchPage();
      return [heading(`Resultados de «${term}»`),
        (albums.length > 0 || songs.length > 0) && section('En tu música', null, el('div', {}, songs.length > 0 && trackList(songs, { showCover: true }), albums.length > 0 && grid(albums.map(albumCard)))),
        section('En Archive.org', null, el('div', {}, el('nav', { class: 'tabs', 'aria-label': 'Dónde buscar' },
          el('a', { href: here, 'aria-current': wide ? null : 'page' }, 'Título o artista'),
          el('a', { href: `${here}&en=todo`, 'aria-current': wide ? 'page' : null }, 'Todo Archive.org')), results))];
    },

    // Publicación de Archive.org aún sin guardar: se puede escuchar antes.
    async archivo(id, _, signal) {
      const item = store.album(id) ?? await loadItem(id, signal);
      const saved = store.savedAs(item);
      return albumPage(saved ?? { ...item, tracks: item.tracks.map(t => store.resolve(t)) }, Boolean(saved), item);
    },

    ajustes: () => [heading('Ajustes'),
      el('div', { class: 'settings' },
        el('label', {}, el('span', {}, el('strong', {}, 'Perfil'), el('small', {}, 'Cada perfil tiene sus favoritas, colores y muñequito.')),
          el('select', { onchange: event => chooseProfile(event.target.value) }, Object.entries(PROFILES).map(([value, label]) => el('option', { value, selected: value === store.profile }, label)))),
        el('label', {}, el('span', {}, el('strong', {}, 'Tema'), el('small', {}, 'Oscuro o claro. Quita el color de fondo elegido.')),
          el('select', { onchange: event => { if (store.settingsOf().bg) store.setSetting('bg', ''); store.set('theme', event.target.value); } }, [['dark', 'Oscuro'], ['light', 'Claro']].map(([value, label]) => el('option', { value, selected: value === store.prefs.theme }, label)))),
        colorRow('bg', 'Color de fondo', 'El texto se ajusta solo para que se lea bien.', BACKGROUNDS, store.prefs.theme === 'light' ? '#fbfaf8' : '#100f0d'),
        colorRow('accent', 'Color de los botones', 'También cambia barras y detalles.', ACCENTS, '#f2a93b'),
        el('div', { class: 'stacked' }, el('span', {}, el('strong', {}, 'Muñequito'), el('small', {}, 'Baila según el género y el volumen. Tócalo o acarícialo.')), mascotPicker()),
        ...fadeRows(),
        el('div', {}, el('span', {}, el('strong', {}, 'Copia de seguridad'), el('small', {}, `${store.tracks.length} canciones, ${store.albums.length} álbumes y ${store.playlists.length} playlists.`)),
          button('Descargar', () => {
            const favorites = store.favoriteIds, blob = new Blob([JSON.stringify({ ...store.data, format: 'mi-espacio-v11', createdAt: new Date().toISOString(), v12: { favorites } }, null, 2)], { type: 'application/json' });
            const href = URL.createObjectURL(blob);
            el('a', { href, download: `peysufy_${new Date().toISOString().slice(0, 10)}.json` }).click();
            setTimeout(() => URL.revokeObjectURL(href), 10000);
          })),
        el('div', {}, el('span', {}, el('strong', {}, 'Sesión'), el('small', {}, 'Este equipo volverá a pedir la clave.')),
          button('Cerrar sesión', () => request('/api/logout', { method: 'POST' }).then(() => location.reload(), () => toast('No se pudo cerrar la sesión.')))))],
  };

  function albumPage(album, saved, item = album) {
    const { id, title, artist, year, tracks } = album;
    const context = saved ? { type: 'album', id } : null;
    return [hero({
      kind: saved ? 'Álbum' : 'En Archive.org', title, artist, meta: [year, summary(tracks), saved && tracks.length && tracks.every(t => t.owner) && `solo para ${PROFILES[store.profile]}`].filter(Boolean).join(' · '),
      art: cover(store.coverOf(album)), tint: store.coverOf(album), tracks, context,
      actions: [
        !saved && button('Guardar álbum', () => ownerDialog('¿Para quién guardas el álbum?', ['', store.profile], owner => { store.saveAlbum(item, owner); toast(`Álbum guardado ${scope(owner)}`); }), { icon: 'plus', disabled: !tracks.length }),
        iconButton('more', 'Más opciones del álbum', event => openMenu(event.currentTarget, [
          tracks.length && ['Añadir a la cola', () => { player.enqueue(tracks); toast('Álbum añadido a la cola'); }],
          tracks.length && ['Añadir a playlist…', () => addDialog(tracks)],
          saved && ['Cambiar artista…', () => albumArtistDialog(album)],
          saved && ['Editar álbum…', () => editAlbumDialog(album)],
          saved && ['Cambiar portada…', () => coverDialog(id, title)],
          saved && tracks.length && ['Quién lo tiene…', () => changeOwner(tracks, title)],
          ['Ver en Archive.org', () => window.open(`https://archive.org/details/${encodeURIComponent(identifierOf(tracks[0]?.url) || id)}`, '_blank', 'noopener')],
          saved && ['Quitar de la biblioteca', () => { const undo = store.removeAlbum(id); location.hash = '#/albumes'; toast(`«${title}» quitado`, undo); }, 'danger'],
        ])),
      ],
    }),
    tracks.length ? trackList(tracks, { context }) : empty('Sin audio reproducible', 'Esta publicación no tiene archivos que el navegador pueda reproducir.')];
  }

  return { views, presenceCards, inboxSection, newPlaylist, trackMenu, favoriteButton, genreDialog };
}
