import test from 'node:test';
import assert from 'node:assert/strict';
import { localD1 } from '../scripts/local-d1.mjs';
import { splitArtists } from '../src/social.js';
import worker from '../src/worker.js';

const KEY = 'clave-de-prueba-con-mas-de-24-caracteres';
const track = id => ({ id, type: 'url', url: `https://archive.org/download/x/${id}.mp3` });
const library = (...ids) => ({ tracks: ids.map(track), playlists: [], listeningHistory: [] });

// El Worker recuerda por módulo que ya creó las tablas v12, así que todas las
// pruebas comparten una base, como ocurre en producción.
const env = { DB: localD1(), APP_KEY: KEY };
async function call(path, { method = 'GET', body, auth = true, headers = {} } = {}) {
  const response = await worker.fetch(new Request(`https://app.test${path}`, {
    method,
    headers: {
      ...(auth && { Authorization: `Bearer ${KEY}` }),
      ...(body && { 'Content-Type': 'application/json' }),
      ...headers,
    },
    body: body && JSON.stringify(body),
  }), env);
  return { status: response.status, headers: response.headers, data: await response.json() };
}

test('sirve la página con CSS y JS incrustados', async () => {
  const response = await worker.fetch(new Request('https://app.test/'), env);
  const html = await response.text();
  assert.equal(response.status, 200);
  assert.match(html, /<title>Space Jam/);
  assert.doesNotMatch(html, /__STYLES__|__APP__/);
});

test('exige la clave y rechaza otros orígenes', async () => {
  assert.equal((await call('/api/library', { auth: false })).status, 401);
  assert.equal((await call('/api/library', { headers: { Origin: 'https://otro.test' } })).status, 403);
  assert.equal((await call('/api/login', { method: 'POST', auth: false, body: { key: 'mala' } })).status, 401);
});

test('el login entrega una cookie válida y no falsificable', async () => {
  const login = await call('/api/login', { method: 'POST', auth: false, body: { key: KEY } });
  const cookie = login.headers.get('Set-Cookie');
  assert.match(cookie, /HttpOnly; Secure; SameSite=Strict/);
  const session = cookie.split(';')[0];
  assert.equal((await call('/api/session', { auth: false, headers: { Cookie: session } })).status, 200);
  const forged = session.replace(/=\d{13}/, '=9999999999999');
  assert.equal((await call('/api/session', { auth: false, headers: { Cookie: forged } })).status, 401);
});

test('el catálogo se guarda y detecta conflictos de revisión', async () => {
  const { data: initial } = await call('/api/library');
  const body = { revision: initial.revision, data: library('a', 'b') };
  assert.equal((await call('/api/library', { method: 'PUT', body })).status, 200);
  assert.equal((await call('/api/library', { method: 'PUT', body })).status, 409);
  assert.deepEqual((await call('/api/library')).data.data, body.data);
  const bad = { revision: 1, data: { ...library(), tracks: [{ ...track('x'), url: 'javascript:1' }] } };
  assert.equal((await call('/api/library', { method: 'PUT', body: bad })).status, 400);
});

test('cada perfil tiene su propia biblioteca', async () => {
  const { data: { revision } } = await call('/api/library');
  await call('/api/library', { method: 'PUT', body: { revision, data: library('a', 'b') } });
  const change = (action, ...trackIds) =>
    call('/api/v15/library', { method: 'POST', body: { profile: 'hesu', action, trackIds } });
  assert.deepEqual((await change('add', 'a', 'b')).data.trackIds, ['a', 'b']);
  assert.deepEqual((await change('remove', 'a')).data.trackIds, ['b']);
  assert.equal((await change('add', 'desconocida')).status, 409);
  assert.deepEqual((await call('/api/v15/library?profile=pey')).data.trackIds, []);
  assert.equal((await call('/api/v15/library?profile=otro')).status, 400);
});

