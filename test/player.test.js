import test from 'node:test';
import assert from 'node:assert/strict';
import { Queue } from '../prototype/js/queue.js';
import { moodFor } from '../prototype/js/mascot-companion.js';
import { describe, positionAt } from '../prototype/js/live.js';
import { parseIdentifier, parseItem, parseLength } from '../prototype/js/archive.js';

const ids = queue => queue.items.map(item => item.track).join('');

test('avanza, retrocede y se detiene al final', () => {
  const q = new Queue(); q.set(['a', 'b', 'c'], 1);
  assert.equal(q.advance(true), true); assert.equal(q.current, 'c');
  assert.equal(q.advance(true), false); assert.equal(q.current, 'c');
  assert.equal(q.back(), true); assert.equal(q.current, 'b');
});

test('repetir una solo afecta al final natural de la canción', () => {
  const q = new Queue(); q.set(['a', 'b'], 0); q.repeat = 'one';
  q.advance(true); assert.equal(q.current, 'a');
  q.advance(); assert.equal(q.current, 'b');
  q.repeat = 'all'; q.advance(true); assert.equal(q.current, 'a');
});

test('aleatorio conserva la actual y al quitarlo vuelve el orden', () => {
  const q = new Queue(() => 0); q.set(['a', 'b', 'c', 'd'], 2);
  q.toggleShuffle(); assert.equal(q.current, 'c'); assert.equal(q.index, 0); assert.equal(q.items.length, 4);
  q.insert(['x'], true); q.toggleShuffle();
  assert.equal(ids(q), 'abcxd'); assert.equal(q.current, 'c');
});

test('insertar y quitar no cambian la canción actual', () => {
  const q = new Queue(); q.set(['a', 'b', 'c'], 1);
  q.insert(['x'], true); assert.equal(ids(q), 'abxc');
  q.remove(q.items[0].key); assert.equal(q.current, 'b'); assert.equal(ids(q), 'bxc');
});

test('interpreta enlaces y duraciones de Archive.org', () => {
  assert.equal(parseIdentifier('https://archive.org/details/DWK123?x=1'), 'DWK123');
  assert.equal(parseIdentifier('https://malo.org/details/DWK123'), '');
  assert.equal(parseIdentifier('jazz'), '');
  assert.deepEqual(['237.97', '03:57', '1:00:01', undefined, 'x'].map(parseLength), [238, 237, 3601, 0, 0]);
});

test('una publicación se convierte en álbum sin versiones repetidas', () => {
  const album = parseItem({
    metadata: { identifier: 'abc', title: '[abc001] Disco', creator: 'Ana P. (x)', date: '2004-02-01' },
    files: [
      { name: '02 dos.mp3', title: '02 Ana P. (x) - Dos', track: '2/2', length: '61' },
      { name: 'z uno.mp3', title: 'Uno', track: '1/2' }, { name: 'z uno_64kb.mp3', track: '1/2' }, { name: 'z uno.ogg', track: '1/2' },
      { name: 'uno.png', source: 'derivative', size: '30000' }, { name: 'front.jpg', source: 'original', size: '90000' },
    ],
  });
  assert.deepEqual([album.title, album.artist, album.year], ['Disco', 'Ana P. (x)', '2004']);
  assert.deepEqual(album.tracks.map(t => t.title), ['Uno', 'Dos']);
  assert.equal(album.tracks[0].url, 'https://archive.org/download/abc/z%20uno.mp3');
  assert.match(album.cover, /front\.jpg$/);
  assert.throws(() => parseItem({}), /no existe/);
});

test('la actividad sin señal reciente aparece como desconectada', () => {
  const row = { status: 'playing', track: { id: 'a' }, position: 10, moving: true, following: '', updated_at: 1000 };
  assert.equal(describe(row, 20000).status, 'playing');
  assert.equal(describe(row, 90000).status, 'offline');
  assert.equal(describe({ ...row, status: 'offline' }, 1000).status, 'offline');
  assert.equal(describe(undefined, 0).status, 'offline');
  assert.equal(positionAt(describe(row, 3000), 3500), 12.5);
  assert.equal(positionAt(describe({ ...row, moving: false }, 3000), 3500), 10);
});

test('la mascota duerme en pausa o en silencio y se anima con el volumen', () => {
  const mood = (volume, isPlaying = true) => moodFor({ volume, isPlaying });
  assert.deepEqual([mood(0), mood(80, false), mood(10), mood(50), mood(90), mood(100)], ['sleep', 'sleep', 'calm', 'dance', 'wild', 'fly']);
});
