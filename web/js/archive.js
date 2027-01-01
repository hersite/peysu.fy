// Lectura de Archive.org. Sin DOM: se puede probar con Node.
import { classify } from './genre.js';
const BASE = 'https://archive.org';
const first = value => (Array.isArray(value) ? value[0] : value);
const text = value => String(first(value) ?? '').trim();
const byName = new Intl.Collator('es', { numeric: true, sensitivity: 'base' });

// Archive.org da la duración como segundos ("237.97") o como "03:57".
export function parseLength(value) {
  const parts = String(value ?? '').split(':').map(Number);
  if (!value || parts.some(n => !Number.isFinite(n))) return 0;
  return Math.round(parts.reduce((total, n) => total * 60 + n, 0));
}

export function parseIdentifier(input) {
  try {
    const url = new URL(input.trim());
    if (!/^(www\.)?archive\.org$/.test(url.hostname)) return '';
    const [kind, id] = url.pathname.split('/').filter(Boolean);
    return ['details', 'download', 'embed', 'metadata'].includes(kind) && id ? decodeURIComponent(id) : '';
  } catch { return ''; }
}

const fileUrl = (id, name) =>
  `${BASE}/download/${encodeURIComponent(id)}/${name.split('/').map(encodeURIComponent).join('/')}`;
export const identifierOf = url => {
  const match = /^https?:\/\/(?:www\.)?archive\.org\/download\/([^/]+)\//.exec(url ?? '');
  try { return match ? decodeURIComponent(match[1]) : ''; } catch { return ''; }
};
export const thumbUrl = id => `${BASE}/services/img/${encodeURIComponent(id)}`;

// De cada canción suele haber varias versiones: se queda la mejor reproducible.
const quality = name => {
  if (/_64kb\.mp3$/i.test(name)) return 1;
  if (/\.mp3$/i.test(name)) return 4;
  if (/\.m4a$/i.test(name)) return 3;
  if (/\.(ogg|oga)$/i.test(name)) return 2;
  return /\.wav$/i.test(name) ? 0 : -1;
};

function pickAudio(files) {
  const best = new Map();
  for (const file of files) {
    if (typeof file?.name !== 'string' || quality(file.name) < 0) continue;
    const key = file.name.replace(/\.[^.]+$/, '').replace(/_(64kb|vbr)$/i, '').toLowerCase();
    const current = best.get(key);
    if (!current || quality(file.name) > quality(current.name)) best.set(key, file);
  }
  const list = [...best.values()].sort((a, b) => byName.compare(a.name, b.name));
  // El número de pista solo sirve si está completo y no se repite.
  const numbers = list.map(file => parseInt(file.track, 10));
  if (numbers.every(Number.isFinite) && new Set(numbers).size === list.length) {
    list.sort((a, b) => parseInt(a.track, 10) - parseInt(b.track, 10));
  }
  return list;
}

function pickCover(id, files) {
  const images = files.filter(f => f?.source === 'original' && /\.(jpe?g|png)$/i.test(f.name)
    && !/thumb|spectrogram|back|_cd\b/i.test(f.name) && Number(f.size) > 20000 && Number(f.size) < 1500000);
  // Sin ninguna imagen original, Archive.org devolvería el dibujo de la onda de sonido.
  const any = files.some(f => f?.source === 'original' && /\.(jpe?g|png|gif)$/i.test(f.name));
  const front = images.find(f => /front|cover|folder/i.test(f.name)) ?? images[0];
  return front ? fileUrl(id, front.name) : any ? thumbUrl(id) : '';
}

const cleanName = name => name.split('/').pop().replace(/\.[^.]+$/, '').replace(/_/g, ' ').trim();

// "[mia049]" o "01 Artista - Título": datos que ya se muestran aparte.
const escape = value => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
function tidy(title, artist) {
  const base = title.replace(/\s*\[[a-z]+[\s_-]?\d+\]\s*/gi, ' ').trim();
  const names = [artist, 'Various Artists', 'Various'].filter(Boolean).map(escape).join('|');
  return base.replace(new RegExp(`^(\\d{1,3}[\\s.]+)?(${names})\\s+[-–]\\s+`, 'i'), '').trim() || title;
}