test('favoritos, historial, presencia y cola', async () => {
  const post = (path, body) => call(`/api/v12/${path}`, { method: 'POST', body: { profile: 'pey', ...body } });
  assert.equal((await post('favorite', { trackId: 'a', active: true })).status, 200);
  assert.equal((await post('history', { id: 'e1', trackId: 'a', title: 'T', artist: 'A' })).status, 200);
  assert.equal((await post('presence', { trackId: 'a', status: 'playing' })).status, 200);
  assert.equal((await post('queue', { revision: 0, queue: ['a'] })).status, 200);
  assert.equal((await post('queue', { revision: 0, queue: ['b'] })).status, 409);
  const { data } = await call('/api/v12/state');
  assert.equal(data.favorites.length, 1);
  assert.equal(data.history[0].event_id, 'e1');
  assert.equal(data.presence[0].status, 'playing');
  assert.deepEqual(data.queues.find(q => q.profile_id === 'pey').queue, ['a']);
});

const song = id => ({ id, albumId: 'x', title: id, artist: 'Ana', duration: 100, url: `https://archive.org/${id}.mp3`, cover: '' });
const post = (path, body) => call(`/api/v16/${path}`, { method: 'POST', body });

test('la actividad en vivo guarda canción, posición y sesión compartida', async () => {
  assert.equal((await post('live', { profile: 'hesu', status: 'playing', moving: true, track: song('a'), position: 12.5 })).status, 200);
  assert.equal((await post('live', { profile: 'pey', status: 'paused', track: song('a'), following: 'hesu' })).status, 200);
  const { data } = await call('/api/v16/live?profile=pey');
  const hesu = data.live.find(row => row.profile_id === 'hesu');
  assert.deepEqual([hesu.track.id, hesu.position, hesu.moving], ['a', 12.5, true]);
  assert.equal(data.live.find(row => row.profile_id === 'pey').following, 'hesu');
  assert.ok(data.serverTime >= hesu.updated_at);
  assert.equal((await post('live', { profile: 'hesu', status: 'playing', track: song('a'), following: 'hesu' })).status, 400);
  assert.equal((await post('live', { profile: 'hesu', status: 'playing', track: { ...song('a'), url: 'javascript:1' } })).status, 400);
  assert.equal((await post('live', { profile: 'hesu', status: 'offline' })).status, 200);
});

test('una canción enviada llega solo al otro perfil', async () => {
  await post('share', { profile: 'hesu', track: song('b'), note: ' Escúchala ' });
  const inbox = async profile => (await call(`/api/v16/live?profile=${profile}`)).data.inbox;
  const [sent] = await inbox('pey');
  assert.deepEqual([sent.track.id, sent.note, sent.seen], ['b', 'Escúchala', false]);
  assert.deepEqual(await inbox('hesu'), []);
  await post('share/seen', { profile: 'pey' });
  assert.equal((await inbox('pey'))[0].seen, true);
  await post('share/remove', { profile: 'hesu', id: sent.id });
  assert.equal((await inbox('pey')).length, 1);
  await post('share/remove', { profile: 'pey', id: sent.id });
  assert.equal((await inbox('pey')).length, 0);
});

test('el resumen cuenta reproducciones, artistas y canciones en común', async () => {
  const start = Date.now();
  const play = (profile, id, trackId, artist) => call('/api/v12/history', { method: 'POST', body: { profile, id, trackId, title: trackId, artist } });
  for (const n of [1, 2]) await play('hesu', `h${n}`, 's1', 'Ana, Luis');
  await play('hesu', 'h3', 's2', 'Luis');
  await play('pey', 'p1', 's1', 'Ana, Luis');
  const { data } = await call(`/api/v16/stats?from=${start}&to=${Date.now() + 1000}`);
  assert.deepEqual([data.profiles.hesu.plays, data.profiles.hesu.songs], [3, 2]);
  assert.deepEqual(data.profiles.hesu.artists, [{ name: 'Luis', plays: 3 }, { name: 'Ana', plays: 2 }]);
  assert.deepEqual(data.common.map(t => [t.id, t.hesu, t.pey]), [['s1', 2, 1]]);
  assert.equal((await call('/api/v16/stats?from=0&to=9999999999999')).status, 400);
  assert.deepEqual(splitArtists('Tyler, The Creator feat. Eva'), ['Tyler, The Creator', 'Eva']);
});
