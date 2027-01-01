// Coreografías, sin DOM. Cada una es una lista de pasos [tiempo, postura] que se repite
// cada «beats» tiempos de la canción; entre paso y paso, el esqueleto se mueve solo.
//
// Postura (todo opcional; lo que falta viene del paso anterior):
//   x, j      desplazamiento lateral y salto de todo el cuerpo
//   b, y      cadera hacia un lado y hacia abajo, con los pies plantados
//   lean, sq  inclinación del torso y estirado (1 = normal)
//   hr        giro de la cabeza          rot, spin  voltereta (grados) y giros (vueltas)
//   lf, rf    pie: [hacia fuera, altura, giro]
//   lh, rh    mano: nombre, [hacia fuera, hacia abajo] desde el hombro, o ['@boca', fuera, abajo]
//   la, ra    giro de lo que lleva en la mano     m  boca abierta, de 0 a 1
export const HANDS = {
  rest: [.42, .8], down: [.15, .95], hip: [.5, .62], out: [.98, .05], low: [.8, .58], up: [.32, -.93], high: [.1, -1], wide: [.72, -.68], bent: [.75, -.3],
  chest: ['@chest', 5, 0], belly: ['@belly', 6, 0], mouth: ['@mouth', 7, 7], ear: ['@ear', 0, 0], eyes: ['@eyes', 9, 1], knee: ['@belly', 13, 13], cross: ['@chest', -9, 3], clap: ['@chest', 1.5, -2], over: ['@top', 2, -3],
};
const NEUTRAL = { x: 0, j: 0, b: 0, y: 0, lean: 0, sq: 1, hr: 0, rot: 0, spin: 0, lf: [0, 0, 0], rf: [0, 0, 0], lh: HANDS.rest, rh: HANDS.rest, la: 0, ra: 0, m: 0 };

const SWAP = { lf: 'rf', rf: 'lf', lh: 'rh', rh: 'lh', la: 'ra', ra: 'la' }, NEGATE = ['x', 'b', 'lean', 'hr', 'rot', 'spin'];
const flip = pose => Object.fromEntries(Object.entries(pose).map(([key, value]) => [SWAP[key] ?? key, NEGATE.includes(key) || key === 'la' || key === 'ra' ? -value : value]));
const dance = (beats, keys, extra = {}) => ({ beats, keys, ...extra });
// La segunda mitad repite la primera hacia el otro lado.
const both = (beats, keys, extra) => dance(beats * 2, [...keys, ...keys.map(([at, pose]) => [at + beats, flip(pose)])], extra);

const L = (out, lift = 0, turn = 0) => [out, lift, turn];
const F = L(0);
const sing = { hold: { r: 'mic' }, sings: true };
const GUITAR = { body: 'guitar' }, strum = [['@belly', 3, -4], ['@belly', 4, 4]];
// Rasgueo de la mano izquierda en cada medio tiempo.
const strumming = beats => Array.from({ length: beats * 2 }, (_, i) => [i / 2, { lh: strum[i % 2] }]);

