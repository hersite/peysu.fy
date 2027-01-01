import { identifierOf, loadItem } from './archive.js';
import { artistKey, genreOf } from './genre.js';
import { derive, EMPTY, ops } from './library.js';

const PREFS = 'peysufy-preferencias', PROFILE_KEY = 'peysufy-perfil', DURATIONS = 'peysufy-duraciones', GENRES = 'peysufy-generos';
export const PROFILES = { hesu: 'Hesu', pey: 'Pey' };
const MASCOT_OF = { hesu: 'pinguino', pey: 'pantera' };
const SETTINGS = { bg: '', accent: '', crossfade: false, fadeSeconds: 6 };

const read = (key, fallback) => { try { return JSON.parse(localStorage.getItem(key)) ?? fallback; } catch { return fallback; } };
const write = (key, value) => { try { localStorage.setItem(key, JSON.stringify(value)); } catch { /* sin espacio: solo se pierde la preferencia */ } };

export async function request(path, { method = 'GET', body } = {}) {
  const response = await fetch(path, {
    method, signal: AbortSignal.timeout(20000),
    ...(body && { headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }),
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw Object.assign(Error(data.error ?? `Error ${response.status}`), { status: response.status });
  return data;
}

// Biblioteca de D1 más las preferencias de este navegador (tema, perfil, recientes).
// Los cambios se ven al instante y se guardan en segundo plano; si el otro perfil
// guardó antes, se repiten sobre su versión.
export class Store extends EventTarget {
  constructor() {
    super();
    this.prefs = { theme: 'dark', recents: {}, ...read(PREFS, {}) };
    this.durations = read(DURATIONS, {});
    this.genres = read(GENRES, {});
    this.favoriteIds = { hesu: [], pey: [] };
    this.pending = [];
    // El perfil es de cada ventana (así se pueden abrir los dos a la vez);
    // las ventanas nuevas parten del último elegido.
    const profile = sessionStorage.getItem(PROFILE_KEY) ?? localStorage.getItem(PROFILE_KEY);
    this.profile = Object.hasOwn(PROFILES, profile ?? '') ? profile : null;
    this.adopt(EMPTY, 0);
    addEventListener('online', () => this.flush());
    addEventListener('beforeunload', event => { if (this.pending.length) event.preventDefault(); });
  }

  emit(type, detail) { this.dispatchEvent(new CustomEvent(type, { detail })); }
  // structural: cambió qué elementos hay en pantalla, no solo un corazón.
  changed(structural = true) { this.emit('change', { structural }); }

  adopt(data, revision = this.revision) {
    this.data = data;
    this.revision = revision;
    this.view = derive(data, this.durations, this.profile, this.genres);
  }

  async load() {
    const [library, state] = await Promise.all([request('/api/library'), request('/api/v12/state')]);
    this.adopt(this.pending.reduce((data, op) => op(data), library.data ?? EMPTY), library.revision);
    this.favoriteIds = { hesu: [], pey: [] };
    for (const row of state.favorites) this.favoriteIds[row.profile_id]?.push(row.track_id);
    this.loaded = true;
    this.changed();
    if (library.data && !this.data.owners) this.apply(ops.splitOwners);
  }

  // El otro perfil guardó algo.
  async sync(revision) {
    if (!this.loaded || revision <= this.revision || this.saving || this.pending.length || this.syncing) return;
    this.syncing = true;
    try { await this.load(); } catch { /* se reintenta en la próxima consulta */ } finally { this.syncing = false; }
  }

  apply(op, structural = true) {
    this.adopt(op(this.data));
    this.pending.push(op);
    this.changed(structural);
    void this.flush();
  }

  async flush() {
    if (this.saving || !this.pending.length) return;
    this.saving = true;
    clearTimeout(this.retry);
    try {
      while (this.pending.length) {
        const sent = this.pending.length;
        try {
          const { revision } = await request('/api/library', { method: 'PUT', body: { revision: this.revision, data: this.data } });
          this.revision = revision;
          this.pending.splice(0, sent);
        } catch (error) {
          if (error.status !== 409) throw error;
          const latest = await request('/api/library');
          this.adopt(this.pending.reduce((data, op) => op(data), latest.data ?? EMPTY), latest.revision);
          this.changed();
        }
      }
      if (this.failed) { this.failed = false; this.emit('saved'); }
    } catch (error) {
      if (error.status === 400 || error.status === 413) {
        // El servidor nunca lo aceptará: se vuelve a lo guardado.
        this.pending = [];
        this.emit('rejected', error.message);
        void this.load().catch(() => {});
      } else {
        if (error.status === 401) this.emit('auth');
        else if (!this.failed) this.emit('unsaved');
        this.failed = true;
        this.retry = setTimeout(() => this.flush(), 10000);
      }
    } finally { this.saving = false; }
  }

  /* ---------- Lectura ---------- */
  get albums() { return this.view.albums; }
  get playlists() { return this.view.playlists; }
  get tracks() { return this.view.tracks; }
  get loose() { return this.tracks.filter(t => t.loose); }
  get favorites() { return (this.favoriteIds[this.profile] ?? []).map(id => this.track(id)).filter(Boolean); }
  get recent() { return this.prefs.recents[this.profile] ?? []; }
  album(id) { return this.albums.find(a => a.id === id); }
  playlist(id) { return this.playlists.find(p => p.id === id); }
  track(id) { return this.view.byId.get(id); }
  // También las del otro perfil, para el resumen y el historial.
  known(id) { return this.view.all.get(id); }
  isSaved(track) { return Boolean(this.track(this.resolve(track).id)); }
  // Una canción de Archive.org que ya está en la biblioteca puede tener otro id.
  resolve(track) { return this.track(track.id) ?? this.tracks.find(t => t.url === track.url) ?? track; }
  // Álbum guardado que ya contiene todas las canciones de una publicación.
  savedAs(item) {
    const urls = new Set(item.tracks.map(t => t.url));
    return this.album(item.id) ?? (urls.size ? this.albums.find(a => new Set(a.tracks.map(t => t.url)).isSupersetOf(urls)) : undefined);
  }
  coverOf(item) { return this.track(item.id)?.cover ?? item.cover ?? ''; }
  customCover(id) {
    const album = this.album(id);
    return album ? (album.custom ? album.cover : '') : this.playlist(id)?.cover ?? '';
  }

  genreOf(track) { return genreOf(this.known(track.id) ?? track, this.data.genres); }
  setGenre(artist, genre) { this.apply(ops.setGenre(artist, genre)); }
  artistCover(name) { const key = artistKey(name), covers = this.data.artistCovers ?? {}; return Object.hasOwn(covers, key) ? covers[key] : ''; }
  setArtistCover(name, url) { this.apply(ops.setArtistCover(artistKey(name), url)); }
  settingsOf(profile = this.profile) { return { ...SETTINGS, mascot: MASCOT_OF[profile] ?? 'pinguino', ...this.data.settings?.[profile] }; }
  setSetting(key, value) { if (this.profile) this.apply(ops.setSetting(this.profile, key, value), false); }

  /* ---------- Cambios en la biblioteca ---------- */
  // Editar devuelve cómo deshacerlo.
  editTrack(id, change) {
    const { title, artist, ownGenre = '' } = this.data.tracks.find(t => t.id === id);
    this.apply(ops.editTracks({ [id]: change }));
    return () => this.apply(ops.editTracks({ [id]: { title, artist, ownGenre } }));
  }
  editAlbum(id, change) {
    const { title: name, artist, year } = this.album(id);
    const before = Object.fromEntries(this.data.tracks.filter(t => t.albumId === id).map(t => [t.id, { artist: t.artist }]));
    this.apply(ops.editAlbum(id, change));
    return () => this.apply(data => ops.editTracks(before)(ops.editAlbum(id, { name, artist, year })(data)));
  }
  setCover(id, url) { this.apply(ops.setCover(id, url)); }
  saveAlbum(album, owner) { this.apply(ops.saveAlbum(album, this.who(owner))); }
  // owner: '' para los dos, o el perfil que la verá.
  who(owner = '') { return { profile: this.profile, owner }; }
  saveTracks(tracks, owner) { this.apply(ops.ensure(tracks, this.who(owner))); }
  setOwner(trackIds, owner) { this.apply(ops.setOwner(trackIds, owner)); }
  undoable(op, trackIds, albumId) {
    const before = this.data;
    this.apply(op);
    return () => this.apply(ops.restore(before, trackIds, albumId));
  }
  removeAlbum(id) { return this.undoable(ops.removeAlbum(id, this.profile), this.album(id).tracks.map(t => t.id), id); }
  removeTrack(id) { return this.undoable(ops.removeTracks([id]), [id]); }
  assign(trackIds, album) { this.apply(ops.assign(trackIds, album)); }

  createPlaylist(name, tracks = [], owner) {
    const id = crypto.randomUUID();
    this.apply(ops.createPlaylist(id, name, tracks, this.who(owner)));
    return this.playlist(id);
  }
  renamePlaylist(id, name) { this.apply(ops.renamePlaylist(id, name)); }
  removePlaylist(id) {
    const at = this.data.playlists.findIndex(p => p.id === id), playlist = this.data.playlists[at];
    this.apply(ops.removePlaylist(id));
    return () => this.apply(ops.restorePlaylist(playlist, at));
  }
  addToPlaylist(id, tracks, owner) {
    const before = this.playlist(id).tracks.length;
    this.apply(ops.addToPlaylist(id, tracks, this.who(owner)));
    return this.playlist(id).tracks.length - before;
  }
  moveTrack(id, from, to) {
    const { tracks } = this.playlist(id);
    if (from !== to && tracks[from] && tracks[to]) this.apply(ops.moveInPlaylist(id, tracks[from].id, tracks[to].id));
  }
  removeFromPlaylist(id, at) {
    const track = this.playlist(id).tracks[at];
    this.apply(ops.removeFromPlaylist(id, track.id));
    return () => this.apply(ops.insertInPlaylist(id, track.id, at));
  }

  /* ---------- Favoritas ---------- */
  isFavorite(id) { return this.favoriteIds[this.profile]?.includes(id) ?? false; }
  async toggleFavorite(given) {
    const { profile } = this;
    // Una favorita es personal: si no estaba guardada, se guarda solo para este perfil.
    if (!this.isSaved(given)) this.saveTracks([given], profile);
    const { id } = this.resolve(given), active = !this.isFavorite(id);
    const set = on => {
      const rest = this.favoriteIds[profile].filter(x => x !== id);
      this.favoriteIds[profile] = on ? [id, ...rest] : rest;
      this.changed(false);
    };
    set(active);
    if (active) this.emit('favorite');
    try { await request('/api/v12/favorite', { method: 'POST', body: { profile, trackId: id, active } }); } catch (error) {
      set(!active);
      this.emit(error.status === 401 ? 'auth' : 'rejected', 'No se pudo guardar la favorita. Revisa tu conexión.');
    }
  }

  /* ---------- Preferencias de este navegador ---------- */
  setProfile(profile) {
    this.profile = profile;
    for (const storage of [sessionStorage, localStorage]) storage.setItem(PROFILE_KEY, profile);
    this.adopt(this.data);
    this.changed();
  }
  set(key, value) { this.prefs[key] = value; write(PREFS, this.prefs); this.changed(); }
  // Lo último escuchado, para «Seguir escuchando».
  remember(context) {
    if (!context) return;
    const same = r => r.type === context.type && r.id === context.id;
    this.prefs.recents = { ...this.prefs.recents, [this.profile]: [context, ...this.recent.filter(r => !same(r))].slice(0, 6) };
    write(PREFS, this.prefs);
  }

  // La biblioteca antigua no guardaba duraciones ni géneros: se piden una vez a Archive.org,
  // de una en una, y quedan en este navegador.
  async fillDurations() {
    const missing = new Set(this.tracks.filter(t => !(t.duration || t.url in this.durations) || !(t.url in this.genres)).map(t => identifierOf(t.url)).filter(Boolean));
    for (const id of missing) {
      try {
        for (const track of (await loadItem(id)).tracks) { this.durations[track.url] = track.duration; this.genres[track.url] = track.genre; }
        // Las que ya no estén en la publicación no se vuelven a pedir.
        for (const track of this.tracks) if (identifierOf(track.url) === id) { this.durations[track.url] ??= 0; this.genres[track.url] ??= ''; }
      } catch { continue; }
      write(DURATIONS, this.durations);
      write(GENRES, this.genres);
      this.adopt(this.data);
      this.emit('durations');
      await new Promise(resolve => setTimeout(resolve, 250));
    }
  }
}
