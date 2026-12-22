// Estado del prototipo: se guarda solo en este navegador.
// En la versión final, este módulo hablará con la API del Worker.
const KEY = 'spacejam-prototipo-1';
const PROFILE_KEY = 'spacejam-prototipo-perfil';
export const PROFILES = { hesu: 'Hesu', pey: 'Pey' };

export class Store extends EventTarget {
  async load() {
    this.sample = await (await fetch('data/sample.json')).json();
    let saved = null;
    try { saved = JSON.parse(localStorage.getItem(KEY)); } catch { /* datos dañados: se empieza de nuevo */ }
    this.data = saved ?? this.initial();
    // El perfil es de cada ventana (así se pueden abrir los dos a la vez);
    // las ventanas nuevas parten del último elegido.
    const profile = sessionStorage.getItem(PROFILE_KEY) ?? localStorage.getItem(PROFILE_KEY);
    this.profile = Object.hasOwn(PROFILES, profile ?? '') ? profile : null;
    addEventListener('storage', event => {
      if (event.key !== KEY || !event.newValue) return;
      this.data = JSON.parse(event.newValue);
      this.dispatchEvent(new CustomEvent('change', { detail: { structural: true } }));
    });
  }

  setProfile(profile) {
    this.profile = profile;
    for (const storage of [sessionStorage, localStorage]) storage.setItem(PROFILE_KEY, profile);
    this.dispatchEvent(new CustomEvent('change', { detail: { structural: true } }));
  }

  initial() {
    const pick = (album, ...at) => at.map(i => this.sample[album].tracks[i]).filter(Boolean);
    return {
      theme: 'dark', recents: {}, albums: this.sample,
      favorites: { hesu: pick(0, 0, 2).concat(pick(1, 1)), pey: pick(4, 0, 1) },
      playlists: [
        { id: 'p1', name: 'Para viajar', tracks: [...pick(1, 0, 2), ...pick(0, 1), ...pick(7, 1, 2), ...pick(4, 1)] },
        { id: 'p2', name: 'Noche', tracks: [...pick(5, 0, 2), ...pick(3, 0, 2), ...pick(6, 1)] },
      ],
    };
  }

  // structural: cambió qué elementos hay en pantalla, no solo un corazón.
  commit(structural = true) {
    try { localStorage.setItem(KEY, JSON.stringify(this.data)); } catch { this.dispatchEvent(new Event('unsaved')); }
    this.dispatchEvent(new CustomEvent('change', { detail: { structural } }));
  }

  get albums() { return this.data.albums; }
  get playlists() { return this.data.playlists; }
  get favorites() { return this.data.favorites[this.profile] ?? []; }
  get recent() { return this.data.recents?.[this.profile] ?? []; }
  album(id) { return this.albums.find(a => a.id === id); }
  playlist(id) { return this.playlists.find(p => p.id === id); }
  get tracks() { return [...this.albums, ...this.playlists].flatMap(x => x.tracks); }
  track(id) { return this.tracks.find(t => t.id === id); }

  // Portada elegida a mano para un álbum o playlist; vale para todas sus canciones.
  coverOf(item) { return this.data.covers?.[item.albumId ?? item.id] ?? item.cover ?? ''; }
  customCover(id) { return this.data.covers?.[id] ?? ''; }
  setCover(id, url) {
    const { [id]: _, ...covers } = this.data.covers ?? {};
    this.data.covers = url ? { ...covers, [id]: url } : covers;
    this.commit();
  }

  isFavorite(id) { return this.favorites.some(t => t.id === id); }

  set(key, value) { this.data[key] = value; this.commit(); }
  reset() { this.data = this.initial(); this.commit(); }

  toggleFavorite(track) {
    const on = !this.isFavorite(track.id);
    this.data.favorites[this.profile] = on ? [track, ...this.favorites] : this.favorites.filter(t => t.id !== track.id);
    this.commit(false);
    return on;
  }

  saveAlbum(album) { if (!this.album(album.id)) { this.albums.unshift(album); this.commit(); } }
  removeAlbum(id) {
    const at = this.albums.findIndex(a => a.id === id);
    const [album] = this.albums.splice(at, 1);
    this.commit();
    return () => { this.albums.splice(at, 0, album); this.commit(); };
  }

  createPlaylist(name, tracks = []) {
    const playlist = { id: crypto.randomUUID(), name, tracks: [...tracks] };
    this.playlists.push(playlist);
    this.commit();
    return playlist;
  }
  renamePlaylist(id, name) { this.playlist(id).name = name; this.commit(); }
  removePlaylist(id) {
    const at = this.playlists.findIndex(p => p.id === id);
    const [playlist] = this.playlists.splice(at, 1);
    this.commit();
    return () => { this.playlists.splice(at, 0, playlist); this.commit(); };
  }
  addToPlaylist(id, tracks) {
    const playlist = this.playlist(id);
    const fresh = tracks.filter(t => !playlist.tracks.some(x => x.id === t.id));
    playlist.tracks.push(...fresh);
    this.commit();
    return fresh.length;
  }
  moveTrack(id, from, to) {
    const { tracks } = this.playlist(id);
    if (from === to || to < 0 || to >= tracks.length) return;
    tracks.splice(to, 0, ...tracks.splice(from, 1));
    this.commit();
  }
  removeFromPlaylist(id, at) {
    const { tracks } = this.playlist(id);
    const [track] = tracks.splice(at, 1);
    this.commit();
    return () => { tracks.splice(at, 0, track); this.commit(); };
  }

  // Lo último escuchado, para «Seguir escuchando».
  remember(context) {
    if (!context) return;
    const same = r => r.type === context.type && r.id === context.id;
    this.data.recents = { ...this.data.recents, [this.profile]: [context, ...this.recent.filter(r => !same(r))].slice(0, 6) };
    this.commit(false);
  }
}