export const DANCES = {
  /* ---------- Ratos tranquilos ---------- */
  rest: dance(4, [[0, { sq: 1 }], [2, { sq: 1.03 }]], { calm: true }),
  look: dance(8, [[0, { hr: 0, b: 0 }], [1, { hr: -12, b: -2 }], [3, { hr: -12, b: -2 }], [4, { hr: 12, b: 2, rh: 'eyes' }], [7, { hr: 12, b: 2, rh: 'eyes' }], [7.6, { rh: 'rest' }]]),
  tap: dance(2, [[0, { rf: L(1), lh: 'hip', rh: 'hip', b: -2, hr: -3 }], [.5, { rf: L(1, 0, -24) }], [1, { rf: L(1), hr: 3 }], [1.5, { rf: L(1, 0, -24) }]]),
  snap: both(2, [[0, { b: -3, lh: 'bent', rh: 'low', hr: -6, rf: L(0, 2) }], [1, { lh: 'wide', y: 2, rf: F }]]),
  stretch: dance(8, [[0, {}], [2, { lh: 'high', rh: 'high', sq: 1.09, m: .1 }], [3.5, { lh: 'high', rh: 'high', lean: -12, sq: 1.09 }], [5, { lean: 12 }], [6.5, { lean: 0, lh: 'rest', rh: 'rest', sq: 1 }]]),
  hello: dance(6, [[0, { rh: 'wide', hr: 6, lf: F }], [.7, { rh: 'up' }], [1.4, { rh: 'wide' }], [2.1, { rh: 'up' }], [3, { rh: 'rest', hr: 0 }], [5, { lh: 'hip' }]]),
  sip: dance(8, [[0, { rh: 'bent', b: 1 }], [2, { rh: ['@mouth', 5, 5], ra: -28, hr: -6 }], [4.5, { rh: ['@mouth', 5, 5], ra: -40 }], [5.5, { rh: 'bent', ra: 0, hr: 4 }], [7, { sq: 1.03 }]], { hold: { r: 'cup' } }),

  /* ---------- Para todo ---------- */
  sidestep: both(4, [[0, { x: -6, lf: F, rf: F, lh: 'bent', rh: 'low' }], [.5, { rf: L(-4, 5), y: -1 }], [1, { rf: L(-5), y: 3, lh: 'low', rh: 'bent' }], [2, { x: 0, rf: F, lf: F, lh: 'bent', rh: 'bent', y: 0 }], [2.5, { lf: L(-4, 5) }], [3, { x: 4, lf: L(-5), y: 3, lh: 'chest', rh: 'out' }]]),
  jumpingjack: dance(2, [[0, { j: 0, y: 4, lf: L(-3), rf: L(-3), lh: 'down', rh: 'down' }], [.5, { j: 9, y: 0, lf: L(5, 1, -10), rf: L(5, 1, -10), lh: 'wide', rh: 'wide' }], [1, { j: 0, y: 5, lf: L(9), rf: L(9), lh: 'high', rh: 'high', m: .7 }], [1.5, { j: 8, y: 0, lf: L(2, 1), rf: L(2, 1), lh: 'out', rh: 'out', m: 0 }]]),
  floss: dance(4, [[0, { b: -5, lh: [.9, .5], rh: ['@belly', -10, 8] }], [.5, { b: 5, lh: ['@belly', -10, 8], rh: [.9, .5] }], [1, { b: -5, lh: [.9, .5], rh: ['@belly', -10, 8] }], [1.5, { b: 5, lh: ['@belly', -2, 10], rh: [.95, .2] }], [2, { b: 5, rh: [.9, .5], lh: ['@belly', -10, 8] }], [2.5, { b: -5, rh: ['@belly', -10, 8], lh: [.9, .5] }], [3, { b: 5, rh: [.9, .5], lh: ['@belly', -10, 8] }], [3.5, { b: -5, rh: ['@belly', -2, 10], lh: [.95, .2] }]]),
  macarena: dance(16, [[0, { rh: 'out', lh: 'rest' }], [1, { lh: 'out' }], [2, { rh: 'wide' }], [3, { lh: 'wide' }], [4, { rh: 'cross' }], [5, { lh: 'cross' }], [6, { rh: 'ear' }], [7, { lh: 'ear' }], [8, { rh: 'belly' }], [9, { lh: 'belly' }], [10, { rh: 'hip', b: 0 }], [11, { lh: 'hip' }], [12, { b: -6, y: 3 }], [13, { b: 6 }], [14, { b: -6, spin: 0 }], [15, { b: 0, j: 8, spin: .5 }], [16, { spin: 1, j: 0, y: 0 }]], { ease: 'sharp' }),
  twist: both(2, [[0, { b: -4, y: 4, lf: L(0, 0, -22), rf: L(0, 0, 22), lh: 'chest', rh: 'out', lean: 5 }], [1, { b: 3, y: 7, lf: L(0, 0, 22), rf: L(0, 0, -22), lh: 'out', rh: 'chest', lean: -5 }]]),
  cancan: both(4, [[0, { lh: 'hip', rh: 'hip', y: 3, rf: F }], [.5, { j: 3, y: 0, rf: L(-2, 9) }], [1, { j: 0, y: 3, rf: F }], [1.6, { j: 5, y: 0, rf: L(12, 15, -55), lean: -10, lh: 'wide', rh: 'wide', m: .6 }], [2.4, { j: 0, y: 3, rf: F, lean: 0, m: 0 }], [3, { lh: 'clap', rh: 'clap' }]]),
  spinjump: dance(8, [[0, { lf: F, rf: F, lh: 'low', rh: 'low', y: 5, spin: 0 }], [1, { y: 8, lean: -8, lh: 'down', rh: 'cross' }], [2, { j: 14, y: -1, spin: 1, lh: 'chest', rh: 'chest', lean: 0, lf: L(-4), rf: L(-4) }], [3, { j: 0, y: 8, spin: 2, lf: L(5), rf: L(5), lh: 'out', rh: 'out' }], [4, { y: 1, spin: 2, lh: 'wide', rh: 'wide', m: .8 }], [5, { b: -5, y: 4, lh: 'hip', m: 0 }], [6, { b: 5, rh: 'hip' }], [7, { b: 0, y: 2 }], [8, { spin: 2 }]]),

  /* ---------- Cantar ---------- */
  sing: both(4, [[0, { rh: 'mouth', lh: 'low', b: -3, m: .3, rf: L(1, 0, -8), ra: 0 }], [1, { rh: 'mouth', lh: 'out', m: 1, hr: -8, lean: -4 }], [2, { rh: 'mouth', lh: 'chest', m: .4, b: 2, y: 2, hr: 0 }], [3, { rh: 'mouth', lh: 'wide', m: .9, hr: 8, lean: 4 }]], { ...sing, fixed: { rh: 'mouth' } }),
  bignote: dance(8, [[0, { rh: 'mouth', lh: 'chest', y: 5, m: .3, lean: 6, hr: 8 }], [1, { y: 7, m: .2 }], [2, { y: -1, lean: -14, hr: -16, m: 1, lh: 'wide', sq: 1.06, lf: L(5), rf: L(3) }], [5, { lean: -17, hr: -18, m: 1, lh: 'high' }], [6, { lean: 0, hr: 0, m: 0, lh: 'low', y: 3, sq: 1, lf: F, rf: F }], [7, { rh: 'mouth', lh: 'chest', hr: 6 }]], sing),
  crowd: dance(8, [[0, { rh: 'mouth', lh: 'low', m: .9, b: -3 }], [1, { m: .3, b: 3 }], [2, { m: 1, b: -3 }], [3, { rh: [.98, -.35], ra: 55, m: 0, lean: 8, lh: 'ear', b: 5, rf: L(7), y: 3 }], [6, { rh: [.98, -.35], ra: 55, lh: 'ear', hr: 8 }], [7, { rh: 'mouth', ra: 0, lh: 'up', m: .8, lean: 0, rf: F, y: 0, hr: 0 }]], sing),
  micstand: both(4, [[0, { rh: ['@mouth', 2, 10], lh: ['@mouth', -2, 17], m: .8, b: -5, lean: 7, rf: L(3) }], [1, { m: .2, b: -2 }], [2, { m: 1, b: 5, lean: -8, hr: -8 }], [3, { m: .3, b: 3, y: 3, hr: 0 }]], { world: 'stand', sings: true }),

  /* ---------- Reggaetón y urbano ---------- */
  perreo: dance(4, [[0, { y: 8, b: -5, lean: 13, lh: 'knee', rh: 'knee', lf: L(5), rf: L(5), hr: -8 }], [.5, { y: 4, b: 5, lean: 7 }], [1, { y: 9, b: -5, lean: 13 }], [1.5, { y: 4, b: 5, lean: 7 }], [2, { y: 9, b: 5, lean: -10, rh: 'over', hr: 8 }], [2.5, { y: 4, b: -5 }], [3, { y: 10, b: 5, lean: -13 }], [3.5, { y: 5, b: -5, rh: 'knee' }]]),
  dembow: both(4, [[0, { b: -4, y: 4, lh: 'low', rh: 'bent', lf: F, rf: F }], [.75, { b: 4, y: 1, rf: L(5, 4) }], [1, { y: 5, rf: L(6), rh: 'wide' }], [1.5, { b: -4, y: 2 }], [2, { b: 5, y: 6, lh: 'chest', rf: L(6) }], [2.75, { b: -2, y: 1, rf: L(0, 5), rh: 'up' }], [3, { b: -4, y: 5, rf: F, rh: 'low' }]]),
  gasolina: both(4, [[0, { rh: 'bent', lh: 'hip', y: 4, b: -3, lean: 6 }], [.5, { rh: ['@chest', 10, 2], y: 7 }], [1, { rh: 'bent', y: 4 }], [1.5, { rh: ['@chest', 10, 2], y: 7 }], [2, { rh: 'high', lh: 'low', y: 1, b: 4, lean: -8, m: .8, rf: L(4, 4, -12) }], [3, { rh: 'up', y: 5, rf: L(4), m: 0 }]]),
  boss: both(4, [[0, { lh: 'cross', rh: 'cross', lean: -5, y: 2, hr: -6 }], [1, { y: 5, hr: 4 }], [2, { rh: [.98, -.2], lh: 'cross', lean: 8, b: 4, hr: 10, rf: L(5) }], [3, { rh: [.98, -.2], y: 5 }]], { ease: 'sharp' }),

  /* ---------- Hip hop ---------- */
  runningman: both(1, [[0, { rf: L(-1, 10, 10), lf: L(0), y: 3, lh: 'bent', rh: ['@belly', 11, -3], lean: 7 }], [.5, { rf: L(5), lf: L(5), y: 6, lh: ['@belly', 11, -3], rh: 'bent' }]]),
  moonwalk: dance(8, [[0, { x: 13, lf: L(2), rf: L(-4, 1, -26), lean: 9, lh: 'low', rh: 'hip', hr: 5 }], [1, { x: 8, lf: L(-4, 1, 26), rf: L(4) }], [2, { x: 3, lf: L(4), rf: L(-4, 1, -26) }], [3, { x: -3, lf: L(-4, 1, 26), rf: L(4) }], [4, { x: -9, lf: L(4), rf: L(-4, 1, -26) }], [5, { x: -13, lf: F, rf: F, spin: 0, lean: 0, rh: 'over' }], [6, { x: -13, spin: 1, j: 4, lh: 'chest' }], [7, { x: -6, spin: 1, j: 0, lf: L(4), rf: L(0, 0, -30), lh: 'low', rh: 'over', y: 3, hr: 12 }], [8, { spin: 1, x: 13 }]]),
  robot: dance(8, [[0, { lh: [.75, -.4], rh: [.75, .5], hr: 0 }], [1, { lh: [.75, .5], rh: [.75, -.4], hr: 14 }], [2, { lean: 10, hr: 0 }], [3, { lean: -10, lh: 'out', rh: 'out' }], [4, { lean: 0, lh: [.98, .3], rh: [.98, -.3], y: 4 }], [5, { lh: [.98, -.3], rh: [.98, .3], hr: -14 }], [6, { y: 0, rf: L(3, 5), lh: [.75, -.4], rh: [.75, -.4] }], [7, { rf: F, lf: L(3, 5), hr: 0, rh: 'low' }]], { ease: 'robot' }),
  headspin: dance(8, [[0, { rot: 0, spin: 0, y: 5, lh: 'low', rh: 'low', lf: F, rf: F }], [1, { rot: 90, y: 0, lh: 'up', rh: 'up' }], [2, { rot: 180, spin: 0, lf: L(9, 2, -30), rf: L(9, 2, -30), lh: 'wide', rh: 'wide' }], [4, { rot: 180, spin: 2, lf: L(-3, 6), rf: L(9, 0, -30) }], [6, { rot: 180, spin: 4, lf: L(9, 0, -30), rf: L(-3, 6) }], [7, { rot: 280, spin: 4, lf: F, rf: F, lh: 'low', rh: 'low' }], [7.6, { rot: 360, spin: 4, y: 7, lh: 'cross', rh: 'cross' }], [8, { rot: 360, spin: 4 }]]),
  toprock: both(4, [[0, { lf: F, rf: F, lh: 'chest', rh: 'chest', y: 2 }], [.5, { rf: L(-13, 5, 10), b: 3, lean: -8 }], [1, { rf: L(-13, 1), lh: 'out', rh: 'out', y: 4 }], [2, { rf: F, j: 3, lh: 'chest', rh: 'chest', y: 1, lean: 0 }], [3, { j: 0, y: 6, b: -3, lh: 'cross', rh: 'bent' }]], { ease: 'sharp' }),
  rap: both(4, [[0, { rh: 'mouth', lh: [.9, .25], m: .9, lean: 8, y: 4, b: 3 }], [.5, { lh: [.6, -.1], m: .3 }], [1, { lh: [.95, .3], m: 1, y: 6 }], [1.5, { lh: 'chest', m: .4 }], [2, { lh: 'out', m: .9, lean: -4, b: -3, y: 3 }], [2.5, { lh: 'bent', m: .3 }], [3, { lh: [.9, -.4], m: 1, y: 6 }]], { ...sing, fixed: { rh: 'mouth' } }),
  boombox: both(4, [[0, { lh: ['@ear', 2, -8], rh: 'low', b: -4, y: 3, hr: -8 }], [1, { rh: 'bent', y: 6, rf: L(3, 0, -20) }], [2, { b: 4, y: 3, rf: F, hr: 6 }], [3, { rh: 'low', y: 6, lf: L(3, 0, -20) }]], { hold: { l: 'boombox' }, fixed: { lh: ['@ear', 2, -8], rh: 'low' } }),

  /* ---------- Pop ---------- */
  routine: both(4, [[0, { rh: 'high', lh: 'hip', b: -5, lf: L(4), rf: L(4, 0, -16) }], [1, { rh: ['@belly', -8, 10], b: 5, y: 3 }], [2, { lh: 'chest', rh: 'chest', b: 0, y: 6, spin: 0, lf: F, rf: F }], [2.5, { j: 5, spin: .5, y: 0 }], [3, { j: 0, spin: 1, y: 4, lh: 'wide', rh: 'low', hr: -10, m: .6 }], [3.6, { spin: 1, m: 0 }], [4, { spin: 1 }]], { ease: 'sharp' }),
  clapjump: dance(4, [[0, { lh: 'wide', rh: 'wide', y: 5 }], [.5, { j: 11, lh: 'over', rh: 'over', y: 0, lf: L(2, 3), rf: L(2, 3), m: .8 }], [1, { j: 0, y: 6, lh: 'wide', rh: 'wide', lf: F, rf: F, m: 0 }], [2, { y: 1, lh: 'clap', rh: 'clap', b: -4 }], [2.5, { lh: 'bent', rh: 'bent' }], [3, { lh: 'clap', rh: 'clap', b: 4 }], [3.5, { b: 0, lh: 'bent', rh: 'bent' }]]),
  disco: both(4, [[0, { rh: 'high', lh: 'hip', b: 5, lean: -7, rf: L(5, 0, -18), hr: 9 }], [1, { rh: ['@belly', -11, 9], b: -4, lean: 9, y: 4, hr: -6 }], [2, { rh: 'high', b: 5, lean: -7, y: 0, hr: 9 }], [3, { rh: ['@belly', -11, 9], b: -4, lean: 9, y: 4, hr: -6 }]], { back: 'ball', ease: 'sharp' }),
  idol: both(4, [[0, { rh: 'eyes', lh: 'hip', b: -4, hr: 8, rf: L(1, 0, -14) }], [1, { b: 4, y: 3 }], [2, { lh: ['@top', 4, 2], rh: ['@top', 4, 2], b: 0, y: 0, sq: 1.04, rf: F }], [3, { lh: ['@top', 4, 2], rh: ['@top', 4, 2], y: 4, b: 4, sq: 1 }]]),

  /* ---------- Rock ---------- */
  guitar: dance(8, [...strumming(8), [0, { rh: ['@belly', 22, -13], lean: -8, y: 3, lf: L(5), rf: L(5), hr: -4 }], [1, { y: 5, hr: 9 }], [2, { rh: ['@belly', 27, -16], y: 3, hr: -4 }], [3, { y: 5, hr: 9 }], [4, { rh: ['@belly', 19, -11], lean: 6, b: 4, y: 3, hr: -4 }], [5, { y: 5, hr: 9 }], [6, { rh: ['@belly', 25, -15], b: -3, hr: -4 }], [7, { y: 5, lean: -4, hr: 9 }]], GUITAR),
  solo: dance(8, [...strumming(8), [0, { rh: ['@belly', 18, -10], y: 9, lean: -15, hr: -14, lf: L(9), rf: L(7), m: .5 }], [1, { rh: ['@belly', 27, -16] }], [2, { rh: ['@belly', 20, -12], lean: -20 }], [3, { rh: ['@belly', 28, -17], m: 1, hr: -20 }], [4, { rh: ['@belly', 23, -14], y: 2, lean: 0, hr: 0, m: 0, j: 0 }], [5, { j: 13, lf: L(8, 5, -20), rf: L(1, 8, 20), y: 0, m: .9 }], [6, { j: 0, y: 9, lf: L(7), rf: L(7), m: 0 }], [7, { y: 4, lean: 8, hr: 12 }]], { ...GUITAR, back: 'amp' }),
  windmill: dance(4, [[0, { lh: 'high', rh: ['@belly', 23, -14], lean: -8, lf: L(6), rf: L(6), hr: -8 }], [.5, { lh: 'out' }], [1, { lh: ['@belly', 4, 3], y: 6, hr: 10, lean: 6 }], [1.5, { lh: 'low', y: 3 }], [2, { lh: 'high', lean: -8, y: 1, hr: -8 }], [2.5, { lh: 'out' }], [3, { lh: ['@belly', 4, 3], y: 7, hr: 10, lean: 6, m: .8 }], [3.5, { lh: 'wide', y: 3, m: 0 }]], GUITAR),
  headbang: dance(2, [[0, { hr: -14, lean: -5, lf: L(6), rf: L(6), y: 2, rh: 'up', lh: 'knee' }], [.45, { hr: 20, lean: 12, y: 7 }], [1, { hr: -14, lean: -5, y: 2 }], [1.45, { hr: 20, lean: 12, y: 7, m: .8 }]], { hold: { r: 'horns' } }),
  drums: dance(4, [[0, { lh: ['@belly', 11, 2], rh: [.8, -.45], hr: -5 }], [.5, { lh: [.75, -.3], rh: ['@belly', 11, 2], hr: 6, y: 2 }], [1, { lh: ['@belly', 11, 2], rh: [.8, -.5], hr: -5, y: 0 }], [1.5, { lh: 'up', rh: ['@belly', 11, 2], hr: 6, y: 2 }], [2, { lh: ['@belly', 13, 2], rh: 'up', hr: -8 }], [2.5, { rh: ['@belly', 21, -5], lh: 'bent', y: 3 }], [3, { lh: ['@belly', 21, -5], rh: 'wide', hr: 8, y: 0, m: .7 }], [3.5, { lh: 'wide', rh: ['@belly', 18, -4], m: 0 }]], { world: 'drums', hold: { l: 'stick', r: 'stick' } }),

  /* ---------- Cumbia ---------- */
  cumbia: both(4, [[0, { b: -4, y: 1, rh: 'high', lh: 'hip', rf: F, lf: F, hr: -6 }], [1, { rf: L(-3, 3, 10), b: 3, y: 4, rh: 'wide' }], [2, { rf: L(-6), b: 5, y: 2, rh: 'up' }], [3, { rf: L(0, 3), b: -1, y: 4, rh: 'wide', hr: 6 }]], { hold: { r: 'hanky' }, fixed: { rh: 'high', lh: 'hip' }, bounce: 1 }),
  cumbiaturn: dance(8, [[0, { lh: 'hip', rh: 'up', spin: 0, x: -7, y: 3 }], [1, { b: 4, rf: L(0, 3), x: -4 }], [2, { b: -4, rf: F, lf: L(0, 3), x: 0 }], [3, { lf: F, x: 4, b: 3 }], [4, { rh: 'high', x: 7, spin: 0, j: 0, b: 0 }], [5.5, { spin: .75, j: 3, rh: 'high', x: 2 }], [7, { spin: 1, j: 0, rh: 'wide', x: -4, y: 5 }], [8, { spin: 1, x: -7 }]], { hold: { r: 'hanky' }, bounce: 1 }),
  accordion: both(2, [[0, { lh: ['@belly', 9, -4], rh: ['@belly', 9, -4], b: -3, y: 2, hr: -7, rf: L(0, 3) }], [1, { lh: ['@belly', 18, -6], rh: ['@belly', 18, -6], b: 2, y: 4, hr: 7, rf: F }]], { body: 'accordion' }),
  guiro: dance(2, [[0, { lh: ['@belly', 15, 0], rh: ['@belly', 1, -8], b: -4, y: 2, rf: L(0, 3) }], [.5, { rh: ['@belly', -8, 2], y: 4, rf: F }], [1, { rh: ['@belly', 1, -8], b: 4, y: 2, lf: L(0, 3) }], [1.25, { rh: ['@belly', -8, 2] }], [1.5, { rh: ['@belly', 1, -8], y: 4, lf: F }], [1.75, { rh: ['@belly', -8, 2] }]], { hold: { l: 'guiro', r: 'stick' } }),

  /* ---------- Salsa y merengue ---------- */
  salsa: both(4, [[0, { lf: F, rf: F, b: 0, y: 2, lh: 'bent', rh: 'bent' }], [.5, { lf: L(0, 4) }], [1, { lf: L(6), b: -5, y: 3, lh: ['@belly', 12, -5], rh: 'bent', hr: -6 }], [2, { b: 4, y: 1, rf: L(0, 3) }], [2.4, { rf: F, lf: L(2, 4) }], [3, { lf: F, b: 3, y: 3, lh: 'bent', rh: ['@belly', 12, -5], hr: 5 }]]),
  salsaturn: dance(8, [[0, { lh: 'bent', rh: 'bent', spin: 0, y: 3, b: -4 }], [1, { rf: L(5), b: 5 }], [2, { rf: F, b: -3, lh: 'high' }], [3, { spin: 0, lh: 'high', rh: 'chest', b: 0 }], [4, { spin: 1, j: 2 }], [5, { spin: 2, j: 0, lh: 'out', rh: 'out', y: 6, lf: L(8, 0, -14), m: .7 }], [6, { spin: 2, lf: F, y: 2, b: 4, lh: 'bent', rh: 'bent', m: 0 }], [7, { b: -4, rf: L(0, 3) }], [8, { spin: 2, rf: F }]]),
  merengue: both(1, [[0, { b: -6, y: 3, lean: 6, rf: L(0, 4), lf: F, lh: 'bent', rh: ['@belly', 12, -4] }], [.5, { b: -3, y: 1, rf: L(0, 1) }]]),
  maracas: both(1, [[0, { lh: 'bent', rh: [.7, .1], b: -4, y: 2, rf: L(0, 3), hr: -5, la: -15, ra: 10 }], [.5, { lh: [.7, .1], rh: 'bent', y: 4, la: 15, ra: -10 }]], { hold: { l: 'maraca', r: 'maraca' } }),
  congas: dance(4, [[0, { lh: ['@belly', 11, 2], rh: 'bent', b: -2, hr: -5 }], [.5, { lh: 'bent', rh: ['@belly', 11, 2] }], [1, { lh: ['@belly', 11, 2], rh: [.7, -.1], hr: 5, b: 2 }], [1.5, { rh: ['@belly', 9, 2], lh: 'bent' }], [1.75, { rh: 'bent' }], [2, { lh: ['@belly', 13, 2], rh: 'up', b: -3, hr: -6 }], [3, { rh: ['@belly', 13, 2], lh: 'up', b: 3, hr: 6, m: .7 }], [3.5, { lh: 'bent', rh: 'bent', m: 0 }]], { world: 'congas' }),
  trumpet: both(4, [[0, { rh: ['@mouth', 13, 3], lh: ['@mouth', 5, 6], lean: 5, y: 3 }], [1, { lean: -10, hr: -8, y: 0, rf: L(2, 0, -14) }], [2, { lean: 5, hr: 3, y: 4, b: 4, rf: F }], [3, { lean: -10, hr: -8, y: 1 }]], { face: 'trumpet', noFlip: true }),

  /* ---------- Electrónica ---------- */
  dj: dance(8, [[0, { lh: ['@belly', 15, 7], rh: ['@belly', 15, 6], hr: 5 }], [.5, { lh: ['@belly', 21, 7], hr: -3 }], [1, { lh: ['@belly', 14, 7], hr: 5 }], [1.5, { lh: ['@belly', 21, 7] }], [2, { rh: 'ear', hr: 10, lh: ['@belly', 15, 7] }], [3.5, { rh: 'ear', lh: ['@belly', 20, 7] }], [4, { rh: 'high', lh: ['@belly', 15, 7], hr: -4, y: -1, m: .7 }], [5, { rh: 'wide', y: 2 }], [6, { rh: 'high', y: -1 }], [7, { rh: ['@belly', 15, 6], lh: ['@belly', 21, 7], y: 1, m: 0 }]], { world: 'deck', bounce: 2 }),
  drop: dance(8, [[0, { lh: 'low', rh: 'low', y: 9, lean: 5 }], [2, { y: 7, lh: 'bent', rh: 'bent' }], [3.5, { y: 11, lh: 'down', rh: 'down', hr: 8 }], [4, { j: 14, y: 0, lh: 'high', rh: 'high', m: 1, hr: -8, lf: L(3, 4), rf: L(3, 4) }], [4.5, { j: 0, y: 6, lf: L(3), rf: L(3) }], [5, { j: 12, y: 0 }], [5.5, { j: 0, y: 6 }], [6, { j: 12, y: 0 }], [6.5, { j: 0, y: 6, m: .5 }], [7.2, { lf: F, rf: F, m: 0, hr: 0 }]], { hold: { l: 'glow', r: 'glow' }, back: 'lasers' }),
  glow: dance(4, [[0, { lh: 'high', rh: 'low', b: -3, y: 2, la: -30 }], [1, { lh: 'out', rh: 'wide', y: 4, la: 30, ra: 30 }], [2, { lh: 'low', rh: 'high', b: 3, y: 2, ra: -30 }], [3, { lh: 'cross', rh: 'cross', y: 5, la: 0, ra: 0 }]], { hold: { l: 'glow', r: 'glow' }, back: 'lasers' }),
  shuffle: both(2, [[0, { lf: L(0, 6), rf: L(4, 0, 15), x: -4, lh: 'bent', rh: 'low', y: 2 }], [.5, { lf: L(5), rf: L(-2, 0, -15), x: -1 }], [1, { rf: L(0, 6), lf: L(4, 0, 15), x: 3, lh: 'low', rh: 'bent' }], [1.5, { rf: L(5), lf: L(-2, 0, -15), x: 5, y: 4 }]]),

  /* ---------- Jazz, balada y clásica ---------- */
  sax: both(4, [[0, { rh: ['@belly', 4, 1], lh: ['@belly', -3, -9], lean: 9, y: 3, b: -3 }], [1, { lean: -6, hr: -6, y: 0 }], [2, { lean: -15, hr: -10, b: 3, rf: L(3, 0, -16) }], [3, { lean: 3, y: 4, hr: 3, rf: F }]], { body: 'sax', noFlip: true }),
  charleston: both(2, [[0, { lf: L(0, 0, 24), rf: L(0, 0, -24), y: 4, lh: 'low', rh: 'bent', b: -2 }], [.5, { rf: L(11, 8, -35), y: 1, lh: 'bent', rh: 'low' }], [1, { rf: L(0, 0, 24), lf: L(0, 0, -24), y: 5, b: 2, lh: 'low', rh: 'low' }], [1.5, { lf: L(-7, 8, 20), y: 1, lh: 'wide', rh: 'wide' }]]),
  cane: both(4, [[0, { rh: 'low', lh: 'over', b: -4, rf: L(-9, 0, 20), ra: 180 }], [1, { b: -2, y: 3, lh: 'over' }], [2, { rf: F, rh: 'out', ra: 90, lh: 'low', b: 3 }], [3, { rh: 'up', ra: 20, lh: 'out', lf: L(8, 7, -30) }]], { hold: { r: 'cane' }, fixed: { rh: 'low', ra: 180 } }),
  rose: dance(8, [[0, { rh: 'chest', lh: 'chest', b: -3, hr: -6 }], [2, { rh: 'out', ra: 20, lean: 6, b: 3, hr: 6, rf: L(5), y: 4 }], [4, { rh: ['@mouth', 5, 4], ra: -35, lean: 0, b: 0, rf: F, y: 0, hr: -8 }], [6, { rh: 'high', ra: 0, lh: 'out', spin: 0 }], [7.5, { spin: 1, rh: 'high' }], [8, { spin: 1 }]], { hold: { r: 'rose' } }),
  waltz: both(6, [[0, { x: -7, lh: 'out', rh: 'chest', y: 3, lean: -5 }], [1, { x: -3, rf: L(-4, 3), y: 0, sq: 1.03 }], [2, { x: 0, rf: F, y: 0 }], [3, { x: 5, lh: 'wide', y: 4, lean: 6, rf: L(5), sq: 1 }], [4, { lf: L(-4, 3), y: 0, sq: 1.03 }], [5, { lf: F, rf: F, x: 7 }]]),
  ballet: dance(8, [[0, { lh: 'over', rh: 'over', sq: 1.05, rf: L(-5, 7, 20), spin: 0 }], [3, { spin: 3, rf: L(-5, 7, 20) }], [4, { spin: 3, rf: L(13, 10, -45), lh: 'out', rh: 'high', lean: -9, sq: 1 }], [5.5, { j: 13, lf: L(9, 2, -35), rf: L(13, 5, -45), rh: 'out', lh: 'high', lean: 0 }], [6.5, { j: 0, y: 6, lf: F, rf: L(-3), lh: 'low', rh: 'low' }], [7.3, { lean: 14, hr: 10, lh: 'out', rh: 'chest' }], [8, { spin: 3, lean: 0, y: 0 }]]),
  conductor: both(4, [[0, { rh: 'high', lh: 'low', y: 0 }], [1, { rh: ['@chest', 12, 7], lh: 'bent', y: 3, hr: 4 }], [2, { rh: ['@chest', -3, 2], lh: 'wide', lean: -5 }], [3, { rh: 'out', lh: 'out', lean: 6, hr: -6 }]], { hold: { r: 'baton' }, fixed: { rh: 'high' }, noFlip: true }),
  violin: dance(4, [[0, { lh: ['@mouth', 25, 5], rh: ['@mouth', -2, 1], hr: -7, lean: -4, ra: -65 }], [1, { rh: ['@mouth', 13, 10], b: 3, ra: -65 }], [2, { rh: ['@mouth', -2, 1], b: 0, lean: 5 }], [2.5, { rh: ['@mouth', 10, 8] }], [3, { rh: ['@mouth', -2, 1], b: -3 }], [3.5, { rh: ['@mouth', 12, 9], lean: 0 }]], { face: 'violin', hold: { r: 'bow' } }),

  /* ---------- Propios ---------- */
  prowl: both(4, [[0, { y: 9, lean: 10, lh: [.8, .75], rh: [.5, .1], lf: L(6), rf: L(3), x: -8, hr: -8 }], [1, { rf: L(3, 5), rh: [.8, .75], lh: [.5, .1], x: -3, lean: 4 }], [2, { rf: L(6), lh: [.8, .75], rh: [.5, .1], x: 3, lean: 10, hr: 8 }], [3, { x: 8, y: 5, lh: 'wide', rh: 'wide', m: 1, lean: -6 }]]),
  bellyslide: dance(8, [[0, { x: 14, rot: 0, y: 4, lh: 'wide', rh: 'wide' }], [1, { j: 9, rot: -40, lh: 'up', rh: 'up' }], [1.7, { rot: -88, j: -13, x: 8, lf: L(0, 0, 30), rf: L(0, 0, 30) }], [4, { x: -16, rot: -88, j: -13, lh: 'out', rh: 'out', m: .8 }], [5, { x: -16, rot: -30, j: 8, m: 0 }], [5.7, { rot: 0, j: 0, y: 7, lh: 'out', rh: 'out', lf: F, rf: F }], [6.5, { y: 0, x: -6, lh: 'low', rh: 'low' }], [7.3, { x: 6, b: 4, lf: L(0, 4) }]]),
  waddle: both(1, [[0, { x: -4, lean: -13, rf: L(1, 6), lh: 'low', rh: 'low' }], [.5, { x: 0, lean: 0, rf: F, y: 2 }]]),
  noodle: both(2, [[0, { b: -7, lean: 17, lh: 'wide', rh: 'low', hr: -16, y: 2 }], [1, { b: 7, lean: -17, lh: 'low', rh: 'wide', hr: 16, y: 5 }]]),
  float: dance(4, [[0, { j: 9, lh: 'low', rh: 'wide', b: -3, lf: L(-3, 3), rf: L(-3, 3) }], [2, { j: 15, lh: 'wide', rh: 'low', b: 3, spin: 0 }], [4, { spin: 0 }]], { world: 'saucer' }),

  /* ---------- Estados y reacciones ---------- */
  pause: dance(4, [[0, { sq: 1 }]]),
  yawn: dance(8, [[0, {}], [2, { lh: 'high', rh: 'mouth', m: 1, hr: -10, sq: 1.08 }], [5, { lh: 'high', rh: 'mouth', m: .9, hr: -12, sq: 1.08 }], [7, { lh: 'rest', rh: 'rest', m: 0, hr: 8, sq: .97, y: 3 }]]),
  cover: dance(1, [[0, { lh: 'ear', rh: 'ear', y: 4, b: -1.5, m: .8, lean: -3 }], [.5, { b: 1.5, lean: 3, m: 1, y: 6 }]]),
  love: dance(3, [[0, { lh: ['@top', 4, 2], rh: ['@top', 4, 2], y: 3 }], [.75, { j: 7, y: 0 }], [1.5, { j: 0, y: 4, b: -3 }], [2.25, { j: 7, y: 0, b: 3 }]]),
  letter: dance(6, [[0, { rh: 'out', lh: 'wide', y: 2, m: .6 }], [1, { rh: 'out', lh: 'up', y: 0 }], [2, { lh: 'wide', y: 3 }], [3, { lh: 'up', y: 0, m: 0 }], [4.5, { lh: 'rest', rh: 'bent' }]], { hold: { r: 'envelope' } }),
  five: dance(2.6, [[0, { rh: 'bent', y: 5 }], [.9, { rh: [.95, -.55], j: 7, x: 5, y: 0, m: .7 }], [1.5, { rh: [.95, -.55], j: 6, x: 5 }], [2.1, { rh: 'bent', j: 0, x: 0, y: 5, m: 0 }]]),
  wake: dance(2.6, [[0, { y: 9, sq: .85, lh: 'eyes', rh: 'eyes' }], [1, { y: 0, sq: 1.1, lh: 'high', rh: 'high', m: .6 }], [2, { sq: 1, lh: 'wide', rh: 'wide', m: 0 }]]),
  surprise: dance(1.6, [[0, { lh: 'wide', rh: 'wide', j: 9, m: 1, lf: L(4), rf: L(4) }], [.8, { j: 0, y: 5, lh: 'ear', rh: 'ear' }]]),
  giggle: dance(.6, [[0, { lh: 'belly', rh: 'belly', m: .8, lean: -7, y: 2 }], [.3, { lean: 7, m: .4, y: 4 }]]),
  dizzy: dance(2, [[0, { lh: 'out', rh: 'low', b: -4, hr: -14, lf: L(3) }], [1, { lh: 'low', rh: 'out', b: 4, hr: 14, rf: L(3) }]]),
  pet: dance(2, [[0, { lh: 'chest', rh: 'chest', hr: -10, b: -2 }], [1, { hr: 10, b: 2 }]]),
};
// En los pasos en espejo, la mano que sostiene algo no cambia de lado.
for (const { keys, beats, fixed, noFlip } of Object.values(DANCES)) {
  if (!fixed && !noFlip) continue;
  for (const [at, pose] of keys) {
    if (at < beats / 2) continue;
    const source = keys.find(([other]) => other === at - beats / 2)[1];
    for (const key of ['lh', 'rh', 'la', 'ra']) if (noFlip || (key in fixed)) { delete pose[key]; if (key in source) pose[key] = source[key]; }
    if (fixed) for (const [key, value] of Object.entries(fixed)) if (!(key in pose) && at === beats / 2) pose[key] = value;
  }
}

