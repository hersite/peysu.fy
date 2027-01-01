import test from 'node:test';
import assert from 'node:assert/strict';
import { queryOf } from '../web/js/archive.js';
import { genreOf } from '../web/js/genre.js';
import { artistsOf, derive, EMPTY, ops } from '../web/js/library.js';

const url = name => `https://archive.org/download/disco/${name}.mp3`;
const track = name => ({ id: `disco/${name}.mp3`, title: name, artist: 'Ana', url: url(name), duration: 60, cover: 'https://x.test/c.jpg' });
const album = { id: 'disco', title: 'Disco', artist: 'Ana', year: '2004', cover: 'https://x.test/c.jpg', tracks: [track('uno'), track('dos')] };
const run = (data, ...list) => list.reduce((d, op) => op(d), data);
const old = { ...EMPTY, extra: 1, tracks: [{ id: 'viejo', type: 'url', title: 'uno', artist: 'Ana', url: url('uno'), folderId: 'f' }] };

test('guardar un álbum adopta la canción suelta y conserva lo desconocido', () => {
  const data = run(old, ops.saveAlbum(album));
  assert.deepEqual(derive(data).albums[0].tracks.map(t => t.id), ['viejo', 'disco/dos.mp3']);
  assert.equal(data.extra, 1);
  assert.equal(data.tracks[0].folderId, 'f');
  assert.equal(run(data, ops.saveAlbum(album)), data);
  assert.equal(old.tracks.length, 1);
});

test('quitar un álbum se puede deshacer aunque haya cambios en medio', () => {
  const before = run(EMPTY, ops.saveAlbum(album), ops.createPlaylist('p', 'P', album.tracks));
  const after = run(before, ops.removeAlbum('disco'), ops.renamePlaylist('p', 'Otra'));
  assert.deepEqual([after.tracks.length, after.playlists[0].ids.length, after.v11.albums.length], [0, 0, 0]);
  const back = run(after, ops.restore(before, before.tracks.map(t => t.id), 'disco'));
  assert.deepEqual([back.tracks, back.v11, back.playlists[0].ids, back.playlists[0].name], [before.tracks, before.v11, before.playlists[0].ids, 'Otra']);
});

test('las playlists aceptan canciones nuevas, sin repetir, y se reordenan', () => {
  let data = run(old, ops.createPlaylist('p', 'P', [track('uno')]), ops.addToPlaylist('p', album.tracks), ops.addToPlaylist('p', [track('tres')]));
  assert.deepEqual(data.playlists[0].ids, ['viejo', 'disco/dos.mp3', 'disco/tres.mp3']);
  data = run(data, ops.moveInPlaylist('p', 'disco/tres.mp3', 'viejo'));
  assert.deepEqual(derive(data).playlists[0].tracks.map(t => t.title), ['tres', 'uno', 'dos']);
  data = run(data, ops.moveInPlaylist('p', 'disco/tres.mp3', 'disco/dos.mp3'));
  assert.deepEqual(derive(data).playlists[0].tracks.map(t => t.title), ['uno', 'dos', 'tres']);
});

test('la portada propia se puede revertir y las sueltas se agrupan', () => {
  let data = run(EMPTY, ops.saveAlbum(album), ops.setCover('disco', 'https://x.test/1.jpg'), ops.setCover('disco', 'https://x.test/2.jpg'));
  assert.deepEqual([derive(data).albums[0].cover, derive(data).albums[0].custom], ['https://x.test/2.jpg', true]);
  data = run(data, ops.setCover('disco', ''));
  assert.deepEqual([derive(data).albums[0].cover, derive(data).albums[0].custom], [album.cover, false]);
  data = run(data, ops.ensure([track('tres')]), ops.assign(['disco/tres.mp3'], { id: 'n', name: 'Nuevo', artist: 'Ana', year: '', cover: '' }));
  assert.deepEqual(derive(data).albums.map(a => [a.title, a.tracks.length]), [['Nuevo', 1], ['Disco', 2]]);
});

