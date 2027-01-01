// Biblioteca compartida, sin DOM ni red. Conserva el formato que ya hay en D1:
// { tracks, playlists: [{ id, name, ids }], v11: { albums }, ... }.
// Los campos que no conoce se dejan intactos. Cada operación recibe la biblioteca
// y devuelve otra; así se puede repetir sobre una versión más reciente.
import { identifierOf, thumbUrl } from './archive.js';
import { artistKey, splitArtists } from './genre.js';

export const EMPTY = { version: 11, format: 'mi-espacio-cloud-v1', tracks: [], playlists: [], listeningHistory: [], v11: { folders: [], albums: [] } };
const albumsOf = data => data.v11?.albums ?? [];
// Una canción con «owner» solo la ve ese perfil; sin él, la ven los dos.
const visible = (track, profile) => !track.owner || track.owner === profile;
const own = (track, owner) => { const { owner: _, ...rest } = track; return owner ? { ...rest, owner } : rest; };
const withAlbums = (data, albums) => ({ ...data, v11: { ...data.v11, albums } });
const findTrack = (data, track) => data.tracks.find(t => t.id === track.id) ?? data.tracks.find(t => t.url === track.url);

export function derive(data, durations = {}, profile = null, genres = {}) {
  const albums = new Map(albumsOf(data).map(a => [a.id, {
    id: a.id, title: a.name, artist: a.artist, year: a.year ?? '', cover: a.cover ?? '', custom: a.baseCover !== undefined, tracks: [], hidden: 0,
  }]));
  const all = data.tracks.map(t => {
    const album = albums.get(t.albumId), item = identifierOf(t.url);
    const track = {
      id: t.id, albumId: album?.id ?? item, owner: t.owner ?? '', loose: !album, title: t.title, artist: t.artist, url: t.url,
      duration: t.duration || durations[t.url] || 0, genre: t.genre || genres[t.url] || '', pinned: t.ownGenre ?? '', cover: album?.cover || t.cover || (item && thumbUrl(item)),
    };
    if (visible(t, profile)) album?.tracks.push(track);
    else if (album) album.hidden++;
    return track;
  });
  const tracks = all.filter(t => visible(t, profile));
  const byId = new Map(tracks.map(t => [t.id, t]));
  return {
    byId, all: new Map(all.map(t => [t.id, t])), tracks: tracks.toReversed(),
    // Un álbum del otro perfil no aparece; uno vacío, sí.
    albums: [...albums.values()].filter(a => a.tracks.length || !a.hidden).toReversed(),
    playlists: data.playlists.map(p => ({ id: p.id, name: p.name, cover: p.cover ?? '', tracks: p.ids.map(id => byId.get(id)).filter(Boolean) })),
  };
}

// Cada artista con sus canciones; una colaboración cuenta para todos.
export function artistsOf(tracks) {
  const artists = new Map();
  for (const track of tracks) {
    for (const name of new Set(splitArtists(track.artist))) {
      const key = artistKey(name);
      if (!artists.has(key)) artists.set(key, { key, name, tracks: [] });
      artists.get(key).tracks.push(track);
    }
  }
  return [...artists.values()].sort((a, b) => a.name.localeCompare(b.name, 'es', { numeric: true }));
}

const stored = (track, id, albumId, owner) => own({
  id, type: 'url', title: track.title, artist: track.artist, url: track.url, filename: '', source: 'Archive.org',
  albumId, ...(track.duration && { duration: track.duration }), ...(track.genre && { genre: track.genre }), ...(!albumId && track.cover && { cover: track.cover }),
}, owner);
const number = tracks => tracks.map((t, position) => ({ ...t, position }));
// who: { profile, owner }. Quién añade y para quién ('' = los dos). Lo que ya tenía
// solo el otro perfil pasa a ser de ambos, en lugar de duplicarse.
const share = (track, { profile }) => (visible(track, profile) ? track : own(track, ''));
const addMissing = (data, tracks, who = {}) => {
  const missing = tracks.filter(t => !findTrack(data, t)).map(t => stored(t, t.id, '', who.owner));
  const found = new Set(tracks.map(t => findTrack(data, t)).filter(t => t && !visible(t, who.profile)));
  if (!missing.length && !found.size) return data;
  return { ...data, tracks: number([...data.tracks.map(t => (found.has(t) ? own(t, '') : t)), ...missing]) };
};
const editPlaylist = (data, id, change) => ({ ...data, playlists: data.playlists.map(p => (p.id === id ? { ...p, ...change(p) } : p)) });