/* ---------- Muestreo: postura en cualquier instante ---------- */
const EASES = {
  soft: t => t * t * (3 - 2 * t), sharp: t => 1 - (1 - t) ** 4, robot: t => Math.min(1, t * 5),
};
const lerp = (a, b, t) => (typeof a === 'number' ? a + (b - a) * t : a.map((v, i) => v + (b[i] - v) * t));

// Mano en coordenadas del cuerpo. side: -1 izquierda, 1 derecha.
export function handAt(spec, side, rig) {
  const value = typeof spec === 'string' ? HANDS[spec] : spec, [sx, sy] = rig.shoulder;
  if (typeof value[0] !== 'string') return [50 + side * sx + side * value[0] * rig.arm * 2, sy + value[1] * rig.arm * 2];
  const [x, y] = rig.at[value[0].slice(1)];
  return [50 + side * (x + value[1]), y + value[2]];
}

function channel(keys, beats, name, t, ease, convert) {
  const own = keys.filter(([, pose]) => name in pose);
  if (!own.length) return convert(NEUTRAL[name]);
  let next = own.findIndex(([at]) => at > t);
  const after = next < 0 ? own[0] : own[next], before = next === 0 ? own.at(-1) : own[(next < 0 ? own.length : next) - 1];
  const from = before[0] > t ? before[0] - beats : before[0], to = after[0] <= t ? after[0] + beats : after[0];
  const part = to > from ? (t - from) / (to - from) : 0;
  return lerp(convert(before[1][name]), convert(after[1][name]), EASES[ease](Math.min(1, Math.max(0, part))));
}

