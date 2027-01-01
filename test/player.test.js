import test from 'node:test';
import assert from 'node:assert/strict';
import { Queue } from '../web/js/queue.js';
import { moodFor, nextMove, outfitOf } from '../web/js/mascot-companion.js';
import { Player } from '../web/js/player.js';
import { classify, genreOf, splitArtists } from '../web/js/genre.js';
import { contrast, palette } from '../web/js/theme.js';
import { DANCES, GENRE_STYLE, sample } from '../web/js/mascot-dances.js';
import { joint } from '../web/js/mascot-rig.js';
import { describe, positionAt } from '../web/js/live.js';
import { parseIdentifier, parseItem, parseLength } from '../web/js/archive.js';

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

test('la mascota se anima con el volumen, bosteza y se duerme sin música', () => {
  const mood = (volume, isPlaying = true, idle) => moodFor({ volume, isPlaying, idle });
  assert.deepEqual([mood(0), mood(10), mood(50), mood(90), mood(100)], ['sleep', 'calm', 'dance', 'wild', 'fly']);
  assert.deepEqual([mood(80, false, 1), mood(80, false, 8), mood(80, false, 20), mood(80, false)], ['pause', 'yawn', 'sleep', 'sleep']);
  assert.deepEqual([outfitOf(new Date(2026, 11, 24, 12)), outfitOf(new Date(2026, 5, 1, 3)), outfitOf(new Date(2026, 5, 1, 12))], ['santa', 'night', '']);
});

test('los bailes varían con el género y no repiten los últimos', () => {
  const seen = {};
  for (const genre of ['urbano', 'rock', 'cumbia', 'otro']) {
    let recent = []; seen[genre] = new Set();
    for (let i = 0; i < 400; i++) {
      const move = nextMove({ mood: 'dance', genre, recent, own: ['prowl'] });
      assert.ok(DANCES[move] && !recent.includes(move), move);
      seen[genre].add(move); recent = [move, ...recent].slice(0, 4);
    }
  }
  assert.ok(seen.urbano.has('perreo') && seen.rock.has('guitar') && seen.cumbia.has('accordion') && !seen.cumbia.has('guitar'));
});

test('cada coreografía es continua, también al volver a empezar', () => {
  const rig = { shoulder: [12, 50], arm: 11, at: { mouth: [0, 40], chest: [0, 52], belly: [0, 60], ear: [24, 28], eyes: [8, 26], top: [0, 8] } };
  for (const { moves } of Object.values(GENRE_STYLE)) for (const move of moves) assert.ok(DANCES[move], move);
  for (const [name, { beats, ease }] of Object.entries(DANCES)) {
    let last = sample(name, 0, rig);
    for (let t = .02; t <= beats + .01; t += .02) {
      const pose = sample(name, t, rig);
      for (const key of ['x', 'j', 'y', 'b', 'lean', 'lh', 'rh', 'lf', 'rf']) {
        const step = Math.max(...[pose[key]].flat().map((v, i) => Math.abs(v - [last[key]].flat()[i])));
        assert.ok(step < (ease === 'robot' ? 12 : 5), `${name}: ${key} salta ${step} en ${t.toFixed(2)}`);
      }
      last = pose;
    }
  }
});

test('codos y rodillas doblan hacia fuera y nada se estira de más', () => {
  const { end, bend } = joint([38, 50], [38, 60], 10, [-1, .5]);
  assert.ok(bend[0] < 30 && end[1] === 60);
  assert.equal(Math.round(joint([0, 0], [90, 0], 10, [0, 1]).end[0]), 20);
});

class FakeAudio extends EventTarget {
  paused = true; ended = false; currentTime = 0; duration = 100; volume = 1; readyState = 4; error = null; src = '';
  getAttribute() { return this.src; } removeAttribute() { this.src = ''; } load() {}
  play() { this.paused = false; return Promise.resolve(); } pause() { this.paused = true; }
  at(seconds) { this.currentTime = seconds; this.dispatchEvent(new Event('timeupdate')); }
}
const songs = ['a', 'b'].map(id => ({ id, url: `https://x.test/${id}.mp3`, title: id, artist: 'Ana', duration: 100 }));
function fading(seconds) {
  const [one, two] = [new FakeAudio(), new FakeAudio()], player = new Player(one, two);
  player.crossfade = seconds; player.setVolume(.8); player.play(songs, 0);
  return { one, two, player };
}

test('el crossfade precarga, mezcla y deja una sola canción', () => {
  const { one, two, player } = fading(10);
  one.at(50); assert.equal(two.src, '');
  one.at(75); assert.equal(two.src, songs[1].url); assert.equal(player.current.id, 'a');
  one.at(91); assert.equal(player.current.id, 'b'); assert.equal(player.audio, two); assert.equal(one.paused, false);
  clearInterval(player.fade.timer);
  player.mix(1000); player.mix(6000);
  assert.ok(Math.abs(two.volume - .8 * Math.SQRT1_2) < 1e-9 && Math.abs(one.volume - two.volume) < 1e-9);
  player.mix(11000);
  assert.deepEqual([one.paused, one.src, two.volume, player.fade], [true, '', .8, null]);
  two.at(95); assert.equal(player.current.id, 'b');
});

test('sin crossfade, o al pausar en plena mezcla, no se solapan', () => {
  const off = fading(0);
  off.one.at(95); assert.equal(off.player.current.id, 'a'); assert.equal(off.two.src, '');
  const { one, two, player } = fading(10);
  one.at(91); player.toggle();
  assert.deepEqual([one.paused, two.paused, player.fade, two.volume], [true, true, null, .8]);
});

test('el género sale de la corrección, el artista o las etiquetas', () => {
  assert.deepEqual(['Urbano latino', 'Latin Pop, Reggaeton', 'Rap/Hip Hop', 'Alternative Rock', 'Music', undefined].map(classify), ['latino', 'urbano', 'hiphop', 'rock', '', '']);
  const song = { artist: 'Willie Colón, Eva', title: 'x', genre: 'pop' };
  assert.equal(genreOf(song), 'tropical');
  assert.equal(genreOf(song, { 'willie colon': 'jazz' }), 'jazz');
  assert.deepEqual([genreOf({ artist: 'Nadie', title: 'x', genre: 'pop' }), genreOf({ artist: 'Nadie', title: 'x' })], ['pop', 'otro']);
  assert.deepEqual(splitArtists('Tyler, The Creator feat. Eva'), ['Tyler, The Creator', 'Eva']);
});

test('con cualquier color de fondo y de botones el texto se lee', () => {
  assert.equal(palette({ theme: 'dark' }), null);
  const steps = ['00', '40', '80', 'c0', 'ff'], colors = steps.flatMap(r => steps.flatMap(g => steps.map(b => `#${r}${g}${b}`)));
  for (const bg of colors) for (const accent of ['#f2a93b', '#000000', '#ffffff', bg]) {
    const { vars } = palette({ bg, accent });
    for (const ground of ['--bg', '--surface', '--raised']) for (const ink of ['--text', '--muted', '--accent-text']) {
      assert.ok(contrast(vars[ink], vars[ground]) >= 4.5, `${ink} sobre ${ground} con ${bg}`);
    }
    assert.ok(contrast(vars['--on-accent'], vars['--accent']) >= 4.5, accent);
  }
});