export function parseItem(data) {
  const meta = data?.metadata;
  const files = Array.isArray(data?.files) ? data.files : [];
  if (!meta?.identifier) throw Error('Esta publicación no existe o no es pública.');
  const id = text(meta.identifier);
  const audio = pickAudio(files);
  const creator = text(meta.creator);
  const artists = new Set(audio.map(f => text(f.artist)).filter(Boolean));
  const artist = creator || (artists.size === 1 ? [...artists][0] : artists.size ? 'Varios artistas' : 'Artista desconocido');
  const year = (text(meta.year) || text(meta.date)).match(/[12]\d{3}/)?.[0] ?? '';
  const cover = pickCover(id, files);
  // El género suele estar solo en el archivo original, no en el MP3 derivado.
  const byFile = new Map(files.map(f => [f?.name, f]));
  const about = classify([meta.genre, meta.subject].flat().filter(Boolean).join('; '));
  const tracks = audio.map(file => ({
    id: `${id}/${file.name}`,
    albumId: id,
    title: tidy(text(file.title) || cleanName(file.name), text(file.artist) || artist),
    artist: text(file.artist) || artist,
    duration: parseLength(file.length),
    url: fileUrl(id, file.name),
    genre: classify(text(file.genre) || text(byFile.get(file.original)?.genre)) || about,
    cover,
  }));
  return { id, title: tidy(text(meta.title) || id, artist), artist, year, cover, tracks };
}

async function getJSON(url, signal) {
  const timeout = AbortSignal.timeout(20000);
  const response = await fetch(url, { signal: signal ? AbortSignal.any([signal, timeout]) : timeout, credentials: 'omit' });
  if (!response.ok) throw Error(`Archive.org respondió con el error ${response.status}.`);
  return response.json();
}

export const loadItem = async (id, signal) =>
  parseItem(await getJSON(`${BASE}/metadata/${encodeURIComponent(id)}`, signal));

const plain = value => value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
const wordsOf = term => term.replace(/[\\"(){}[\]:+~^*?!|&/,;]/g, ' ').split(/\s+/).filter(word => /[\p{L}\p{N}]/u.test(word));
// Cada palabra debe estar en el título o en el artista. Con «wide» vale en cualquier
// parte de la ficha (descripción, etiquetas…): encuentra más, pero de todo.
export function queryOf(term, wide = false) {
  const words = wordsOf(term);
  if (!words.length) return '';
  return `mediatype:audio AND ${wide ? `"${words.join(' ')}"` : words.map(word => `(title:"${word}" OR creator:"${word}")`).join(' AND ')}`;
}

export async function search(term, { page = 1, wide = false, signal } = {}) {
  const query = queryOf(term, wide), rows = 48;
  if (!query) return { items: [], total: 0, more: false };
  const params = new URLSearchParams({ q: query, rows, page, output: 'json', 'sort[]': 'downloads desc' });
  for (const field of ['identifier', 'title', 'creator', 'year']) params.append('fl[]', field);
  const { response } = await getJSON(`${BASE}/advancedsearch.php?${params}`, signal);
  if (!Array.isArray(response?.docs)) throw Error('Archive.org devolvió una respuesta inesperada.');
  const items = response.docs.map(doc => ({
    id: doc.identifier, title: text(doc.title) || doc.identifier,
    artist: [doc.creator].flat().filter(Boolean).join(', ') || 'Artista desconocido', year: text(doc.year), cover: thumbUrl(doc.identifier),
  }));
  // Primero lo que es de ese artista; después, donde solo se le menciona.
  const words = wordsOf(plain(term)), byArtist = item => words.every(word => plain(item.artist).includes(word));
  return { total: response.numFound, more: page * rows < response.numFound, items: [...items.filter(byArtist), ...items.filter(item => !byArtist(item))] };
}