/* ---------- Qué baila y qué viste con cada género ---------- */
// Duración de su tiempo en segundos, bailes y conjuntos posibles.
export const GENRE_STYLE = {
  urbano: { beat: .62, moves: ['perreo', 'dembow', 'gasolina', 'boss', 'sidestep', 'sing', 'crowd', 'dj'], wear: ['shades chain cap', 'shades chain', 'hoodie shades', 'cap chain'] },
  latino: { beat: .6, moves: ['perreo', 'sidestep', 'rap', 'sing', 'moonwalk', 'routine', 'gasolina', 'salsaturn', 'crowd'], wear: ['tropical shades', 'tropical chain cap', 'hoodie chain', 'shades chain'] },
  hiphop: { beat: .62, moves: ['runningman', 'moonwalk', 'robot', 'headspin', 'toprock', 'rap', 'boombox', 'boss'], wear: ['hoodie cap', 'cap chain', 'hoodie shades', 'chain beanie'] },
  pop: { beat: .5, moves: ['routine', 'clapjump', 'disco', 'idol', 'jumpingjack', 'sing', 'crowd', 'spinjump', 'macarena'], wear: ['sequins', 'sequins shades', 'headband', 'sequins headband'] },
  rock: { beat: .46, moves: ['guitar', 'solo', 'windmill', 'headbang', 'drums', 'micstand', 'bignote', 'jumpingjack'], wear: ['jacket', 'jacket shades', 'jacket bandana'] },
  cumbia: { beat: .6, moves: ['cumbia', 'cumbiaturn', 'accordion', 'guiro', 'sidestep', 'sing', 'merengue'], wear: ['folk straw', 'straw', 'folk'] },
  tropical: { beat: .44, moves: ['salsa', 'salsaturn', 'merengue', 'maracas', 'congas', 'trumpet', 'crowd'], wear: ['tropical straw', 'tropical', 'tropical shades'] },
  electronica: { beat: .47, moves: ['dj', 'drop', 'glow', 'shuffle', 'robot', 'jumpingjack'], wear: ['visor', 'visor sequins', 'hoodie visor'] },
  jazz: { beat: .56, moves: ['sax', 'charleston', 'cane', 'twist', 'micstand', 'trumpet'], wear: ['tux fedora', 'fedora shades', 'fedora'] },
  balada: { beat: .9, moves: ['micstand', 'bignote', 'rose', 'waltz', 'sing'], wear: ['tux', 'sequins'] },
  clasica: { beat: .8, moves: ['conductor', 'violin', 'ballet', 'waltz'], wear: ['tux'] },
  otro: { beat: .54, moves: ['sidestep', 'floss', 'macarena', 'twist', 'cancan', 'spinjump', 'clapjump', 'disco', 'sing', 'jumpingjack'], wear: ['', 'headband', 'shades', 'cap'] },
};
export const CALM = ['rest', 'look', 'tap', 'snap', 'stretch', 'hello', 'sip'];

// beat: tiempos transcurridos desde que empezó el baile.
export function sample(name, beat, rig) {
  const { beats, keys, ease = 'soft', bounce = 0, sorted } = DANCES[name];
  const list = sorted ?? (DANCES[name].sorted = [...keys].sort((a, b) => a[0] - b[0])), t = ((beat % beats) + beats) % beats, pose = {};
  for (const key of Object.keys(NEUTRAL)) {
    const convert = key === 'lh' ? v => handAt(v, -1, rig) : key === 'rh' ? v => handAt(v, 1, rig) : v => v;
    pose[key] = channel(list, beats, key, t, key === 'spin' || key === 'rot' ? 'soft' : ease, convert);
  }
  pose.y += bounce * Math.sin(Math.PI * t) ** 2;
  return pose;
}
export const blend = (a, b, t) => Object.fromEntries(Object.keys(b).map(key => [key, lerp(a[key], b[key], t)]));