test('lo guardado para un perfil no lo ve el otro, hasta que también lo guarda', () => {
  let data = run(EMPTY, ops.saveAlbum(album, { profile: 'hesu', owner: 'hesu' }));
  const see = profile => { const v = derive(data, {}, profile); return [v.albums.length, v.tracks.length]; };
  assert.deepEqual([see('hesu'), see('pey')], [[1, 2], [0, 0]]);
  assert.equal(run(data, ops.removeAlbum('disco', 'pey')).tracks.length, 2);
  data = run(data, ops.saveAlbum({ ...album, id: 'otro-id' }, { profile: 'pey', owner: 'pey' }));
  assert.deepEqual([see('hesu'), see('pey'), data.tracks.length], [[1, 2], [1, 2], 2]);
  data = run(data, ops.setOwner(['disco/uno.mp3'], 'pey'), ops.removeAlbum('disco', 'hesu'));
  assert.deepEqual([see('hesu'), see('pey')], [[0, 0], [1, 1]]);
});

test('el reparto inicial se aplica una sola vez', () => {
  const by = (id, artist) => ({ id, type: 'url', url: url(id), title: id, artist });
  const data = run({ ...EMPTY, tracks: [by('a', '5 seconds of summer'), by('b', 'Olivia Rodrigo'), by('c', 'Ana')] }, ops.splitOwners);
  assert.deepEqual(data.tracks.map(t => t.owner), ['hesu', 'hesu', undefined]);
  const shared = run(data, ops.setOwner(['a'], ''));
  assert.equal(run(shared, ops.splitOwners), shared);
});

test('agrupa por artista, con las colaboraciones en cada uno', () => {
  const list = artistsOf([{ artist: 'Beyoncé, Ana' }, { artist: 'beyonce' }, { artist: 'Tyler, The Creator' }]);
  assert.deepEqual(list.map(a => [a.name, a.tracks.length]), [['Ana', 1], ['Beyoncé', 2], ['Tyler, The Creator', 1]]);
});

test('editar una canción o un álbum cambia nombres, artista y género', () => {
  let data = run(EMPTY, ops.saveAlbum({ ...album, tracks: [track('uno'), { ...track('dos'), artist: 'Ana, Luis' }] }));
  data = run(data, ops.editTracks({ 'disco/uno.mp3': { title: 'Nuevo', ownGenre: 'rock' } }), ops.editAlbum('disco', { name: 'Otro', artist: 'Eva', year: '2010' }));
  const [found] = derive(data).albums;
  assert.deepEqual([found.title, found.artist, found.year], ['Otro', 'Eva', '2010']);
  assert.deepEqual(found.tracks.map(t => [t.title, t.artist]), [['Nuevo', 'Eva'], ['dos', 'Ana, Luis']]);
  assert.deepEqual(found.tracks.map(t => genreOf(t, { eva: 'pop', ana: 'jazz' })), ['rock', 'jazz']);
  assert.equal(run(data, ops.saveAlbum(album)).tracks.length, 2);
  const [all] = derive(run(data, ops.editAlbum('disco', { artist: 'Feid', all: true }))).albums;
  assert.deepEqual([all.title, all.artist, ...all.tracks.map(t => t.artist)], ['Otro', 'Feid', 'Feid', 'Feid']);
  assert.deepEqual(run(data, ops.setArtistCover('eva', 'x'), ops.setArtistCover('ana', 'y'), ops.setArtistCover('eva', '')).artistCovers, { ana: 'y' });
});

test('la búsqueda exige cada palabra en el título o en el artista', () => {
  assert.equal(queryOf('Angel & Khriz'), 'mediatype:audio AND (title:"Angel" OR creator:"Angel") AND (title:"Khriz" OR creator:"Khriz")');
  assert.equal(queryOf('bossa nova', true), 'mediatype:audio AND "bossa nova"');
  assert.equal(queryOf('"(-)'), '');
});