export const ops = {
  // Ajustes de cada perfil y géneros corregidos: viajan con la biblioteca.
  setSetting: (profile, key, value) => data => ({ ...data, settings: { ...data.settings, [profile]: { ...data.settings?.[profile], [key]: value } } }),
  setGenre: (artist, genre) => data => ({ ...data, genres: { ...data.genres, [artist]: genre } }),

  setArtistCover: (artist, url) => data => {
    const { [artist]: _, ...rest } = data.artistCovers ?? {};
    return { ...data, artistCovers: url ? { ...rest, [artist]: url } : rest };
  },

  // changes: { [id de la canción]: { title, artist, ownGenre } }
  editTracks: changes => data => ({ ...data, tracks: data.tracks.map(t => (Object.hasOwn(changes, t.id) ? { ...t, ...changes[t.id] } : t)) }),
  // Las canciones que llevaban el artista del álbum cambian con él; con «all», todas.
  editAlbum: (id, { all = false, ...change }) => data => {
    const album = albumsOf(data).find(a => a.id === id);
    if (!album) return data;
    const { artist = album.artist } = change;
    return withAlbums({ ...data, tracks: data.tracks.map(t => (t.albumId === id && (all || t.artist === album.artist) ? { ...t, artist } : t)) },
      albumsOf(data).map(a => (a === album ? { ...a, ...change } : a)));
  },

  ensure: (tracks, who) => data => addMissing(data, tracks, who),
  setOwner: (ids, owner) => data => {
    const chosen = new Set(ids);
    return { ...data, tracks: data.tracks.map(t => (chosen.has(t.id) ? own(t, owner) : t)) };
  },

  // Reparto inicial, una sola vez: estos artistas quedan solo para Hesu.
  splitOwners: data => (data.owners ? data : {
    ...data, owners: 1,
    tracks: data.tracks.map(t => (/^(olivia rodrigo|5 ?sos|5 seconds of summer)\b/i.test(t.artist ?? '') ? own(t, 'hesu') : t)),
  }),

  saveAlbum: (album, who = {}) => data => {
    const mine = new Set(album.tracks.map(t => t.url));
    const existing = albumsOf(data).find(a => a.id === album.id)
      ?? albumsOf(data).find(a => mine.size && new Set(data.tracks.filter(t => t.albumId === a.id).map(t => t.url)).isSupersetOf(mine));
    if (existing) {
      const hidden = data.tracks.some(t => t.albumId === existing.id && !visible(t, who.profile));
      return hidden ? { ...data, tracks: data.tracks.map(t => (t.albumId === existing.id ? share(t, who) : t)) } : data;
    }
    const tracks = [...data.tracks];
    for (const track of album.tracks) {
      const at = tracks.findIndex(t => t.url === track.url && !t.albumId);
      // Una canción suelta pasa al álbum con su id, y así conserva favoritos y playlists.
      if (at >= 0) tracks.push({ ...share(tracks.splice(at, 1)[0], who), albumId: album.id });
      else tracks.push(stored(track, tracks.some(t => t.id === track.id) ? `${album.id}#${track.id}`.slice(0, 500) : track.id, album.id, who.owner));
    }
    const { id, title: name, artist, year, cover } = album;
    return withAlbums({ ...data, tracks: number(tracks) }, [...albumsOf(data), { id, name, artist, year, cover }]);
  },

  // Lo que solo ve el otro perfil se queda.
  removeAlbum: (id, profile) => data => {
    const inside = data.tracks.filter(t => t.albumId === id), gone = inside.filter(t => visible(t, profile));
    const next = ops.removeTracks(gone.map(t => t.id))(data);
    return gone.length < inside.length ? next : withAlbums(next, albumsOf(data).filter(a => a.id !== id));
  },

  removeTracks: ids => data => {
    const gone = new Set(ids);
    return {
      ...data, tracks: number(data.tracks.filter(t => !gone.has(t.id))),
      playlists: data.playlists.map(p => (p.ids.some(id => gone.has(id)) ? { ...p, ids: p.ids.filter(id => !gone.has(id)) } : p)),
    };
  },

  // Deshace un borrado: repone lo que estaba en «before» y ya no está.
  restore: (before, trackIds, albumId) => data => {
    const wanted = new Set(trackIds), has = new Set(data.tracks.map(t => t.id));
    const merge = (now, then, keep) => {
      const result = [...now];
      then.forEach((item, i) => { if (keep(item)) result.splice(Math.min(i, result.length), 0, item); });
      return result;
    };
    const album = albumsOf(before).filter(a => a.id === albumId && !albumsOf(data).some(x => x.id === albumId));
    return withAlbums({
      ...data,
      tracks: number(merge(data.tracks, before.tracks, t => wanted.has(t.id) && !has.has(t.id))),
      playlists: data.playlists.map(p => {
        const then = before.playlists.find(x => x.id === p.id);
        return then ? { ...p, ids: merge(p.ids, then.ids, id => wanted.has(id) && !p.ids.includes(id)) } : p;
      }),
    }, merge(albumsOf(data), albumsOf(before), a => album.includes(a)));
  },

  // Agrupa canciones en un álbum existente o en uno nuevo.
  assign: (trackIds, album) => data => {
    const exists = albumsOf(data).some(a => a.id === album.id);
    if (!exists && !album.name) return data;
    const moving = new Set(trackIds);
    const next = { ...data, tracks: number([...data.tracks.filter(t => !moving.has(t.id)), ...data.tracks.filter(t => moving.has(t.id)).map(t => ({ ...t, albumId: album.id }))]) };
    return exists ? next : withAlbums(next, [...albumsOf(data), album]);
  },

  setCover: (id, url) => data => {
    if (data.playlists.some(p => p.id === id)) return editPlaylist(data, id, () => ({ cover: url || undefined }));
    return withAlbums(data, albumsOf(data).map(({ baseCover, ...a }) => {
      if (a.id !== id) return baseCover === undefined ? a : { ...a, baseCover };
      const original = baseCover ?? a.cover ?? '';
      return url ? { ...a, cover: url, baseCover: original } : { ...a, cover: original };
    }));
  },

  createPlaylist: (id, name, tracks, who) => data => {
    if (data.playlists.some(p => p.id === id)) return data;
    const next = addMissing(data, tracks, who);
    return { ...next, playlists: [...next.playlists, { id, name, ids: [...new Set(tracks.map(t => findTrack(next, t).id))] }] };
  },
  renamePlaylist: (id, name) => data => editPlaylist(data, id, () => ({ name })),
  removePlaylist: id => data => ({ ...data, playlists: data.playlists.filter(p => p.id !== id) }),
  restorePlaylist: (playlist, at) => data =>
    (data.playlists.some(p => p.id === playlist.id) ? data : { ...data, playlists: data.playlists.toSpliced(at, 0, playlist) }),
  addToPlaylist: (id, tracks, who) => data => {
    const next = addMissing(data, tracks, who);
    return editPlaylist(next, id, p => ({ ids: [...new Set([...p.ids, ...tracks.map(t => findTrack(next, t).id)])] }));
  },
  // target: canción cuyo lugar ocupa.
  moveInPlaylist: (id, trackId, target) => data => editPlaylist(data, id, p => {
    const from = p.ids.indexOf(trackId), to = p.ids.indexOf(target);
    return from < 0 || to < 0 ? {} : { ids: p.ids.toSpliced(from, 1).toSpliced(to, 0, trackId) };
  }),
  removeFromPlaylist: (id, trackId) => data => editPlaylist(data, id, p => ({ ids: p.ids.filter(x => x !== trackId) })),
  insertInPlaylist: (id, trackId, at) => data => editPlaylist(data, id, p => (p.ids.includes(trackId) ? {} : { ids: p.ids.toSpliced(at, 0, trackId) })),
};
